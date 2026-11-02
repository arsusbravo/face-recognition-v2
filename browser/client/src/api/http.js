async function handle(res) {
  if (!res.ok) {
    let message = `Request failed with HTTP ${res.status}`;
    try {
      const body = await res.json();
      message = body.message || message;
    } catch {
      // response wasn't JSON, keep the generic message
    }
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }
  if (res.status === 204) return null;
  return res.json();
}

export function listClients(search = '') {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  return fetch(`/api/clients${query}`).then(handle);
}

export function getClient(id) {
  return fetch(`/api/clients/${id}`).then(handle);
}

export function createClient(name, photoFile) {
  const form = new FormData();
  form.append('name', name);
  form.append('photo', photoFile);
  return fetch('/api/clients', { method: 'POST', body: form }).then(handle);
}

export function quickCreateClient(photoFile) {
  const form = new FormData();
  form.append('photo', photoFile);
  return fetch('/api/clients/quick', { method: 'POST', body: form }).then(handle);
}

export function updateClient(id, { name, photoFile } = {}) {
  const form = new FormData();
  if (name !== undefined) form.append('name', name);
  if (photoFile) form.append('photo', photoFile);
  return fetch(`/api/clients/${id}`, { method: 'PUT', body: form }).then(handle);
}

export function updateClientPhoto(id, photoFile) {
  const form = new FormData();
  form.append('photo', photoFile);
  return fetch(`/api/clients/${id}/photo`, { method: 'PATCH', body: form }).then(handle);
}

export function deleteClient(id) {
  return fetch(`/api/clients/${id}`, { method: 'DELETE' }).then(handle);
}

export function searchFace(photoFile) {
  const form = new FormData();
  form.append('photo', photoFile);
  return fetch('/api/face-search', { method: 'POST', body: form }).then(handle);
}

export function listPayments(clientId) {
  return fetch(`/api/clients/${clientId}/payments`).then(handle);
}

export function createPayment(clientId, amount, notes) {
  return fetch(`/api/clients/${clientId}/payments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount, notes }),
  }).then(handle);
}
