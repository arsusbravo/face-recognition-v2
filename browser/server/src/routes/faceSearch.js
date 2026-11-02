import express from 'express';
import multer from 'multer';
import { db } from '../db.js';
import { config } from '../config.js';
import { identifyAllFaces } from '../faceApiClient.js';
import { formatClient, quickCreateFromBuffer } from './clients.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const router = express.Router();

function resolveFace(detectedFace) {
  const candidates = detectedFace.matches
    .map((m) => ({
      client: db.prepare('SELECT * FROM clients WHERE face_api_id = ?').get(m.id),
      similarity: Number(m.similarity ?? 0),
    }))
    .filter((c) => c.client != null);

  if (candidates.length === 0) return null;

  const [top, ...rest] = candidates;
  return {
    face_index: detectedFace.face_index,
    bbox: detectedFace.bbox,
    client: formatClient(top.client),
    similarity: top.similarity,
    otherCandidates: rest.map((c) => ({ client: formatClient(c.client), similarity: c.similarity })),
  };
}

router.post('/face-search', upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(422).json({ message: 'Photo is required.' });

  let detected;
  try {
    detected = await identifyAllFaces(req.file.buffer, req.file.originalname, req.file.mimetype);
  } catch (err) {
    if (err.message.includes('HTTP 422')) {
      return res.status(422).json({ code: 'no_face_detected', message: 'No valid face detected in the photo.' });
    }
    console.error('Face search service error:', err.message);
    return res.status(503).json({ message: 'Face recognition service is currently unavailable. Please try again later.' });
  }

  const resolvedFaces = detected.map(resolveFace).filter((f) => f != null);
  const mode = detected.length === 1 ? 'single' : 'multi';

  let newClient = null;
  if (mode === 'single' && resolvedFaces.length === 0) {
    // Exactly one face was detected and it matched nobody — auto-enroll them,
    // the same single-visitor kiosk flow as before. Never auto-created when
    // multiple people are in frame (avoids enrolling bystanders/crowds).
    newClient = await quickCreateFromBuffer(req.file.buffer, req.file.originalname, req.file.mimetype);
  }

  res.json({
    mode,
    threshold: config.matchThreshold,
    searched_at: new Date().toISOString(),
    faces: resolvedFaces,
    newClient,
  });
});

export default router;
