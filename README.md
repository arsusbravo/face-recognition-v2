# Face Recognition Client App

A face-recognition client roster and payment tracker. Point a camera at someone and it recognizes them (or signs them up automatically if it's their first time), and you can log a payment against their record. No login, no database server — everything runs on your own computer in a single Docker container.

## Run it

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and wait until it says **"Engine running"**.
2. Open a terminal in this folder and run:

   ```
   docker compose up --build
   ```

   The first run downloads and builds everything (several minutes) and fetches the face models. It's ready when you see `Application startup complete.` and `Server listening`.
3. Open http://localhost:3001 and click **Allow** when the browser asks for camera access.

Stop with **Ctrl + C**, or `docker compose down` if it's running in the background. Your data (clients, photos, payments, faces) is kept in Docker volumes and survives restarts. `docker compose down -v` wipes it.

## How to use it

- **Search (home page)** — the camera runs automatically. If the person is already known, their name and payment history show up and you can log a payment. If they're new, they're saved under a placeholder name like "Client 1".
- **Clients page** — see everyone scanned, search by name, edit a name, update a photo, or delete a record.

## Troubleshooting

- **Camera not working**: open the app via `localhost` (browsers only allow the camera on `localhost` or HTTPS).
- **"port is already allocated"**: something else is using port 3001. Stop it, or change the left side of `"3001:3000"` in `docker-compose.yml`.
- **Everyone shows up as new**: use good, even lighting and face the camera.

## For developers

One container runs two processes (see `start.sh`):

- **`browser/server/`** — Node/Express backend. Stores clients in SQLite (`data/app.db`), serves the built frontend and `/photos`, and proxies face operations to the Python API.
- **`browser/client/`** — Vue 3 SPA (Vite).
- **`face-recognition/`** — FastAPI face service (InsightFace). Listens on `127.0.0.1:8001` inside the container only; it is not exposed to the host.

`docker compose build` rebuilds after code changes; `docker compose logs -f` follows logs from both processes.

### Without Docker

`server/` and `client/` are independent npm projects. Install both once, then run each in its own terminal (the Python API must already be running on port 8001):

```bash
cd browser
npm run install:all
npm run dev:server    # http://localhost:3000
npm run dev:client    # http://localhost:5173 (proxies /api and /photos to :3000)
```

Environment variables for the server: `FACE_API_BASE_URL` (default `http://localhost:8001`), `PORT` (default `3000`), and `MATCH_THRESHOLD` (default `0.3`; lower is more forgiving of pose/lighting differences but more likely to match two different people).

## Deploy to a server (AWS EC2)

On an Ubuntu server with Docker installed (ports 22, 80, 443 open):

```bash
git clone https://github.com/arsusbravo/face-recognition-v2.git && cd face-recognition-v2
echo "DOMAIN=<your-domain-or-IP-dashes>.sslip.io" > .env          # e.g. 35-159-182-180.sslip.io
printf '%s' "$(docker run --rm caddy:2 caddy hash-password --plaintext 'CHOOSE-A-PASSWORD')" > auth_hash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Open `https://<DOMAIN>` and log in as `admin` with the password you chose. Caddy fetches the HTTPS certificate automatically (needed for camera access). To update later: `git pull` and run the last command again.
