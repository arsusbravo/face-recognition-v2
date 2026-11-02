import express from 'express';
import { db } from '../db.js';

const router = express.Router();

function formatPayment(payment) {
  return {
    id: payment.id,
    client_id: payment.client_id,
    amount: payment.amount,
    notes: payment.notes,
    created_at: payment.created_at,
  };
}

router.get('/clients/:id/payments', (req, res) => {
  const client = db.prepare('SELECT id FROM clients WHERE id = ?').get(req.params.id);
  if (!client) return res.status(404).json({ message: 'Client not found.' });

  const rows = db
    .prepare('SELECT * FROM payments WHERE client_id = ? ORDER BY created_at DESC')
    .all(req.params.id);
  res.json(rows.map(formatPayment));
});

router.post('/clients/:id/payments', express.json(), (req, res) => {
  const client = db.prepare('SELECT id FROM clients WHERE id = ?').get(req.params.id);
  if (!client) return res.status(404).json({ message: 'Client not found.' });

  const amount = Number(req.body.amount);
  const notes = req.body.notes ? String(req.body.notes) : null;

  if (!Number.isFinite(amount) || amount < 1) {
    return res.status(422).json({ message: 'Amount must be a number of at least 1.' });
  }

  const now = new Date().toISOString();
  const insert = db
    .prepare('INSERT INTO payments (client_id, amount, notes, created_at) VALUES (?, ?, ?, ?)')
    .run(client.id, amount, notes, now);

  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(insert.lastInsertRowid);
  res.status(201).json(formatPayment(payment));
});

export default router;
