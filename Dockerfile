# syntax=docker/dockerfile:1
# Two runtime targets from one file:
#   app      - Node/Express: serves the built Vue SPA, /api and /photos (public, port 8080)
#   face-api - Python/FastAPI + InsightFace (internal only, port 8001)

ARG NODE_IMAGE=node:22-slim
ARG PYTHON_IMAGE=python:3.11-slim

# ---------- Vue frontend build ----------
FROM ${NODE_IMAGE} AS client-build
WORKDIR /build/client
COPY browser/client/package.json browser/client/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY browser/client/ ./
RUN npm run build

# ---------- Node server production dependencies (native better-sqlite3) ----------
FROM ${NODE_IMAGE} AS server-deps
WORKDIR /build/server
COPY browser/server/package.json browser/server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# ---------- app: public web service ----------
FROM ${NODE_IMAGE} AS app
ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/storage/app \
    FACE_API_BASE_URL=http://face-api:8001
WORKDIR /app/browser/server
COPY --from=server-deps /build/server/node_modules ./node_modules
COPY browser/server/package.json ./
COPY browser/server/src ./src
COPY --from=client-build /build/client/dist /app/browser/client/dist
RUN mkdir -p /storage/app && chown -R node:node /storage
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "src/index.js"]

# ---------- face-api: internal face recognition service ----------
FROM ${PYTHON_IMAGE} AS face-api
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HOME=/home/app \
    FACES_DB_PATH=/storage/faces/faces.json
RUN groupadd --gid 1000 app \
 && useradd --uid 1000 --gid app --home-dir /home/app --create-home --shell /usr/sbin/nologin app \
 && mkdir -p /storage/faces && chown -R app:app /storage
WORKDIR /app

# Libraries first (cached unless requirements.txt changes). --no-deps: the lock is complete,
# and it keeps insightface from pulling in the GUI build of OpenCV.
COPY face-recognition/requirements.txt ./
RUN pip install --no-deps -r requirements.txt

# Bake the buffalo_l model into the image (into /home/app/.insightface), so startup needs no internet.
USER app
RUN python -c "from insightface.app import FaceAnalysis; FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])" \
 && rm -f /home/app/.insightface/models/*.zip

# Application code last: code changes don't reinstall libraries or re-download models.
COPY --chown=root:root face-recognition/*.py ./
EXPOSE 8001
HEALTHCHECK --interval=30s --timeout=10s --start-period=90s --retries=3 \
  CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8001/health', timeout=8).status == 200 else 1)"]
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8001", "--workers", "1", "--no-access-log"]
