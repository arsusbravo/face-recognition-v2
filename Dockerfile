# Stage 1: build the Vue frontend
FROM node:22-slim AS client-build
WORKDIR /build/client
COPY browser/client/package*.json ./
RUN npm install
COPY browser/client/ ./
RUN npm run build

# Stage 2: install server dependencies (includes native better-sqlite3)
FROM node:22-slim AS server-deps
WORKDIR /build/server
COPY browser/server/package*.json ./
RUN npm install --omit=dev

# Final image: Python face API + Node web app in one container
FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Node runtime, copied from the same image used to install the server deps
COPY --from=node:22-slim /usr/local/bin/node /usr/local/bin/node

# Python face API
WORKDIR /app/face-api
COPY face-recognition/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY face-recognition/ ./

# Node web app
WORKDIR /app/browser/server
COPY browser/server/ ./
COPY --from=server-deps /build/server/node_modules ./node_modules
COPY --from=client-build /build/client/dist /app/browser/client/dist

COPY start.sh /app/start.sh
RUN chmod +x /app/start.sh

ENV PORT=3000 \
    FACE_API_BASE_URL=http://127.0.0.1:8001 \
    PYTHONUNBUFFERED=1

# Only the web app is exposed; the face API stays internal to the container
EXPOSE 3000
CMD ["/app/start.sh"]
