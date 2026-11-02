import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');

export const config = {
  port: Number(process.env.PORT || 3000),
  faceApiBaseUrl: (process.env.FACE_API_BASE_URL || 'http://localhost:8001').replace(/\/+$/, ''),
  matchThreshold: Number(process.env.MATCH_THRESHOLD || 0.3),
  dbPath: path.join(serverRoot, 'data', 'app.db'),
  photosDir: path.join(serverRoot, 'data', 'photos'),
  clientDistDir: path.resolve(serverRoot, '..', 'client', 'dist'),
};
