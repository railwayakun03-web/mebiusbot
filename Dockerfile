# MEBIUS — Production Docker Image for Railway / Persistent Container Hosts
# Runs Node.js 20 + Express + Baileys 7 + Socket.IO + SQLite + Sharp + FFmpeg + Built-in yt-dlp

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

# System runtime dependencies for media processing, SQLite & built-in yt-dlp (zero 2nd service needed!)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    ffmpeg \
    libvips42 \
    python3 \
    sqlite3 \
  && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
  && chmod a+rx /usr/local/bin/yt-dlp \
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
    TEMP_PATH=/tmp/mebius-temp \
    YTDLP_PATH=/usr/local/bin/yt-dlp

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
