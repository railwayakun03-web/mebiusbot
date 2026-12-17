import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import { getDb } from '../database/index.js';
import {
  adminRepo, settingsRepo, statsRepo, logsRepo, groupsRepo, autoRepliesRepo,
  blockedRepo, providersRepo, usersRepo,
} from '../database/repositories.js';
import {
  SESSION_COOKIE_NAME, SESSION_TTL_MS, SESSION_REMEMBER_TTL_MS, hashSessionToken, getCookieOptions,
  requireAuth, requireCsrf,
} from '../middleware/auth.js';
import { loginRateLimiter, registerRateLimiter, pairingRateLimiter } from '../middleware/rate-limit.js';
import { randomToken } from '../utils/crypto.js';
import { imageToSticker, videoToAnimatedSticker, processAudioBuffer, getMediaCapabilities, buildAtempoChain, generateBratSticker } from '../utils/media-handler.js';
import { mediaQueue } from '../utils/media-queue.js';
import { createEncryptedBackup, listBackups } from '../services/backup-service.js';
import {
  LAYOUT_SCOPES, listLayouts, getLayoutBySlug, getAssignments, setAssignment,
  saveLayout, resetBuiltinLayout, deleteCustomLayout, renderWhatsAppMessage,
  exportLayoutsConfig, importLayoutsConfig,
} from '../services/layout-engine.js';
import { listActiveSaSessions, buildNativeSoundSticker } from '../services/sound-sticker-service.js';
import { probeProviderHealth, listApiLogs } from '../services/api-registry.js';
import {
  GEMINI_MODELS, PROVIDER_MODEL_PRESETS, getAiConfig, saveAiConfig,
  fetchLiveProviderModels, runAiPrompt,
} from '../services/ai-service.js';
import {
  getPublicMenuMediaState, updateMenuMediaConfig, saveMenuMediaFile,
  deleteMenuMediaFile, getMenuMediaFilePath,
} from '../services/menu-media-service.js';
import { getExternalApiSummary } from '../services/external-apis.js';
import { getCobaltConfig, probeCobaltInstance } from '../services/cobalt-service.js';
import { runDirectCommand } from '../bot/message-handler.js';
import {
  registry, CATEGORY_ORDER, ALLMENU_STYLES, attachSettingsRepoForAllmenu,
  getAllmenuConfig, saveAllmenuConfig,
} from '../bot/command-handler.js';
import { botManager } from '../bot/connection.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

attachSettingsRepoForAllmenu(settingsRepo);
import { isSafeRegex, clamp } from '../utils/helpers.js';

export function createApiRouter({ scheduleRestart }) {
  const router = express.Router();

  // ---- PUBLIC MINIMAL HEALTH & INFO (NO SECRETS, NO FAKE STATS) ----
  router.get('/health', (_req, res) => {
    const wa = botManager.getPublicStatus();
    const activeBots = wa.isConnected ? 1 : 0;
    res.json({
      ok: true,
      app: config.botName,
      version: config.botVersion,
      domain: config.domain,
      developer: config.developer,
      commandsCount: registry.commands.size,
      whatsappStatus: wa.status,
      isConnected: wa.isConnected,
      activeBots,
      totalSlots: 1,
      uptimeMs: wa.processUptimeMs,
      timestamp: new Date().toISOString(),
    });
  });

  // Real-time public bot status stream (SSE) for pre-login dashboard counter
  // Only emits non-sensitive live status counts (zero user/session/secret data).
  router.get('/public/live', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const pushStatus = () => {
      try {
        const wa = botManager.getPublicStatus();
        const payload = {
          isConnected: Boolean(wa.isConnected),
          activeBots: wa.isConnected ? 1 : 0,
          totalSlots: 1,
          whatsappStatus: wa.status || 'disconnected',
          commandsCount: registry.commands.size,
          uptimeMs: wa.processUptimeMs,
          domain: config.domain,
          timestamp: new Date().toISOString(),
        };
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      } catch {
        // ignore closed stream
      }
    };

    pushStatus();
    const timer = setInterval(pushStatus, 3000);
    req.on('close', () => {
      clearInterval(timer);
    });
  });

  // ---- AUTH ----
  router.get('/auth/status', (req, res) => {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    let authenticated = false;
    let user = null;
    let csrfToken = null;
    if (rawToken) {
      try {
        const tokenHash = hashSessionToken(rawToken);
        const sess = adminRepo.getSession(tokenHash);
        if (sess) {
          authenticated = true;
          csrfToken = sess.csrf_token;
          user = {
            id: sess.user_id,
            username: sess.username,
            role: sess.role,
            mustChangePassword: Boolean(sess.must_change_password),
          };
        }
      } catch {
        // treat invalid cookie as signed out
      }
    }
    res.json({
      ok: true,
      authenticated,
      user,
      csrfToken,
      hasUsers: adminRepo.countUsers() > 0,
      allowRegistration: settingsRepo.getBool('allow_registration', true),
    });
  });

  function issueUserSession(req, res, user, remember = false) {
    adminRepo.pruneExpiredSessions();
    const ttlMs = remember ? SESSION_REMEMBER_TTL_MS : SESSION_TTL_MS;
    const rawToken = randomToken(32);
    const tokenHash = hashSessionToken(rawToken);
    const csrfToken = randomToken(24);
    adminRepo.createSession({
      tokenHash,
      userId: user.id,
      csrfToken,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      ttlMs,
    });
    adminRepo.updateLogin(user.id);
    res.cookie(SESSION_COOKIE_NAME, rawToken, getCookieOptions(req, ttlMs));
    return csrfToken;
  }

  router.post('/auth/login', loginRateLimiter, async (req, res) => {
    const schema = z.object({
      username: z.string().trim().min(1, 'Username wajib diisi.').max(60),
      password: z.string().min(1, 'Password wajib diisi.').max(200),
      remember: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues?.[0]?.message || 'Username dan password wajib diisi.';
      return res.status(400).json({ ok: false, error: msg });
    }
    const { username, password, remember } = parsed.data;
    const user = adminRepo.findByUsername(username);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      logger.warn('audit', 'login_failed', `Percobaan login gagal untuk username "${username}"`, null, username, req.ip);
      return res.status(401).json({ ok: false, error: 'Username atau password salah. Pastikan huruf besar/kecil password sesuai.' });
    }

    const csrfToken = issueUserSession(req, res, user, Boolean(remember));
    logger.audit('login_success', `Akun "${user.username}" login ke dashboard.`, user.username, req.ip);

    return res.json({
      ok: true,
      csrfToken,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        mustChangePassword: Boolean(user.must_change_password),
      },
    });
  });

  router.post('/auth/register', registerRateLimiter, async (req, res) => {
    if (!settingsRepo.getBool('allow_registration', true)) {
      return res.status(403).json({ ok: false, error: 'Pendaftaran akun baru sedang dinonaktifkan oleh administrator.' });
    }
    const schema = z.object({
      username: z
        .string()
        .trim()
        .min(3, 'Username minimal 3 karakter.')
        .max(48, 'Username maksimal 48 karakter.')
        .regex(/^[a-zA-Z0-9_.@-]+$/, 'Username hanya boleh huruf, angka, titik, strip, underscore, atau @.'),
      password: z.string().min(8, 'Password minimal 8 karakter.').max(128),
      confirmPassword: z.string().optional(),
      remember: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues?.[0]?.message || 'Data pendaftaran tidak valid.';
      return res.status(400).json({ ok: false, error: msg });
    }
    const { username, password, confirmPassword, remember } = parsed.data;
    if (confirmPassword !== undefined && confirmPassword !== password) {
      return res.status(400).json({ ok: false, error: 'Konfirmasi password tidak cocok.' });
    }
    const existing = adminRepo.findByUsername(username);
    if (existing) {
      return res.status(409).json({ ok: false, error: 'Username sudah terdaftar. Silakan pindah ke tab Masuk.' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const created = adminRepo.create({ username, passwordHash, role: 'admin', mustChangePassword: 0 });
    const csrfToken = issueUserSession(req, res, created, Boolean(remember));
    logger.audit('register_success', `Akun baru "${created.username}" dibuat dan langsung login.`, created.username, req.ip);

    return res.status(201).json({
      ok: true,
      csrfToken,
      user: {
        id: created.id,
        username: created.username,
        role: created.role,
        mustChangePassword: false,
      },
    });
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    return res.json({
      ok: true,
      user: req.auth.user,
      csrfToken: req.auth.csrfToken,
    });
  });

  router.post('/auth/logout', requireAuth, requireCsrf, (req, res) => {
    adminRepo.deleteSession(req.auth.tokenHash);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    logger.audit('logout', `Admin "${req.auth.user.username}" logout.`, req.auth.user.username, req.ip);
    res.json({ ok: true });
  });

  router.post('/auth/change-password', requireAuth, requireCsrf, async (req, res) => {
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'Password baru minimal 8 karakter.' });
    }
    const user = adminRepo.findByUsername(req.auth.user.username);
    if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.password_hash))) {
      return res.status(401).json({ ok: false, error: 'Password saat ini tidak cocok.' });
    }
    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    adminRepo.updatePassword(user.id, newHash);
    // Revoke other sessions and issue fresh session
    adminRepo.deleteUserSessions(user.id);
    const rawToken = randomToken(32);
    const tokenHash = hashSessionToken(rawToken);
    const csrfToken = randomToken(24);
    adminRepo.createSession({
      tokenHash,
      userId: user.id,
      csrfToken,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      ttlMs: SESSION_TTL_MS,
    });
    res.cookie(SESSION_COOKIE_NAME, rawToken, getCookieOptions(req));
    logger.audit('password_changed', `Admin "${user.username}" mengganti password.`, user.username, req.ip);
    res.json({ ok: true, csrfToken, message: 'Password berhasil diganti dan sesi lain dicabut.' });
  });

  // ---- EVERYTHING BELOW REQUIRES AUTH + CSRF ON MUTATIONS ----
  router.use(requireAuth, requireCsrf);

  // ---- OVERVIEW (REAL DATA ONLY) ----
  router.get('/overview', (_req, res) => {
    const stats = statsRepo.getSummary();
    const wa = botManager.getPublicStatus();
    res.json({
      ok: true,
      whatsapp: wa,
      stats,
      commandsCount: registry.commands.size,
      usersCount: usersRepo.count(),
      groupsCount: groupsRepo.list().length,
      blockedCount: blockedRepo.list().length,
      autoRepliesCount: autoRepliesRepo.list().length,
      lastMessage: logsRepo.lastMessage(),
      lastCommand: logsRepo.lastCommand(),
      mediaQueue: mediaQueue.getStatus(),
      mediaCapabilities: getMediaCapabilities(),
      server: {
        nodeVersion: process.version,
        domain: config.domain,
        memoryRssMb: Math.round(process.memoryUsage().rss / 1048576),
        memoryHeapMb: Math.round(process.memoryUsage().heapUsed / 1048576),
        uptimeMs: Math.round(process.uptime() * 1000),
      },
      settings: {
        bot_name: settingsRepo.get('bot_name', config.botName),
        prefix: settingsRepo.get('prefix', '.'),
        maintenance_mode: settingsRepo.getBool('maintenance_mode', false),
        interactive_mode: settingsRepo.get('interactive_mode', 'auto'),
        pairing_label: settingsRepo.get('pairing_label', config.pairingLabel),
        autoread_global: settingsRepo.getBool('autoread_global', false),
        autoreact_global: settingsRepo.getBool('autoreact_global', false),
      },
    });
  });

  // ---- WHATSAPP CONNECTION & PAIRING ----
  router.get('/bot/status', (_req, res) => {
    res.json({ ok: true, whatsapp: botManager.getPublicStatus() });
  });

  router.post('/bot/pair', pairingRateLimiter, async (req, res) => {
    const schema = z.object({ phone: z.string().trim().min(7).max(24) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'Masukkan nomor WhatsApp valid (contoh: 6281234567890).' });
    }
    try {
      const pairing = await botManager.requestPairing(parsed.data.phone);
      res.json({ ok: true, pairing, whatsapp: botManager.getPublicStatus() });
    } catch (err) {
      logger.warn('whatsapp', 'pairing_api_failed', err.message, null, req.auth.user.username, req.ip);
      res.status(err.code === 'VALIDATION' ? 400 : 502).json({ ok: false, error: err.message, whatsapp: botManager.getPublicStatus() });
    }
  });

  router.post('/bot/connect', async (req, res) => {
    try {
      await botManager.connect({ force: Boolean(req.body?.force) });
      logger.audit('bot_connect', 'Admin memicu koneksi socket Baileys.', req.auth.user.username, req.ip);
      res.json({ ok: true, whatsapp: botManager.getPublicStatus() });
    } catch (err) {
      res.status(502).json({ ok: false, error: err.message });
    }
  });

  router.post('/bot/disconnect', async (req, res) => {
    const logout = Boolean(req.body?.logout);
    const status = await botManager.disconnect({ logout });
    logger.audit(logout ? 'bot_logout' : 'bot_disconnect', `Admin memutus WhatsApp (logout=${logout}).`, req.auth.user.username, req.ip);
    res.json({ ok: true, whatsapp: status });
  });

  router.post('/bot/restart', (req, res) => {
    logger.audit('server_restart', 'Admin meminta restart proses dari dashboard.', req.auth.user.username, req.ip);
    res.json({ ok: true, message: 'Restart dijadwalkan. Halaman akan terhubung kembali secara otomatis.' });
    if (typeof scheduleRestart === 'function') {
      scheduleRestart(req.auth.user.username);
    }
  });

  // ---- COMMANDS CATALOG & SAFE RUNNER ----
  router.get('/commands', (_req, res) => {
    res.json({ ok: true, prefix: settingsRepo.get('prefix', '.'), ...registry.getCatalogSummary() });
  });

  router.post('/commands/test', async (req, res) => {
    const schema = z.object({
      command: z.string().trim().min(1).max(30),
      args: z.string().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'Command tidak valid.' });

    const cmd = registry.get(parsed.data.command);
    if (!cmd) return res.status(404).json({ ok: false, error: `Command "${parsed.data.command}" tidak ditemukan.` });
    if (cmd.requiresMedia) return res.status(400).json({ ok: false, error: 'Command media diuji lewat menu Sticker Tools / Audio Tools.' });
    if (cmd.groupOnly) return res.status(400).json({ ok: false, error: 'Command grup hanya dapat dijalankan di dalam grup WhatsApp.' });
    if (cmd.name === 'restart') return res.status(400).json({ ok: false, error: 'Gunakan tombol Restart di Bot Settings.' });

    const outputs = [];
    const mediaOutputs = [];
    const result = await runDirectCommand({
      sock: null,
      cmdName: cmd.name,
      rawArgs: parsed.data.args,
      source: 'dashboard',
      skipCooldown: true,
      parsed: {
        raw: {},
        chatJid: 'dashboard@internal',
        senderJid: `dashboard:${req.auth.user.username}`,
        senderPhone: '0',
        senderName: req.auth.user.username,
        isGroup: false,
        isFromMe: true,
        timestampMs: Date.now(),
        quotedText: '',
        mentionedJids: [],
        getBotStatus: () => botManager.getPublicStatus(),
      },
      customReply: async (text) => { outputs.push(text); },
    });
    // Also check if command returned PNG buffer (e.g. .qr / .tebakgambar)
    if (result?.result?.buffer && Buffer.isBuffer(result.result.buffer)) {
      mediaOutputs.push({
        mime: result.result.mime || 'image/png',
        dataUrl: `data:${result.result.mime || 'image/png'};base64,${result.result.buffer.toString('base64')}`,
      });
    }
    res.json({
      ok: true,
      command: cmd.name,
      executionOk: Boolean(result.ok),
      needsConfig: Boolean(result.needsConfig),
      durationMs: result.durationMs || 0,
      outputs,
      mediaOutputs,
    });
  });

  // ---- REAL MEDIA STUDIO (STICKER & AUDIO TOOLS) ----
  router.post('/media/sticker', express.json({ limit: '15mb' }), async (req, res) => {
    try {
      const { dataBase64, kind = 'image', packname = 'MEBIUS Bot', author = 'BimzOfficial', circle = false, watermark = '' } = req.body || {};
      if (!dataBase64 || typeof dataBase64 !== 'string') {
        return res.status(400).json({ ok: false, error: 'File media wajib diunggah.' });
      }
      const cleanB64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
      const inputBuf = Buffer.from(cleanB64, 'base64');
      const webpBuf = kind === 'video'
        ? await videoToAnimatedSticker(inputBuf, { packname, author })
        : await imageToSticker(inputBuf, { packname, author, circle: Boolean(circle), watermark });

      statsRepo.increment('stickers_created', 1);
      statsRepo.increment('media_processed', 1);
      logger.audit('dashboard_sticker_created', `Sticker WebP dibuat (${webpBuf.length} bytes).`, req.auth.user.username, req.ip);
      res.json({
        ok: true,
        mime: 'image/webp',
        sizeBytes: webpBuf.length,
        dataUrl: `data:image/webp;base64,${webpBuf.toString('base64')}`,
      });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.post('/media/audio', express.json({ limit: '25mb' }), async (req, res) => {
    try {
      const { dataBase64, ext = '.mp3', effect = 'tomp3', param = '' } = req.body || {};
      if (!dataBase64 || typeof dataBase64 !== 'string') {
        return res.status(400).json({ ok: false, error: 'File audio/video wajib diunggah.' });
      }
      const safeExt = /^\.[a-z0-9]{2,5}$/i.test(ext) ? ext : '.mp3';
      const cleanB64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
      const inputBuf = Buffer.from(cleanB64, 'base64');

      let ffmpegArgs;
      if (effect === 'bass') {
        const g = clamp(param || 10, 1, 20, 10);
        ffmpegArgs = ['-vn', '-af', `equalizer=f=60:width_type=h:width=60:g=${g}`, '-c:a', 'libmp3lame', '-b:a', '192k'];
      } else if (effect === 'deep') {
        ffmpegArgs = ['-vn', '-af', 'asetrate=34398,aresample=44100,atempo=1.15', '-c:a', 'libmp3lame', '-b:a', '192k'];
      } else if (effect === 'nightcore') {
        ffmpegArgs = ['-vn', '-af', 'asetrate=55125,aresample=44100,atempo=1.06', '-c:a', 'libmp3lame', '-b:a', '192k'];
      } else if (effect === 'slow') {
        ffmpegArgs = ['-vn', '-af', buildAtempoChain(clamp(param || 0.8, 0.4, 0.95, 0.8)), '-c:a', 'libmp3lame', '-b:a', '192k'];
      } else if (effect === 'fast') {
        ffmpegArgs = ['-vn', '-af', buildAtempoChain(clamp(param || 1.35, 1.05, 3.0, 1.35)), '-c:a', 'libmp3lame', '-b:a', '192k'];
      } else if (effect === 'reverse') {
        ffmpegArgs = ['-vn', '-af', 'areverse', '-c:a', 'libmp3lame', '-b:a', '192k'];
      } else if (effect === 'volume') {
        const vol = clamp(param || 1.5, 0.1, 5.0, 1.5);
        ffmpegArgs = ['-vn', '-af', `volume=${vol.toFixed(2)}`, '-c:a', 'libmp3lame', '-b:a', '192k'];
      } else {
        ffmpegArgs = ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100'];
      }

      const outBuf = await processAudioBuffer(inputBuf, { ext: safeExt, outputExt: '.mp3', ffmpegArgs });
      statsRepo.increment('audio_processed', 1);
      statsRepo.increment('media_processed', 1);
      logger.audit('dashboard_audio_processed', `Audio diproses efek "${effect}" (${outBuf.length} bytes).`, req.auth.user.username, req.ip);
      res.json({
        ok: true,
        mime: 'audio/mpeg',
        sizeBytes: outBuf.length,
        dataUrl: `data:audio/mpeg;base64,${outBuf.toString('base64')}`,
      });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  // ---- AUTOMATION (AUTO REPLIES) ----
  router.get('/automation/auto-replies', (_req, res) => {
    res.json({ ok: true, items: autoRepliesRepo.list() });
  });

  router.post('/automation/auto-replies', (req, res) => {
    const schema = z.object({
      keyword: z.string().trim().min(1).max(120),
      match_type: z.enum(['contains', 'exact', 'regex']).default('contains'),
      response: z.string().trim().min(1).max(1500),
      scope: z.enum(['all', 'group', 'private']).default('all'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'Input auto reply tidak valid.' });
    if (parsed.data.match_type === 'regex' && !isSafeRegex(parsed.data.keyword)) {
      return res.status(400).json({ ok: false, error: 'Pola regex tidak valid atau berisiko ReDoS.' });
    }
    const item = autoRepliesRepo.add({
      keyword: parsed.data.keyword,
      matchType: parsed.data.match_type,
      response: parsed.data.response,
      scope: parsed.data.scope,
      createdBy: req.auth.user.username,
    });
    logger.audit('autoreply_created', `Auto-reply #${item.id} ditambahkan.`, req.auth.user.username, req.ip);
    res.json({ ok: true, item });
  });

  router.patch('/automation/auto-replies/:id', (req, res) => {
    const id = Number(req.params.id);
    const item = autoRepliesRepo.toggle(id, Boolean(req.body?.enabled));
    if (!item) return res.status(404).json({ ok: false, error: 'Auto reply tidak ditemukan.' });
    res.json({ ok: true, item });
  });

  router.delete('/automation/auto-replies/:id', (req, res) => {
    const ok = autoRepliesRepo.remove(Number(req.params.id));
    if (!ok) return res.status(404).json({ ok: false, error: 'Auto reply tidak ditemukan.' });
    logger.audit('autoreply_deleted', `Auto-reply #${req.params.id} dihapus.`, req.auth.user.username, req.ip);
    res.json({ ok: true });
  });

  // ---- GROUPS & BLOCKED USERS ----
  router.get('/groups', async (_req, res) => {
    const dbGroups = groupsRepo.list();
    let liveGroups = [];
    if (botManager.sock && botManager.status === 'open') {
      try {
        const fetched = await botManager.sock.groupFetchAllParticipating();
        liveGroups = Object.values(fetched || {}).map((g) => ({
          jid: g.id,
          subject: g.subject,
          size: g.participants?.length || 0,
          announce: Boolean(g.announce),
        }));
        for (const g of liveGroups) groupsRepo.ensure(g.jid, g.subject);
      } catch {
        liveGroups = [];
      }
    }
    res.json({ ok: true, groups: groupsRepo.list(), liveGroups, blockedUsers: blockedRepo.list() });
  });

  router.patch('/groups/:jid', (req, res) => {
    const jid = decodeURIComponent(req.params.jid);
    const updated = groupsRepo.update(jid, req.body || {});
    logger.audit('group_updated', `Pengaturan grup ${jid} diperbarui.`, req.auth.user.username, req.ip);
    res.json({ ok: true, group: updated });
  });

  router.delete('/blocked/:jid', (req, res) => {
    const jid = decodeURIComponent(req.params.jid);
    blockedRepo.remove(jid);
    logger.audit('unblock_dashboard', `Blokir dibuka untuk ${jid}.`, req.auth.user.username, req.ip);
    res.json({ ok: true });
  });

  // ---- API PROVIDERS (KEYS ENCRYPTED, NEVER RETURNED PLAINTEXT) ----
  router.get('/providers', (_req, res) => {
    res.json({ ok: true, providers: providersRepo.listSafe() });
  });

  router.patch('/providers/:name', (req, res) => {
    const schema = z.object({
      endpoint_url: z.string().max(300).optional(),
      model: z.string().max(120).optional(),
      enabled: z.boolean().optional(),
      api_key: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'Konfigurasi provider tidak valid.' });
    const updated = providersRepo.update(req.params.name, parsed.data);
    if (!updated) return res.status(404).json({ ok: false, error: 'Provider tidak ditemukan.' });
    logger.audit('provider_updated', `Provider "${req.params.name}" diperbarui (enabled=${updated.enabled}).`, req.auth.user.username, req.ip);
    res.json({ ok: true, provider: updated });
  });

  // ---- BOT SETTINGS ----
  router.get('/settings', (_req, res) => {
    res.json({ ok: true, settings: settingsRepo.getAll() });
  });

  router.patch('/settings', (req, res) => {
    const allowed = new Set([
      'bot_name', 'prefix', 'owner_number', 'owner_name', 'bot_bio',
      'maintenance_mode', 'maintenance_reason', 'autoread_global',
      'autoreact_global', 'autoreact_emoji', 'interactive_mode',
      'sticker_packname', 'sticker_author', 'pairing_label', 'timezone',
      'command_cooldown_ms', 'allow_group_commands', 'allow_private_commands',
      'allow_registration',
    ]);
    const patch = req.body || {};
    const changed = [];
    for (const [k, v] of Object.entries(patch)) {
      if (!allowed.has(k)) continue;
      if (k === 'prefix' && (!String(v).trim() || String(v).trim().length > 3 || /\s/.test(String(v)))) {
        return res.status(400).json({ ok: false, error: 'Prefix harus 1–3 karakter tanpa spasi.' });
      }
      settingsRepo.set(k, v, req.auth.user.username);
      changed.push(k);
    }
    logger.audit('settings_updated', `Settings diperbarui: ${changed.join(', ')}`, req.auth.user.username, req.ip);
    res.json({ ok: true, settings: settingsRepo.getAll(), changed });
  });

  // ---- LOGS & BACKUPS ----
  router.get('/logs', (req, res) => {
    const type = String(req.query.type || 'system');
    const limit = clamp(req.query.limit || 80, 1, 200, 80);
    if (type === 'commands') return res.json({ ok: true, type, items: logsRepo.recentCommandLogs(limit) });
    if (type === 'messages') return res.json({ ok: true, type, items: logsRepo.recentMessageLogs(limit) });
    if (type === 'audit') return res.json({ ok: true, type, items: logsRepo.recentSystemLogs({ limit, category: 'audit' }) });
    return res.json({ ok: true, type: 'system', items: logsRepo.recentSystemLogs({ limit }) });
  });

  router.get('/backups', (_req, res) => {
    res.json({ ok: true, backups: listBackups() });
  });

  router.post('/backups', async (req, res) => {
    try {
      const info = await createEncryptedBackup({ actor: req.auth.user.username });
      res.json({ ok: true, backup: info });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // ---- OVERHAUL v2: MESSAGE LAYOUT STUDIO (30 LAYOUTS + CUSTOM EDITOR) ----
  router.get('/layouts', (_req, res) => {
    res.json({
      ok: true,
      layouts: listLayouts(),
      assignments: getAssignments(),
      scopes: LAYOUT_SCOPES,
    });
  });

  router.post('/layouts', (req, res) => {
    try {
      const layout = saveLayout(req.body || {}, req.auth.user.username);
      logger.audit('layout_saved', `Layout "${layout.name}" (${layout.slug}) disimpan.`, req.auth.user.username, req.ip);
      res.json({ ok: true, layout, layouts: listLayouts() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.post('/layouts/assign', (req, res) => {
    try {
      const { scope, layout_slug } = req.body || {};
      const assignments = setAssignment(scope, layout_slug);
      logger.audit('layout_assigned', `Scope "${scope}" diatur ke layout "${layout_slug}".`, req.auth.user.username, req.ip);
      res.json({ ok: true, assignments });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.post('/layouts/preview', (req, res) => {
    try {
      const { slug, scope = 'menu', overrideDraft = null, sample = {} } = req.body || {};
      let rendered = '';
      if (overrideDraft && overrideDraft.template) {
        const tempLayout = { ...overrideDraft };
        rendered = renderWhatsAppMessage({
          scope,
          layoutSlug: null,
          title: sample.title || 'MENU UTAMA',
          body: sample.body || 'Pilih kategori menu atau perintah di bawah untuk mulai otomasi.',
          command: sample.command || 'menu',
          pushname: sample.pushname || 'Rizky Pratama',
          sender: sample.sender || '6281234567890',
          status: botManager.status === 'open' ? 'ONLINE' : 'OFFLINE',
          uptimeMs: process.uptime() * 1000,
          totalCommands: registry.commands.size,
          items: sample.items || ['Status Server: Stabil', 'Database: SQLite WAL Aktif', 'Engine: Media & Automasi'],
        });
        // Direct render of draft template with live placeholders
        const now = new Date();
        const map = {
          bot_name: settingsRepo.get('bot_name', config.botName).toUpperCase(),
          owner_name: settingsRepo.get('owner_name', config.ownerName),
          prefix: settingsRepo.get('prefix', '.'),
          pushname: sample.pushname || 'Rizky Pratama',
          sender: sample.sender || '6281234567890',
          status: botManager.status === 'open' ? 'ONLINE' : 'OFFLINE',
          runtime: `${Math.floor(process.uptime() / 60)}m`,
          date: now.toLocaleDateString('id-ID'),
          time: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          command: sample.command || 'menu',
          total_commands: String(registry.commands.size),
          version: `v${config.botVersion}`,
          title: sample.title || 'MENU UTAMA',
          body: sample.body || 'Contoh konten pratinjau langsung MEBIUS Message Layout Studio.',
          items: (sample.items || ['Status Server: Stabil', 'Media Engine: Ready', 'Total Command: ' + registry.commands.size]).map((x) => `• ${x}`).join('\n'),
        };
        const tpl = [tempLayout.header_text || tempLayout.header, tempLayout.template, tempLayout.footer_text || tempLayout.footer].filter(Boolean).join('\n');
        const map2 = { ...map, botname: map.bot_name, ownername: map.owner_name };
        rendered = tpl
          .replace(/\{\{([a-z0-9_]+)\}\}/gi, (m, k) => (k in map2 ? map2[k] : m))
          .replace(/\{([a-z0-9_]+)\}/gi, (m, k) => (k in map2 ? map2[k] : m));
      } else {
        rendered = renderWhatsAppMessage({
          scope,
          layoutSlug: slug || undefined,
          title: sample.title || 'MENU UTAMA',
          body: sample.body || 'Pilih kategori menu di bawah untuk melihat daftar perintah:',
          command: sample.command || 'menu',
          pushname: sample.pushname || 'Rizky Pratama',
          sender: sample.sender || '6281234567890',
          status: botManager.status === 'open' ? 'ONLINE' : 'OFFLINE',
          uptimeMs: process.uptime() * 1000,
          totalCommands: registry.commands.size,
          items: sample.items || ['Status Server: Stabil', 'Database: SQLite WAL Aktif', 'Engine: Media & Automasi'],
        });
      }
      res.json({ ok: true, rendered });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.post('/layouts/:slug/reset', (req, res) => {
    try {
      const layout = resetBuiltinLayout(req.params.slug);
      res.json({ ok: true, layout, layouts: listLayouts() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.delete('/layouts/:slug', (req, res) => {
    try {
      const out = deleteCustomLayout(req.params.slug);
      res.json({ ok: true, ...out, layouts: listLayouts(), assignments: getAssignments() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.get('/layouts/export', (_req, res) => {
    res.setHeader('Content-Disposition', 'attachment; filename="mebius-layouts-config.json"');
    res.json({ ok: true, ...exportLayoutsConfig() });
  });

  router.post('/layouts/import', (req, res) => {
    try {
      const out = importLayoutsConfig(req.body || {}, req.auth.user.username);
      logger.audit('layouts_imported', `Import layout: ${out.imported} layout, ${out.assigned} assignment.`, req.auth.user.username, req.ip);
      res.json({ ok: true, ...out, layouts: listLayouts(), assignments: getAssignments() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  // ---- OVERHAUL v2: .BRAT & .SA SOUND STICKER TOOLS ----
  router.post('/tools/brat', async (req, res) => {
    try {
      const text = String(req.body?.text || '').trim();
      if (!text) return res.status(400).json({ ok: false, error: 'Masukkan teks untuk stiker Brat.' });
      const buf = await generateBratSticker(text);
      res.json({
        ok: true,
        mime: 'image/webp',
        sizeBytes: buf.length,
        dataUrl: `data:image/webp;base64,${buf.toString('base64')}`,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  router.get('/tools/sa-sessions', (_req, res) => {
    res.json({ ok: true, sessions: listActiveSaSessions() });
  });

  router.post('/tools/sound-sticker', express.json({ limit: '25mb' }), async (req, res) => {
    try {
      const { mediaBase64, mediaType = 'image', audioBase64 = null, durationSec = 10 } = req.body || {};
      if (!mediaBase64) return res.status(400).json({ ok: false, error: 'Media (foto/video/stiker) wajib diunggah.' });
      const mediaBuffer = Buffer.from(String(mediaBase64).replace(/^data:[^;]+;base64,/, ''), 'base64');
      const audioBuffer = audioBase64
        ? Buffer.from(String(audioBase64).replace(/^data:[^;]+;base64,/, ''), 'base64')
        : null;
      const result = await buildNativeSoundSticker({
        mediaBuffer,
        mediaType: ['video', 'sticker'].includes(mediaType) ? mediaType : 'image',
        audioBuffer,
        maxDurationSec: Number(durationSec) || 10,
      });
      statsRepo.increment('stickers_created', 1);
      res.json({
        ok: true,
        mode: 'native_whatsapp_sound_sticker',
        animated: result.animated,
        hasSound: result.hasSound,
        stickerMime: result.stickerMime,
        stickerBytes: result.stickerBytes,
        stickerDataUrl: `data:image/webp;base64,${result.stickerBuffer.toString('base64')}`,
        soundMime: result.soundMime,
        soundBytes: result.soundBytes,
        soundBitrate: result.soundBitrate,
        soundDuration: result.soundDuration,
        soundDataUrl: result.soundBuffer
          ? `data:audio/ogg;base64,${result.soundBuffer.toString('base64')}`
          : null,
        validation: result.validation,
        protocolNote: result.hasSound
          ? 'Valid native WhatsApp Sound Sticker (WebP 512×512 + mono Ogg/Opus ≤1 MB, audioStickerMessage).'
          : 'Stiker WebP 512×512 siap. Tambahkan file audio atau gunakan video bersuara untuk menghasilkan Sound Sticker asli.',
      });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  // ---- v3.1: .ALLMENU LAYOUT ORGANIZER ----
  router.get('/allmenu-config', (_req, res) => {
    const cfg = getAllmenuConfig();
    const prefix = settingsRepo.get('prefix', '.');
    res.json({
      ok: true,
      config: cfg,
      styles: ALLMENU_STYLES,
      categories: CATEGORY_ORDER,
      preview: registry.buildFullCatalogText(prefix, cfg),
    });
  });

  router.post('/allmenu-config', (req, res) => {
    try {
      const cfg = saveAllmenuConfig(req.body || {}, req.auth.user.username);
      const prefix = settingsRepo.get('prefix', '.');
      logger.audit('allmenu_updated', `Layout .allmenu diubah ke "${cfg.style}".`, req.auth.user.username, req.ip);
      res.json({
        ok: true,
        config: cfg,
        preview: registry.buildFullCatalogText(prefix, cfg),
      });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.post('/allmenu-preview', (req, res) => {
    const prefix = settingsRepo.get('prefix', '.');
    res.json({
      ok: true,
      preview: registry.buildFullCatalogText(prefix, req.body || {}),
    });
  });

  // ---- v3.3: MENU & ALLMENU GALLERY IMAGE + AUDIO + WEBSITE PROMO ----
  router.get('/menu-media', (_req, res) => {
    res.json({ ok: true, state: getPublicMenuMediaState() });
  });

  router.patch('/menu-media/settings', (req, res) => {
    try {
      const state = updateMenuMediaConfig(req.body || {}, req.auth.user.username);
      logger.audit('menu_media_settings', `Pengaturan promo/media menu diperbarui (${state.websiteUrl}).`, req.auth.user.username, req.ip);
      res.json({ ok: true, state });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.post('/menu-media/upload', express.json({ limit: '16mb' }), async (req, res) => {
    try {
      const { kind, dataBase64 } = req.body || {};
      if (!['image', 'audio'].includes(kind)) {
        return res.status(400).json({ ok: false, error: 'Tipe media harus image atau audio.' });
      }
      if (!dataBase64 || typeof dataBase64 !== 'string') {
        return res.status(400).json({ ok: false, error: 'File belum dipilih.' });
      }
      const buf = Buffer.from(dataBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
      const state = await saveMenuMediaFile(kind, buf, req.auth.user.username);
      res.json({ ok: true, state });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.delete('/menu-media/:kind', (req, res) => {
    try {
      const state = deleteMenuMediaFile(req.params.kind, req.auth.user.username);
      res.json({ ok: true, state });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.get('/menu-media/file/:kind', (req, res) => {
    const info = getMenuMediaFilePath(req.params.kind);
    if (!info) return res.status(404).end();
    res.setHeader('Content-Type', info.mime);
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(info.path);
  });

  router.get('/external-apis/status', (_req, res) => {
    const c = getCobaltConfig();
    res.json({
      ok: true,
      ...getExternalApiSummary(),
      cobalt: { configured: Boolean(c), url: c?.url || '' },
    });
  });

  // ---- v3.5: COBALT v11 SELF-HOSTED / INSTANCE TESTER ----
  router.get('/cobalt/status', async (_req, res) => {
    const c = getCobaltConfig();
    res.json({ ok: true, configured: Boolean(c), url: c?.url || '', hasKey: Boolean(c?.apiKey) });
  });

  router.post('/cobalt/test', async (req, res) => {
    const result = await probeCobaltInstance(req.body?.url || '', req.body?.api_key || '');
    res.status(result.ok ? 200 : 400).json(result);
  });

  // ---- v3.1: REAL AI MODEL CATALOG, CONFIG & LIVE TEST ----
  router.get('/ai/models', (_req, res) => {
    res.json({
      ok: true,
      gemini: GEMINI_MODELS,
      presets: PROVIDER_MODEL_PRESETS,
    });
  });

  router.get('/ai/config', (_req, res) => {
    res.json({
      ok: true,
      config: getAiConfig(),
      providers: providersRepo.listSafe().filter((p) => p.service_type === 'ai'),
    });
  });

  router.post('/ai/config', (req, res) => {
    try {
      const next = saveAiConfig(req.body || {}, req.auth.user.username);
      logger.audit('ai_config_updated', `AI Config diperbarui (preferred=${next.preferredProvider || 'auto'}, thinking=${next.thinkingLevel}).`, req.auth.user.username, req.ip);
      res.json({ ok: true, config: next });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.post('/providers/:name/models', async (req, res) => {
    try {
      const live = await fetchLiveProviderModels(req.params.name);
      res.json({ ok: true, ...live });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.post('/ai/test', async (req, res) => {
    try {
      const { prompt = 'Sebutkan satu kalimat singkat bahwa koneksi berhasil.', provider = null, model = null } = req.body || {};
      const out = await runAiPrompt({
        prompt: String(prompt).slice(0, 500),
        overrideProvider: provider || null,
        overrideModel: model || null,
      });
      res.json({ ok: true, ...out });
    } catch (err) {
      res.status(err.code === 'NEEDS_CONFIGURATION' ? 400 : 502).json({
        ok: false,
        needsConfiguration: err.code === 'NEEDS_CONFIGURATION',
        error: err.message,
      });
    }
  });

  // ---- OVERHAUL v2: API HEALTH CHECK & REAL API LOGS ----
  router.post('/providers/:name/test', async (req, res) => {
    try {
      const result = await probeProviderHealth(req.params.name);
      res.json({ ok: true, result, providers: providersRepo.listSafe() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  router.get('/api-logs', (req, res) => {
    const limit = clamp(req.query.limit || 80, 10, 250, 80);
    const provider = String(req.query.provider || '');
    res.json({ ok: true, items: listApiLogs({ limit, provider }) });
  });

  // ---- OVERHAUL v2: DATABASE & STORAGE + SECURITY CENTER ----
  router.get('/system/db-stats', (_req, res) => {
    const db = getDb();
    const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all();
    const counts = tables.map((t) => {
      const c = db.prepare(`SELECT COUNT(*) AS n FROM "${t.name}"`).get();
      return { table: t.name, rows: c.n };
    });
    let fileSizeBytes = 0;
    const dbFilePath = config.databasePath || config.dbPath || '';
    try { if (dbFilePath) fileSizeBytes = fs.statSync(dbFilePath).size; } catch { /* ignore */ }
    if (!fileSizeBytes) {
      const pc = db.pragma('page_count', { simple: true }) || 0;
      const ps = db.pragma('page_size', { simple: true }) || 4096;
      fileSizeBytes = pc * ps;
    }
    const walMode = db.pragma('journal_mode', { simple: true });
    res.json({
      ok: true,
      dbPath: dbFilePath || 'data/mebius.db',
      fileSizeBytes,
      walMode,
      tables: counts,
      backups: listBackups().length,
      tempFiles: (() => { try { return fs.readdirSync(config.tempDir).length; } catch { return 0; } })(),
    });
  });

  router.post('/system/db-vacuum', (req, res) => {
    try {
      getDb().exec('VACUUM;');
      logger.audit('db_vacuum', 'SQLite VACUUM dijalankan.', req.auth.user.username, req.ip);
      res.json({ ok: true, message: 'Database SQLite dioptimalkan (VACUUM).' });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  router.get('/system/security', (_req, res) => {
    const db = getDb();
    const admins = db.prepare(`SELECT id, username, role, created_at, last_login_at FROM admin_users ORDER BY id ASC`).all();
    const activeSessions = db.prepare(`SELECT COUNT(*) AS n FROM admin_sessions WHERE expires_at > datetime('now')`).get().n;
    const recentAudits = logsRepo.recentSystemLogs({ limit: 15, category: 'audit' });
    const keyFilePath = path.join(path.dirname(config.databasePath), '.encryption.key');
    res.json({
      ok: true,
      posture: {
        httpOnlyCookie: true,
        sameSite: 'Lax',
        secureCookieInProd: config.isProd,
        csrfProtection: true,
        rateLimiting: true,
        apiKeyEncryption: Boolean(
          (config.encryptionKeyHex && /^[0-9a-fA-F]{64}$/.test(config.encryptionKeyHex))
          || fs.existsSync(keyFilePath)
        ),
        registrationEnabled: settingsRepo.getBool('allow_registration', true),
        helmetHeaders: true,
        activeSessions,
      },
      users: admins,
      recentAudits,
    });
  });

  return router;
}
