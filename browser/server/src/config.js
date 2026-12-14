import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(serverRoot, 'data');

function allowedOrigins() {
  const list = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (list.length === 0 && process.env.DOMAIN) list.push(`https://${process.env.DOMAIN}`);
  return list;
}

export const config = {
  port: Number(process.env.PORT || 3000),
  faceApiBaseUrl: (process.env.FACE_API_BASE_URL || 'http://localhost:8001').replace(/\/+$/, ''),
  matchThreshold: Number(process.env.MATCH_THRESHOLD || 0.3),
  faceApiToken: process.env.FACE_API_TOKEN || '',
  dbPath: path.join(dataDir, 'app.db'),
  photosDir: path.join(dataDir, 'photos'),
  clientDistDir: path.resolve(serverRoot, '..', 'client', 'dist'),
  auth: {
    disabled: process.env.AUTH_DISABLED === 'true',
    username: process.env.AUTH_USERNAME || 'admin',
    password: process.env.AUTH_PASSWORD || '',
  },
  // Empty list = no cross-origin requests allowed at all (same-origin only).
  allowedOrigins: allowedOrigins(),
};
