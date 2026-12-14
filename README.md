# Face Recognition Client App

A face-recognition client roster and payment tracker. Point a camera at someone and it recognizes them (or signs them up automatically if it's their first time), and you can log a payment against their record. The site is protected by a login; data is stored in SQLite and JSON files in one Docker volume, so there is no separate database server.

## Run it (production)

The app runs on a server with Traefik (external network `proxy`) and is deployed with `add-site.sh` plus the push-to-deploy workflow in `.github/workflows/deploy.yml`.

1. Copy `.env.production.example` to `.env` and fill in `SITE`, `DOMAIN`, `AUTH_PASSWORD` (`openssl rand -base64 24`) and `FACE_API_TOKEN` (`openssl rand -hex 32`).
2. `docker compose up -d --build`

Open `https://<DOMAIN>` and log in as `AUTH_USERNAME` (default `admin`). The camera needs HTTPS, which Traefik provides.

All data (SQLite DB, photos, face embeddings) lives in the named volume `storage` (`/storage/app` and `/storage/faces`). It survives rebuilds; `docker compose down -v` deletes it.

### Moving data from the old setup

The old setup used the volumes `app_data` and `face_api_data`. To copy them into `storage` (stop both stacks first; replace `<old>`/`<new>` with the compose project names):

```bash
docker run --rm -v <old>_app_data:/from/app -v <old>_face_api_data:/from/faces -v <new>_storage:/storage \
  alpine sh -c 'mkdir -p /storage/app /storage/faces && cp -a /from/app/. /storage/app/ && cp -a /from/faces/. /storage/faces/ && chown -R 1000:1000 /storage'
```

## How to use it

- **Search (home page)** — the camera runs automatically. If the person is already known, their name and payment history show up and you can log a payment. If they're new, they're saved under a placeholder name like "Client 1".
- **Clients page** — see everyone scanned, search by name, edit a name, update a photo, or delete a record.

## Troubleshooting

- **Camera not working**: open the app via HTTPS (or `localhost` in development).
- **Everyone shows up as new**: use good, even lighting and face the camera.
- **Container keeps restarting**: `docker compose logs app`. The app refuses to start without `AUTH_PASSWORD`.

## For developers

Two containers (`compose.yml`, one multi-stage `Dockerfile`):

- **`app`** (`browser/server/` + built `browser/client/`): Node/Express on port 8080. Stores clients in SQLite, serves the built frontend and `/photos`, and calls the face service. Protected by HTTP Basic Auth; `/healthz` is open for the healthcheck. `/api` rejects requests from other origins.
- **`face-api`** (`face-recognition/`): FastAPI + InsightFace on port 8001, only on the private `internal` network. Requires the `X-Internal-Token` header (`FACE_API_TOKEN`). The `buffalo_l` model is baked into the image at build time.

Python dependencies: edit `face-recognition/requirements.in`, then regenerate the fully pinned `requirements.txt` (installed with `--no-deps`; keep `opencv-python` out of it).

### Without Docker

`server/` and `client/` are independent npm projects. Install both once, then run each in its own terminal (the Python API must already be running on port 8001):

```bash
cd browser
npm run install:all
AUTH_DISABLED=true npm run dev:server    # http://localhost:3000
npm run dev:client                       # http://localhost:5173 (proxies /api and /photos to :3000)
```

Server environment variables: `PORT` (default `3000`), `DATA_DIR` (default `server/data`), `FACE_API_BASE_URL` (default `http://localhost:8001`), `FACE_API_TOKEN`, `AUTH_USERNAME`/`AUTH_PASSWORD` (or `AUTH_DISABLED=true` for development only), `ALLOWED_ORIGINS`, `MATCH_THRESHOLD` (default `0.3`). The face API reads `FACE_API_TOKEN` and `FACES_DB_PATH`.
