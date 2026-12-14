import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import './db.js';
import { config } from './config.js';
import clientsRouter from './routes/clients.js';
import paymentsRouter from './routes/payments.js';
import faceSearchRouter from './routes/faceSearch.js';
import { basicAuth, originGuard } from './security.js';

const app = express();
app.set('trust proxy', 1); // behind Traefik: use X-Forwarded-Proto/Host
app.disable('x-powered-by');

// Liveness probe for the container healthcheck: no auth, no data.
app.get('/healthz', (req, res) => res.json({ status: 'ok' }));

app.use('/api', originGuard());
app.use(basicAuth());

app.use('/photos', express.static(config.photosDir));

app.use('/api', clientsRouter);
app.use('/api', paymentsRouter);
app.use('/api', faceSearchRouter);

if (fs.existsSync(config.clientDistDir)) {
  app.use(express.static(config.clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/photos')) return next();
    res.sendFile(path.join(config.clientDistDir, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Internal server error.' });
});

app.listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`);
  console.log(`Proxying face recognition to ${config.faceApiBaseUrl}`);
});
