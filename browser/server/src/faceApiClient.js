import { config } from './config.js';

function authHeaders() {
  return config.faceApiToken ? { 'X-Internal-Token': config.faceApiToken } : {};
}

function toBlob(buffer, mimetype) {
  return new Blob([buffer], { type: mimetype || 'image/jpeg' });
}

/**
 * POST /faces/register -> { id, name, message }
 */
export async function registerFace(photoBuffer, filename, mimetype, name) {
  const form = new FormData();
  form.append('name', name);
  form.append('file', toBlob(photoBuffer, mimetype), filename || 'photo.jpg');

  const res = await fetch(`${config.faceApiBaseUrl}/faces/register`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Face API register returned HTTP ${res.status}: ${body}`);
  }

  return res.json();
}

/**
 * POST /faces/identify-all -> [{ face_index, bbox: [x1,y1,x2,y2], matches: [{id,name,similarity}] }, ...]
 */
export async function identifyAllFaces(photoBuffer, filename, mimetype) {
  const form = new FormData();
  form.append('file', toBlob(photoBuffer, mimetype), filename || 'photo.jpg');

  const res = await fetch(`${config.faceApiBaseUrl}/faces/identify-all`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Face API identify-all returned HTTP ${res.status}: ${body}`);
  }

  return res.json();
}

/**
 * DELETE /faces/{id} - best-effort, never throws (mirrors the original
 * admin's Log::warning-and-continue behavior for face-API hiccups).
 */
export async function deleteFace(faceApiId) {
  if (!faceApiId) return;
  try {
    const res = await fetch(`${config.faceApiBaseUrl}/faces/${faceApiId}`, { method: 'DELETE', headers: authHeaders() });
    if (!res.ok) {
      console.warn(`Face API delete for ${faceApiId} returned HTTP ${res.status}`);
    }
  } catch (err) {
    console.warn(`Face API delete for ${faceApiId} failed: ${err.message}`);
  }
}
