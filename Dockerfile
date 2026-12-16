# MEBIUS — Production Docker Image for Railway / Persistent Container Hosts
# Runs Node.js 20 + Express + Baileys 7 + Socket.IO + SQLite + Sharp + FFmpeg

FROM node:20-bookworm-slim AS deps
WORKDIR /app

# Build toolchain in case better-sqlite3 / native modules need fallback compile
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:20-bookworm-slim AS runtime
WORKDIR /app

# System runtime dependencies for media processing & SQLite
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    ffmpeg \
    libvips42 \
    sqlite3 \
  && rm -rf /var/lib/apt/lists/*

# Persistent storage defaults (mount a Railway Volume at /data)
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    TRUST_PROXY=1 \
    ALLOW_PREVIEW_IFRAME=false \
    DATABASE_PATH=/data/mebius.db \
    SESSION_PATH=/data/sessions \
    BACKUP_PATH=/data/backups \
    LOG_DIR=/data/logs \
    TEMP_PATH=/tmp/mebius-temp

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json server.js ecosystem.config.cjs .env.example ./
COPY src ./src
COPY public ./public
COPY scripts ./scripts
COPY deploy ./deploy
COPY DEPLOY.md RAILWAY_DEPLOY.md ./

RUN mkdir -p /data/sessions /data/backups /data/logs /tmp/mebius-temp \
  && chmod 700 /data /data/sessions /data/backups

EXPOSE 3000

CMD ["node", "server.js"]
