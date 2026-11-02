import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { db } from '../db.js';
import { config } from '../config.js';
import { registerFace, deleteFace } from '../faceApiClient.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const router = express.Router();

function photoUrl(client) {
  return client.photo_path ? `/photos/${path.basename(client.photo_path)}` : null;
}

export function formatClient(client) {
  return {
    id: client.id,
    name: client.name,
    photo_url: photoUrl(client),
    face_enrolled: client.face_api_id != null,
    created_at: client.created_at,
    updated_at: client.updated_at,
  };
}

function photoFilePath(clientId) {
  return path.join(config.photosDir, `${clientId}.jpg`);
}

async function enrollPhoto(clientId, name, photoBuffer, mimetype) {
  fs.writeFileSync(photoFilePath(clientId), photoBuffer);
  try {
    const result = await registerFace(photoBuffer, `${clientId}.jpg`, mimetype, name);
    return result.id ?? null;
  } catch (err) {
    console.warn(`Face enrollment failed for client ${clientId}: ${err.message}`);
    return null;
  }
}

export async function quickCreateFromBuffer(photoBuffer, filename, mimetype) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM clients').get().n;
  const name = `Client ${count + 1}`;
  const now = new Date().toISOString();

  const insert = db
    .prepare('INSERT INTO clients (name, photo_path, face_api_id, created_at, updated_at) VALUES (?, NULL, NULL, ?, ?)')
    .run(name, now, now);
  const clientId = insert.lastInsertRowid;

  const faceApiId = await enrollPhoto(clientId, name, photoBuffer, mimetype);
  db.prepare('UPDATE clients SET photo_path = ?, face_api_id = ? WHERE id = ?').run(
    `${clientId}.jpg`,
    faceApiId,
    clientId,
  );

  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId);
  return formatClient(client);
}

router.get('/clients', (req, res) => {
  const search = (req.query.search || '').trim();
  const rows = search
    ? db.prepare('SELECT * FROM clients WHERE name LIKE ? ORDER BY created_at DESC').all(`%${search}%`)
    : db.prepare('SELECT * FROM clients ORDER BY created_at DESC').all();
  res.json(rows.map(formatClient));
});

router.get('/clients/:id', (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (!client) return res.status(404).json({ message: 'Client not found.' });
  res.json(formatClient(client));
});

router.post('/clients', upload.single('photo'), async (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(422).json({ message: 'Name is required.' });
  if (!req.file) return res.status(422).json({ message: 'Photo is required.' });

  const now = new Date().toISOString();
  const insert = db
    .prepare('INSERT INTO clients (name, photo_path, face_api_id, created_at, updated_at) VALUES (?, NULL, NULL, ?, ?)')
    .run(name, now, now);
  const clientId = insert.lastInsertRowid;

  const faceApiId = await enrollPhoto(clientId, name, req.file.buffer, req.file.mimetype);
  db.prepare('UPDATE clients SET photo_path = ?, face_api_id = ? WHERE id = ?').run(
    `${clientId}.jpg`,
    faceApiId,
    clientId,
  );

  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId);
  res.status(201).json(formatClient(client));
});

router.post('/clients/quick', upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(422).json({ message: 'Photo is required.' });

  const client = await quickCreateFromBuffer(req.file.buffer, req.file.originalname, req.file.mimetype);
  res.status(201).json(client);
});

router.put('/clients/:id', upload.single('photo'), async (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (!client) return res.status(404).json({ message: 'Client not found.' });

  const name = req.body.name !== undefined ? req.body.name.trim() : client.name;
  if (!name) return res.status(422).json({ message: 'Name cannot be empty.' });

  let faceApiId = client.face_api_id;
  let photoPath = client.photo_path;

  if (req.file) {
    await deleteFace(client.face_api_id);
    photoPath = `${client.id}.jpg`;
    faceApiId = await enrollPhoto(client.id, name, req.file.buffer, req.file.mimetype);
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE clients SET name = ?, photo_path = ?, face_api_id = ?, updated_at = ? WHERE id = ?').run(
    name,
    photoPath,
    faceApiId,
    now,
    client.id,
  );

  const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(client.id);
  res.json(formatClient(updated));
});

router.patch('/clients/:id/photo', upload.single('photo'), async (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (!client) return res.status(404).json({ message: 'Client not found.' });
  if (!req.file) return res.status(422).json({ message: 'Photo is required.' });

  await deleteFace(client.face_api_id);
  const faceApiId = await enrollPhoto(client.id, client.name, req.file.buffer, req.file.mimetype);

  const now = new Date().toISOString();
  db.prepare('UPDATE clients SET photo_path = ?, face_api_id = ?, updated_at = ? WHERE id = ?').run(
    `${client.id}.jpg`,
    faceApiId,
    now,
    client.id,
  );

  const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(client.id);
  res.json(formatClient(updated));
});

router.delete('/clients/:id', async (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (!client) return res.status(404).json({ message: 'Client not found.' });

  await deleteFace(client.face_api_id);

  const filePath = photoFilePath(client.id);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

  db.prepare('DELETE FROM clients WHERE id = ?').run(client.id);
  res.json({ message: 'Client deleted.' });
});

export default router;
