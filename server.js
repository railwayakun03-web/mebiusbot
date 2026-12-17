import http from 'http';
import path from 'path';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { Server as SocketIOServer } from 'socket.io';
import { config, ROOT_DIR, ensureDirectories } from './src/config.js';
import { initDatabase, closeDatabase } from './src/database/index.js';
import { adminRepo, logsRepo } from './src/database/repositories.js';
import { registry } from './src/bot/command-handler.js';
import { botManager } from './src/bot/connection.js';
import { seedBuiltinLayouts } from './src/services/layout-engine.js';
import { createApiRouter } from './src/api/routes.js';
import { apiRateLimiter } from './src/middleware/rate-limit.js';
import { parseSessionFromCookieHeader, hashSessionToken } from './src/middleware/auth.js';
import { attachLogHooks, logger } from './src/utils/logger.js';
import { cleanupStaleTempFiles } from './src/utils/media-handler.js';
import { mediaQueue } from './src/utils/media-queue.js';
import { events } from './src/services/events.js';

ensureDirectories();
initDatabase();

const app = express();
const server = http.createServer(app);

// Trust Nginx / e2b reverse proxy for accurate req.ip & secure cookies
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');

// Security headers (configured cleanly so local preview iframe works when ALLOW_PREVIEW_IFRAME=true)
const cspDirectives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", 'https://static.cloudflareinsights.com'],
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", 'data:', 'blob:'],
  mediaSrc: ["'self'", 'data:', 'blob:'],
  connectSrc: ["'self'", 'ws:', 'wss:', 'https://cloudflareinsights.com'],
  fontSrc: ["'self'", 'data:'],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  frameAncestors: config.allowPreviewIframe ? ["'self'", 'https:', 'http:'] : ["'self'"],
  upgradeInsecureRequests: config.isProd ? [] : null,
};

app.use(
  helmet({
    contentSecurityPolicy: { directives: cspDirectives },
    frameguard: config.allowPreviewIframe ? false : { action: 'sameorigin' },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(cookieParser(config.sessionCookieSecret || undefined));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false, limit: '2mb' }));

// Graceful shutdown / PM2 restart hook
let shuttingDown = false;
function scheduleRestart(actor = 'system') {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.warn('system', 'graceful_restart', `Restart proses dijadwalkan oleh ${actor}.`, null, actor);
  events.emit('system:restart', { actor, at: new Date().toISOString() });
  setTimeout(async () => {
    await botManager.disconnect({ logout: false }).catch(() => {});
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  }, 800);
}

// REST API
app.use('/api', apiRateLimiter, createApiRouter({ scheduleRestart }));

// Block accidental access to dotfiles/sessions
app.use((req, res, next) => {
  if (/(^|\/)\.(env|git|encryption|backup|bootstrap)/i.test(req.path) || /^\/(sessions|data|backups|src)\//i.test(req.path)) {
    return res.status(403).json({ ok: false, error: 'Forbidden' });
  }
  next();
});

// Static frontend assets (NEVER serves sessions/, data/, backups/)
// Revalidate HTML/CSS/JS/SVG so Cloudflare & browsers never mix new HTML with stale CSS/JS
const publicDir = path.join(ROOT_DIR, 'public');
app.use(express.static(publicDir, {
  index: 'index.html',
  dotfiles: 'deny',
  setHeaders(res, filePath) {
    if (/\.(html|css|js|svg)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
    if (/index\.html$/i.test(filePath)) {
      res.setHeader('X-Robots-Tag', 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');
    } else if (/hero-energy\.svg$/i.test(filePath)) {
      // Keep decorative SVG out of Google Images while preserving logo/favicon crawlability
      res.setHeader('X-Robots-Tag', 'noindex');
    } else if (/dashboard\.html$/i.test(filePath)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
  },
}));

app.get('/dashboard', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(publicDir, 'dashboard.html'));
});

app.get('/connect', (_req, res) => {
  res.redirect('/dashboard#connect');
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ ok: false, error: 'Endpoint API tidak ditemukan.' });
  }
  res.sendFile(path.join(publicDir, 'index.html'));
});

// Socket.IO authenticated real-time channel
const io = new SocketIOServer(server, {
  cors: { origin: true, credentials: true },
  pingTimeout: 25000,
});

io.use((socket, next) => {
  const rawToken = parseSessionFromCookieHeader(socket.handshake.headers.cookie);
  if (!rawToken) return next(new Error('Unauthorized'));
  const session = adminRepo.getSession(hashSessionToken(rawToken));
  if (!session) return next(new Error('Session expired'));
  socket.data.user = { id: session.user_id, username: session.username, role: session.role };
  return next();
});

io.on('connection', (socket) => {
  socket.emit('bot:status', botManager.getPublicStatus());
  socket.emit('media:queue', mediaQueue.getStatus());
  socket.on('request:status', () => {
    socket.emit('bot:status', botManager.getPublicStatus());
    socket.emit('media:queue', mediaQueue.getStatus());
  });
});

// Wire real-time event forwarding
events.on('bot:status', (payload) => io.emit('bot:status', payload));
events.on('command', (payload) => io.emit('bot:command', payload));
events.on('message', (payload) => io.emit('bot:message', payload));
events.on('system:restart', (payload) => io.emit('system:restart', payload));
mediaQueue.onChange((status) => io.emit('media:queue', status));

attachLogHooks({
  onDbLog: (entry) => logsRepo.addSystemLog(entry),
  onSocketLog: (entry) => io.emit('system:log', entry),
});

// Periodic stale temp cleanup (every 15 mins)
const cleanupTimer = setInterval(() => cleanupStaleTempFiles(30 * 60 * 1000), 15 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

async function bootstrap() {
  seedBuiltinLayouts();
  const loadedCount = await registry.loadAll();
  logger.info('system', 'server_boot', `MEBIUS boot dengan ${loadedCount} command aktif.`);

  // Periodic live uptime broadcast (only to connected admin dashboards)
  setInterval(() => {
    if (io.engine.clientsCount > 0) {
      io.emit('bot:heartbeat', {
        status: botManager.status,
        uptimeMs: Math.round(process.uptime() * 1000),
        connectionUptimeMs: botManager.connectedAt && botManager.status === 'open' ? Date.now() - botManager.connectedAt : 0,
        memoryRssMb: Math.round(process.memoryUsage().rss / 1048576),
        mediaQueue: mediaQueue.getStatus(),
      });
    }
  }, 5000).unref();

  server.listen(config.port, config.host, () => {
    logger.info('system', 'listening', `MEBIUS server aktif pada http://${config.host}:${config.port} (${config.nodeEnv})`);
    // Attempt auto-reconnect ONLY if saved WhatsApp session exists (never spam fake connects)
    botManager.connect({ autoStart: true }).catch((err) => {
      logger.warn('whatsapp', 'autostart_skipped', err.message);
    });
  });
}

process.on('SIGINT', () => scheduleRestart('SIGINT'));
process.on('SIGTERM', () => scheduleRestart('SIGTERM'));
process.on('unhandledRejection', (err) => {
  logger.error('system', 'unhandled_rejection', err?.message || String(err));
});

bootstrap().catch((err) => {
  console.error('[MEBIUS FATAL]', err);
  process.exit(1);
});
