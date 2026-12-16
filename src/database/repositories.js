import { getDb } from './index.js';
import { todayIsoDate, safeJsonParse, jidToPhone } from '../utils/helpers.js';
import { encryptString, decryptString, maskSecret } from '../utils/crypto.js';
import { config } from '../config.js';

export const settingsRepo = {
  get(key, fallback = '') {
    const row = getDb().prepare(`SELECT value FROM bot_settings WHERE key = ?`).get(key);
    return row ? row.value : fallback;
  },
  getBool(key, fallback = false) {
    const val = this.get(key, fallback ? 'true' : 'false');
    return val === 'true' || val === '1' || val === 'on';
  },
  getAll() {
    const rows = getDb().prepare(`SELECT key, value, updated_at, updated_by FROM bot_settings ORDER BY key`).all();
    const map = {};
    for (const r of rows) map[r.key] = r.value;
    return map;
  },
  set(key, value, updatedBy = 'system') {
    getDb()
      .prepare(`INSERT INTO bot_settings (key, value, updated_at, updated_by) VALUES (?, ?, datetime('now'), ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now'), updated_by=excluded.updated_by`)
      .run(String(key), String(value ?? ''), String(updatedBy));
  },
};

export const sessionRepo = {
  getPrimary() {
    return getDb().prepare(`SELECT * FROM bot_sessions WHERE session_name = 'primary'`).get();
  },
  updateStatus(status, extra = {}) {
    const db = getDb();
    const fields = ['status = ?', `updated_at = datetime('now')`];
    const params = [status];
    for (const col of ['phone_number', 'jid', 'push_name', 'browser_identity', 'pairing_label', 'disconnect_reason']) {
      if (col in extra) {
        fields.push(`${col} = ?`);
        params.push(extra[col]);
      }
    }
    if (status === 'open' || status === 'connected') {
      fields.push(`last_connected_at = datetime('now')`);
    }
    if (status === 'disconnected' || status === 'close' || status === 'logged_out') {
      fields.push(`last_disconnected_at = datetime('now')`);
    }
    params.push('primary');
    db.prepare(`UPDATE bot_sessions SET ${fields.join(', ')} WHERE session_name = ?`).run(...params);
    return this.getPrimary();
  },
};

export const usersRepo = {
  upsert({ jid, name = null, isOwner = false }) {
    if (!jid) return null;
    const db = getDb();
    const phone = jidToPhone(jid);
    const existing = db.prepare(`SELECT * FROM user_data WHERE jid = ?`).get(jid);
    if (!existing) {
      db.prepare(`INSERT INTO user_data (jid, phone, name, role) VALUES (?, ?, ?, ?)`).run(jid, phone, name || phone, isOwner ? 'owner' : 'user');
    } else {
      db.prepare(`UPDATE user_data SET name = COALESCE(?, name), phone = COALESCE(?, phone), last_seen_at = datetime('now'), role = CASE WHEN ? = 1 THEN 'owner' ELSE role END WHERE jid = ?`).run(name, phone, isOwner ? 1 : 0, jid);
    }
    return db.prepare(`SELECT * FROM user_data WHERE jid = ?`).get(jid);
  },
  incrementCommands(jid) {
    getDb().prepare(`UPDATE user_data SET commands_used = commands_used + 1, last_seen_at = datetime('now') WHERE jid = ?`).run(jid);
  },
  addWarning(jid, delta = 1) {
    getDb().prepare(`UPDATE user_data SET warnings = MAX(0, warnings + ?), last_seen_at = datetime('now') WHERE jid = ?`).run(delta, jid);
    const row = getDb().prepare(`SELECT warnings FROM user_data WHERE jid = ?`).get(jid);
    return row ? row.warnings : 0;
  },
  addScore(jid, delta = 10, win = false) {
    getDb().prepare(`UPDATE user_data SET score = score + ?, game_wins = game_wins + ?, last_seen_at = datetime('now') WHERE jid = ?`).run(delta, win ? 1 : 0, jid);
  },
  get(jid) {
    return getDb().prepare(`SELECT * FROM user_data WHERE jid = ?`).get(jid);
  },
  setBlocked(jid, blocked) {
    getDb().prepare(`UPDATE user_data SET is_blocked = ? WHERE jid = ?`).run(blocked ? 1 : 0, jid);
  },
  count() {
    return getDb().prepare(`SELECT COUNT(*) AS cnt FROM user_data`).get().cnt;
  },
};

export const blockedRepo = {
  isBlocked(jid) {
    return Boolean(getDb().prepare(`SELECT 1 FROM blocked_users WHERE jid = ?`).get(jid));
  },
  add({ jid, phone = '', reason = 'Diblokir oleh owner', blockedBy = 'owner' }) {
    getDb()
      .prepare(`INSERT INTO blocked_users (jid, phone, reason, blocked_by) VALUES (?, ?, ?, ?) ON CONFLICT(jid) DO UPDATE SET reason=excluded.reason, blocked_by=excluded.blocked_by, created_at=datetime('now')`)
      .run(jid, phone || jidToPhone(jid), reason, blockedBy);
    usersRepo.setBlocked(jid, true);
  },
  remove(jid) {
    const info = getDb().prepare(`DELETE FROM blocked_users WHERE jid = ?`).run(jid);
    usersRepo.setBlocked(jid, false);
    return info.changes > 0;
  },
  list() {
    return getDb().prepare(`SELECT * FROM blocked_users ORDER BY created_at DESC`).all();
  },
};

export const groupsRepo = {
  ensure(jid, name = null) {
    const db = getDb();
    let row = db.prepare(`SELECT * FROM group_data WHERE jid = ?`).get(jid);
    if (!row) {
      db.prepare(`INSERT INTO group_data (jid, name) VALUES (?, ?)`).run(jid, name || jid);
      row = db.prepare(`SELECT * FROM group_data WHERE jid = ?`).get(jid);
    } else if (name && name !== row.name) {
      db.prepare(`UPDATE group_data SET name = ?, updated_at = datetime('now') WHERE jid = ?`).run(name, jid);
      row.name = name;
    }
    return { ...row, filter_words: safeJsonParse(row.filter_words_json, []) };
  },
  update(jid, patch) {
    this.ensure(jid);
    const allowed = [
      'name', 'welcome_enabled', 'welcome_message', 'goodbye_enabled', 'goodbye_message',
      'antispam_enabled', 'antispam_limit', 'antispam_window_sec', 'antispam_action',
      'antlink_enabled', 'antlink_action', 'antilinkgc_enabled', 'antilinkgc_action',
      'antibot_enabled', 'antibot_action', 'filter_enabled', 'filter_action', 'filter_words_json',
      'autoread_override', 'autoreact_override', 'autoreact_emoji',
    ];
    const sets = [`updated_at = datetime('now')`];
    const params = [];
    for (const [k, v] of Object.entries(patch)) {
      if (!allowed.includes(k)) continue;
      sets.push(`${k} = ?`);
      params.push(v);
    }
    if (sets.length === 1) return this.ensure(jid);
    params.push(jid);
    getDb().prepare(`UPDATE group_data SET ${sets.join(', ')} WHERE jid = ?`).run(...params);
    return this.ensure(jid);
  },
  list() {
    return getDb().prepare(`SELECT * FROM group_data ORDER BY updated_at DESC`).all().map((r) => ({
      ...r,
      filter_words: safeJsonParse(r.filter_words_json, []),
    }));
  },
};

export const autoRepliesRepo = {
  list({ enabledOnly = false } = {}) {
    const sql = enabledOnly
      ? `SELECT * FROM auto_replies WHERE enabled = 1 ORDER BY id DESC`
      : `SELECT * FROM auto_replies ORDER BY id DESC`;
    return getDb().prepare(sql).all();
  },
  add({ keyword, matchType = 'contains', response, scope = 'all', chatJid = null, createdBy = 'owner' }) {
    const info = getDb()
      .prepare(`INSERT INTO auto_replies (keyword, match_type, response, scope, chat_jid, created_by) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(keyword.trim(), matchType, response, scope, chatJid, createdBy);
    return getDb().prepare(`SELECT * FROM auto_replies WHERE id = ?`).get(info.lastInsertRowid);
  },
  toggle(id, enabled) {
    getDb().prepare(`UPDATE auto_replies SET enabled = ?, updated_at = datetime('now') WHERE id = ?`).run(enabled ? 1 : 0, id);
    return getDb().prepare(`SELECT * FROM auto_replies WHERE id = ?`).get(id);
  },
  remove(id) {
    return getDb().prepare(`DELETE FROM auto_replies WHERE id = ?`).run(id).changes > 0;
  },
  hit(id) {
    getDb().prepare(`UPDATE auto_replies SET hit_count = hit_count + 1 WHERE id = ?`).run(id);
  },
};

export const statsRepo = {
  _ensureToday() {
    const d = todayIsoDate(config.timezone);
    getDb().prepare(`INSERT OR IGNORE INTO bot_statistics (stat_date) VALUES (?)`).run(d);
    return d;
  },
  increment(field, amount = 1) {
    const allowed = new Set([
      'messages_received', 'messages_sent', 'commands_total', 'commands_success', 'commands_failed',
      'media_processed', 'stickers_created', 'audio_processed', 'video_processed', 'images_processed', 'errors_count',
    ]);
    if (!allowed.has(field)) return;
    const d = this._ensureToday();
    getDb().prepare(`UPDATE bot_statistics SET ${field} = ${field} + ?, updated_at = datetime('now') WHERE stat_date = ?`).run(amount, d);
  },
  getSummary() {
    this._ensureToday();
    const db = getDb();
    const totals = db.prepare(`
      SELECT
        COALESCE(SUM(messages_received),0) AS messages_received,
        COALESCE(SUM(messages_sent),0) AS messages_sent,
        COALESCE(SUM(commands_total),0) AS commands_total,
        COALESCE(SUM(commands_success),0) AS commands_success,
        COALESCE(SUM(commands_failed),0) AS commands_failed,
        COALESCE(SUM(media_processed),0) AS media_processed,
        COALESCE(SUM(stickers_created),0) AS stickers_created,
        COALESCE(SUM(audio_processed),0) AS audio_processed,
        COALESCE(SUM(video_processed),0) AS video_processed,
        COALESCE(SUM(images_processed),0) AS images_processed,
        COALESCE(SUM(errors_count),0) AS errors_count
      FROM bot_statistics
    `).get();
    const today = db.prepare(`SELECT * FROM bot_statistics WHERE stat_date = ?`).get(todayIsoDate(config.timezone));
    const daily = db.prepare(`SELECT * FROM bot_statistics ORDER BY stat_date DESC LIMIT 14`).all().reverse();
    return { totals, today, daily };
  },
};

export const logsRepo = {
  addCommandLog(entry) {
    getDb()
      .prepare(`INSERT INTO command_logs (command, category, sender_jid, sender_name, chat_jid, is_group, args_preview, status, duration_ms, error_message, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        entry.command, entry.category || '', entry.sender_jid || '', entry.sender_name || '',
        entry.chat_jid || '', entry.is_group ? 1 : 0, String(entry.args_preview || '').slice(0, 120),
        entry.status, Number(entry.duration_ms || 0), entry.error_message ? String(entry.error_message).slice(0, 300) : null,
        entry.source || 'whatsapp'
      );
  },
  addMessageLog(entry) {
    getDb()
      .prepare(`INSERT INTO message_logs (message_id, chat_jid, sender_jid, sender_name, is_group, message_type, content_preview, has_media, is_from_me) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        entry.message_id || '', entry.chat_jid || '', entry.sender_jid || '', entry.sender_name || '',
        entry.is_group ? 1 : 0, entry.message_type || 'text', String(entry.content_preview || '').slice(0, 200),
        entry.has_media ? 1 : 0, entry.is_from_me ? 1 : 0
      );
  },
  addSystemLog(entry) {
    getDb()
      .prepare(`INSERT INTO system_logs (level, category, event, message, actor, ip_address, meta_json) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(entry.level || 'info', entry.category || 'system', entry.event || 'log', entry.message || '', entry.actor || 'system', entry.ip_address || null, entry.meta_json || null);
  },
  recentCommandLogs(limit = 50) {
    return getDb().prepare(`SELECT * FROM command_logs ORDER BY id DESC LIMIT ?`).all(Math.min(200, Math.max(1, limit)));
  },
  recentMessageLogs(limit = 50) {
    return getDb().prepare(`SELECT * FROM message_logs ORDER BY id DESC LIMIT ?`).all(Math.min(200, Math.max(1, limit)));
  },
  recentSystemLogs({ limit = 100, category = null, level = null } = {}) {
    const clauses = [];
    const params = [];
    if (category) { clauses.push('category = ?'); params.push(category); }
    if (level) { clauses.push('level = ?'); params.push(level); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(Math.min(300, Math.max(1, limit)));
    return getDb().prepare(`SELECT id, level, category, event, message, actor, ip_address, meta_json, created_at FROM system_logs ${where} ORDER BY id DESC LIMIT ?`).all(...params);
  },
  lastCommand() {
    return getDb().prepare(`SELECT command, category, sender_name, status, duration_ms, created_at FROM command_logs ORDER BY id DESC LIMIT 1`).get() || null;
  },
  lastMessage() {
    return getDb().prepare(`SELECT chat_jid, sender_name, message_type, content_preview, is_group, created_at FROM message_logs ORDER BY id DESC LIMIT 1`).get() || null;
  },
};

const ENV_KEY_MAP = {
  openai: 'openaiApiKey',
  gemini: 'geminiApiKey',
  groq: 'groqApiKey',
  openrouter: 'openrouterApiKey',
  custom_ai: 'customAiApiKey',
  removebg: 'removebgApiKey',
  cobalt: 'cobaltApiKey',
  downloader_custom: 'downloaderApiKey',
  openweather: 'openweatherApiKey',
  bitly: 'bitlyApiKey',
};

export const providersRepo = {
  listSafe() {
    return getDb().prepare(`SELECT id, service_type, provider_name, display_name, endpoint_url, model, api_key_encrypted, enabled, last_status, last_checked_at, config_json, updated_at FROM api_providers ORDER BY service_type, id`).all().map((row) => {
      let hasKey = Boolean(row.api_key_encrypted);
      let keyPreview = '';
      if (row.api_key_encrypted) {
        try {
          keyPreview = maskSecret(decryptString(row.api_key_encrypted));
        } catch {
          keyPreview = '***';
        }
      } else if (ENV_KEY_MAP[row.provider_name] && config.providers[ENV_KEY_MAP[row.provider_name]]) {
        hasKey = true;
        keyPreview = maskSecret(config.providers[ENV_KEY_MAP[row.provider_name]]) + ' (env)';
      }
      const { api_key_encrypted, ...safe } = row;
      return { ...safe, has_key: hasKey, key_preview: keyPreview, config: safeJsonParse(row.config_json, {}) };
    });
  },
  getResolved(providerName) {
    const row = getDb().prepare(`SELECT * FROM api_providers WHERE provider_name = ?`).get(providerName);
    if (!row) return null;
    let apiKey = '';
    if (row.api_key_encrypted) {
      try { apiKey = decryptString(row.api_key_encrypted); } catch { apiKey = ''; }
    }
    if (!apiKey && ENV_KEY_MAP[providerName]) {
      apiKey = config.providers[ENV_KEY_MAP[providerName]] || '';
    }
    return {
      ...row,
      apiKey,
      enabled: Boolean(row.enabled),
      config: safeJsonParse(row.config_json, {}),
    };
  },
  update(providerName, patch) {
    const existing = getDb().prepare(`SELECT * FROM api_providers WHERE provider_name = ?`).get(providerName);
    if (!existing) return null;
    const fields = [`updated_at = datetime('now')`];
    const params = [];
    if ('endpoint_url' in patch) { fields.push('endpoint_url = ?'); params.push(String(patch.endpoint_url || '').trim()); }
    if ('model' in patch) { fields.push('model = ?'); params.push(String(patch.model || '').trim()); }
    if ('enabled' in patch) { fields.push('enabled = ?'); params.push(patch.enabled ? 1 : 0); }
    if ('last_status' in patch) { fields.push('last_status = ?'); params.push(String(patch.last_status)); fields.push(`last_checked_at = datetime('now')`); }
    if ('api_key' in patch && patch.api_key !== undefined) {
      const k = String(patch.api_key).trim();
      fields.push('api_key_encrypted = ?');
      params.push(k ? encryptString(k) : '');
      if (k) fields.push(`last_status = 'configured'`);
    }
    if ('config' in patch && typeof patch.config === 'object') {
      fields.push('config_json = ?');
      params.push(JSON.stringify(patch.config));
    }
    params.push(providerName);
    getDb().prepare(`UPDATE api_providers SET ${fields.join(', ')} WHERE provider_name = ?`).run(...params);
    return this.listSafe().find((p) => p.provider_name === providerName);
  },
};

export const adminRepo = {
  countUsers() {
    return getDb().prepare(`SELECT COUNT(*) AS cnt FROM admin_users`).get().cnt;
  },
  findByUsername(username) {
    const cleaned = String(username || '').trim();
    if (!cleaned) return undefined;
    return getDb().prepare(`SELECT * FROM admin_users WHERE LOWER(username) = LOWER(?)`).get(cleaned);
  },
  create({ username, passwordHash, role = 'admin', mustChangePassword = 0 }) {
    const info = getDb()
      .prepare(`INSERT INTO admin_users (username, password_hash, role, must_change_password) VALUES (?, ?, ?, ?)`)
      .run(username, passwordHash, role, mustChangePassword ? 1 : 0);
    return this.findById(info.lastInsertRowid);
  },
  findById(id) {
    return getDb().prepare(`SELECT id, username, role, must_change_password, created_at, updated_at, last_login_at FROM admin_users WHERE id = ?`).get(id);
  },
  updateLogin(id) {
    getDb().prepare(`UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?`).run(id);
  },
  updatePassword(id, passwordHash) {
    getDb().prepare(`UPDATE admin_users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`).run(passwordHash, id);
  },
  createSession({ tokenHash, userId, csrfToken, ipAddress, userAgent, ttlMs }) {
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    getDb().prepare(`INSERT INTO admin_sessions (token_hash, user_id, csrf_token, ip_address, user_agent, expires_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      tokenHash, userId, csrfToken, ipAddress || '', String(userAgent || '').slice(0, 200), expiresAt
    );
  },
  getSession(tokenHash) {
    const row = getDb().prepare(`
      SELECT s.*, u.username, u.role, u.must_change_password
      FROM admin_sessions s
      JOIN admin_users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > datetime('now')
    `).get(tokenHash);
    return row || null;
  },
  deleteSession(tokenHash) {
    getDb().prepare(`DELETE FROM admin_sessions WHERE token_hash = ?`).run(tokenHash);
  },
  deleteUserSessions(userId) {
    getDb().prepare(`DELETE FROM admin_sessions WHERE user_id = ?`).run(userId);
  },
  pruneExpiredSessions() {
    getDb().prepare(`DELETE FROM admin_sessions WHERE expires_at <= datetime('now')`).run();
  },
};
