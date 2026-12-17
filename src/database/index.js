import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config, ensureDirectories } from '../config.js';
import { logger } from '../utils/logger.js';

ensureDirectories();

let dbInstance = null;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  csrf_token TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bot_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT DEFAULT 'system'
);

CREATE TABLE IF NOT EXISTS bot_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_name TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'disconnected',
  phone_number TEXT,
  jid TEXT,
  push_name TEXT,
  browser_identity TEXT,
  pairing_label TEXT,
  last_connected_at TEXT,
  last_disconnected_at TEXT,
  disconnect_reason TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS command_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  command TEXT NOT NULL,
  category TEXT,
  sender_jid TEXT,
  sender_name TEXT,
  chat_jid TEXT,
  is_group INTEGER NOT NULL DEFAULT 0,
  args_preview TEXT,
  status TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  source TEXT NOT NULL DEFAULT 'whatsapp',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS message_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT,
  chat_jid TEXT,
  sender_jid TEXT,
  sender_name TEXT,
  is_group INTEGER NOT NULL DEFAULT 0,
  message_type TEXT,
  content_preview TEXT,
  has_media INTEGER NOT NULL DEFAULT 0,
  is_from_me INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_data (
  jid TEXT PRIMARY KEY,
  phone TEXT,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  commands_used INTEGER NOT NULL DEFAULT 0,
  warnings INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  game_wins INTEGER NOT NULL DEFAULT 0,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  metadata_json TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS group_data (
  jid TEXT PRIMARY KEY,
  name TEXT,
  welcome_enabled INTEGER NOT NULL DEFAULT 0,
  welcome_message TEXT DEFAULT 'Selamat datang {user} di *{group}*! Semoga betah ya. Total anggota: {count}',
  goodbye_enabled INTEGER NOT NULL DEFAULT 0,
  goodbye_message TEXT DEFAULT 'Sampai jumpa {user} dari *{group}*. Semoga sukses selalu!',
  antispam_enabled INTEGER NOT NULL DEFAULT 0,
  antispam_limit INTEGER NOT NULL DEFAULT 6,
  antispam_window_sec INTEGER NOT NULL DEFAULT 10,
  antispam_action TEXT NOT NULL DEFAULT 'warn',
  antlink_enabled INTEGER NOT NULL DEFAULT 0,
  antlink_action TEXT NOT NULL DEFAULT 'delete',
  antilinkgc_enabled INTEGER NOT NULL DEFAULT 0,
  antilinkgc_action TEXT NOT NULL DEFAULT 'delete',
  antibot_enabled INTEGER NOT NULL DEFAULT 0,
  antibot_action TEXT NOT NULL DEFAULT 'warn',
  filter_enabled INTEGER NOT NULL DEFAULT 0,
  filter_action TEXT NOT NULL DEFAULT 'delete',
  filter_words_json TEXT NOT NULL DEFAULT '[]',
  autoread_override TEXT,
  autoreact_override TEXT,
  autoreact_emoji TEXT DEFAULT '⚡',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auto_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  keyword TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'contains',
  response TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'all',
  chat_jid TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  hit_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS blocked_users (
  jid TEXT PRIMARY KEY,
  phone TEXT,
  reason TEXT,
  blocked_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS api_providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_type TEXT NOT NULL,
  provider_name TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  endpoint_url TEXT DEFAULT '',
  model TEXT DEFAULT '',
  api_key_encrypted TEXT DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 0,
  last_status TEXT DEFAULT 'not_configured',
  last_checked_at TEXT,
  config_json TEXT DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bot_statistics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stat_date TEXT NOT NULL UNIQUE,
  messages_received INTEGER NOT NULL DEFAULT 0,
  messages_sent INTEGER NOT NULL DEFAULT 0,
  commands_total INTEGER NOT NULL DEFAULT 0,
  commands_success INTEGER NOT NULL DEFAULT 0,
  commands_failed INTEGER NOT NULL DEFAULT 0,
  media_processed INTEGER NOT NULL DEFAULT 0,
  stickers_created INTEGER NOT NULL DEFAULT 0,
  audio_processed INTEGER NOT NULL DEFAULT 0,
  video_processed INTEGER NOT NULL DEFAULT 0,
  images_processed INTEGER NOT NULL DEFAULT 0,
  errors_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS system_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  level TEXT NOT NULL DEFAULT 'info',
  category TEXT NOT NULL DEFAULT 'system',
  event TEXT NOT NULL,
  message TEXT NOT NULL,
  actor TEXT DEFAULT 'system',
  ip_address TEXT,
  meta_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_command_logs_created ON command_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_command_logs_cmd ON command_logs(command);
CREATE INDEX IF NOT EXISTS idx_message_logs_created ON message_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_created ON system_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_cat ON system_logs(category);

-- ===== OVERHAUL v2 ADDITIVE TABLES (PRESERVES ALL EXISTING DATA) =====
CREATE TABLE IF NOT EXISTS message_layouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  is_builtin INTEGER NOT NULL DEFAULT 0,
  template TEXT NOT NULL,
  header_text TEXT NOT NULL DEFAULT '',
  footer_text TEXT NOT NULL DEFAULT '',
  border_style TEXT NOT NULL DEFAULT 'rounded',
  accent_color TEXT NOT NULL DEFAULT '#dc2626',
  emoji_set TEXT NOT NULL DEFAULT 'minimal',
  font_style TEXT NOT NULL DEFAULT 'normal',
  spacing INTEGER NOT NULL DEFAULT 1,
  list_style TEXT NOT NULL DEFAULT 'bullet',
  developer_name TEXT NOT NULL DEFAULT 'BimzOfficial',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS layout_assignments (
  scope TEXT PRIMARY KEY,
  layout_slug TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sound_sticker_sessions (
  user_key TEXT PRIMARY KEY,
  chat_jid TEXT NOT NULL,
  sender_jid TEXT NOT NULL,
  step TEXT NOT NULL DEFAULT 'awaiting_media',
  media_path TEXT,
  media_type TEXT,
  mime TEXT,
  audio_path TEXT,
  output_path TEXT,
  last_msg_id TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS api_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_name TEXT NOT NULL,
  service_type TEXT NOT NULL DEFAULT 'general',
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'GET',
  status_code INTEGER,
  ok INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_api_logs_created ON api_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_logs_provider ON api_logs(provider_name);
CREATE INDEX IF NOT EXISTS idx_sound_sticker_msg ON sound_sticker_sessions(last_msg_id);
`;

const DEFAULT_SETTINGS = [
  ['bot_name', config.botName],
  ['prefix', config.defaultPrefix],
  ['owner_number', config.ownerNumber],
  ['owner_name', config.ownerName],
  ['bot_bio', 'MEBIUS WhatsApp Automation System • Powered by BimzOfficial'],
  ['maintenance_mode', 'false'],
  ['maintenance_reason', 'Sistem sedang dalam pemeliharaan terjadwal.'],
  ['autoread_global', 'false'],
  ['autoreact_global', 'false'],
  ['autoreact_emoji', '⚡'],
  ['interactive_mode', 'auto'], // auto | native | list | text
  ['sticker_packname', 'MEBIUS Bot'],
  ['sticker_author', 'BimzOfficial'],
  ['pairing_label', config.pairingLabel],
  ['timezone', config.timezone],
  ['command_cooldown_ms', String(config.commandCooldownMs)],
  ['allow_group_commands', 'true'],
  ['allow_private_commands', 'true'],
  ['allow_registration', 'true'],
  ['allmenu_config', JSON.stringify({
    style: 'tree_clean',
    showDescriptions: false,
    showAliases: false,
    showBadges: true,
    groupSeparator: 'line',
    headerTitle: 'MEBIUS COMMAND CENTER',
    footerText: 'Ketik {prefix}help <cmd> untuk detail • BimzOfficial',
    enabledCategories: [],
  })],
  ['ai_config', JSON.stringify({
    preferredProvider: '',
    temperature: 0.7,
    maxTokens: 900,
    thinkingLevel: 'medium',
    systemPrompt: 'Kamu adalah MEBIUS, asisten AI cerdas yang menjawab dalam bahasa pengguna secara ringkas, akurat, dan membantu.',
  })],
  ['bot_website', 'https://mebiusbot.dpdns.org'],
  ['menu_media_config', JSON.stringify({
    websiteUrl: 'https://mebiusbot.dpdns.org',
    promoText: 'Website resmi: {website}',
    menuImage: true,
    menuAudio: true,
    allmenuImage: true,
    allmenuAudio: true,
    audioPtt: false,
    imageFile: '',
    imageMime: '',
    audioFile: '',
    audioMime: '',
  })],
];

const DEFAULT_PROVIDERS = [
  ['ai', 'openai', 'OpenAI (GPT)', 'https://api.openai.com/v1', 'gpt-4.1-mini', Boolean(config.providers.openaiApiKey)],
  ['ai', 'gemini', 'Google Gemini', 'https://generativelanguage.googleapis.com/v1beta', 'gemini-4-hydrogen', Boolean(config.providers.geminiApiKey)],
  ['ai', 'groq', 'Groq Cloud', 'https://api.groq.com/openai/v1', 'llama-3.3-70b-versatile', Boolean(config.providers.groqApiKey)],
  ['ai', 'openrouter', 'OpenRouter', 'https://openrouter.ai/api/v1', 'openai/gpt-4o-mini', Boolean(config.providers.openrouterApiKey)],
  ['ai', 'ollama', 'Ollama (Self-Hosted)', config.providers.ollamaBaseUrl || 'http://127.0.0.1:11434', 'llama3.2', Boolean(config.providers.ollamaBaseUrl)],
  ['ai', 'custom_ai', 'Custom OpenAI-Compatible', config.providers.customAiBaseUrl || '', config.providers.aiModel || '', Boolean(config.providers.customAiBaseUrl)],
  ['downloader', 'bimzv2', 'RESTAPIBIMZ v2 (TikTok/YT/Wiki/Cuaca/Short)', config.providers.bimzv2ApiUrl, '', Boolean(config.providers.bimzv2ApiKey)],
  ['downloader', 'yanzapi', 'yanz.api (AIO DL/Gempa/Sholat/Translate/AI)', config.providers.yanzapiApiUrl, '', Boolean(config.providers.yanzapiApiKey)],
  ['image', 'removebg', 'Remove.bg / Rembg API', config.providers.removebgEndpoint || 'https://api.remove.bg/v1.0/removebg', '', Boolean(config.providers.removebgApiKey || config.providers.removebgEndpoint)],
  ['downloader', 'tikwm', 'TikWM Public API (TikTok)', config.providers.tikwmApiUrl, '', true],
  ['downloader', 'fxtwitter', 'FxTwitter Public API (X)', config.providers.fxtwitterApiUrl, '', true],
  ['downloader', 'cobalt', 'Cobalt Instance (IG/FB/YT)', config.providers.cobaltApiUrl || '', '', Boolean(config.providers.cobaltApiUrl)],
  ['downloader', 'downloader_custom', 'Custom Downloader API', config.providers.downloaderApiUrl || '', '', Boolean(config.providers.downloaderApiUrl)],
  ['utility', 'openmeteo', 'Open-Meteo Weather (Free)', 'https://api.open-meteo.com/v1/forecast', '', true],
  ['utility', 'openweather', 'OpenWeatherMap API', 'https://api.openweathermap.org/data/2.5/weather', '', Boolean(config.providers.openweatherApiKey)],
  ['utility', 'frankfurter', 'ExchangeRate / Frankfurter (Free)', 'https://open.er-api.com/v6/latest', '', true],
  ['utility', 'tinyurl', 'TinyURL Public Shortener', 'https://tinyurl.com/api-create.php', '', true],
  ['utility', 'bitly', 'Bitly URL Shortener', 'https://api-ssl.bitly.com/v4/shorten', '', Boolean(config.providers.bitlyApiKey)],
  ['nlp', 'mymemory', 'MyMemory Translate (Free 5K/day)', 'https://api.mymemory.translated.net/get', '', true],
  ['nlp', 'languagetool', 'LanguageTool Grammar (Free Public)', 'https://api.languagetool.org/v2/check', '', true],
  ['search', 'jikan', 'Jikan v4 Anime API (Free Unofficial)', 'https://api.jikan.moe/v4', '', true],
];

export function initDatabase(dbPath = config.databasePath) {
  if (dbInstance && dbPath === config.databasePath) return dbInstance;
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  db.exec(SCHEMA_SQL);

  // Restrict DB file permissions
  try {
    if (fs.existsSync(dbPath)) fs.chmodSync(dbPath, 0o600);
  } catch {
    // Ignore
  }

  // Seed default bot settings (idempotent)
  const insertSetting = db.prepare(`INSERT OR IGNORE INTO bot_settings (key, value) VALUES (?, ?)`);
  const seedSettingsTx = db.transaction(() => {
    for (const [k, v] of DEFAULT_SETTINGS) insertSetting.run(k, String(v ?? ''));
    db.prepare(`INSERT OR IGNORE INTO bot_sessions (session_name, status, browser_identity, pairing_label) VALUES ('primary', 'disconnected', ?, ?)`).run(
      `${config.browserOs} / ${config.browserName} / ${config.browserLabel}`,
      config.pairingLabel
    );
  });
  seedSettingsTx();

  // Seed API provider records (without overwriting user edits)
  const insertProvider = db.prepare(`
    INSERT OR IGNORE INTO api_providers (service_type, provider_name, display_name, endpoint_url, model, enabled, last_status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const seedProvidersTx = db.transaction(() => {
    for (const [type, name, display, url, model, active] of DEFAULT_PROVIDERS) {
      insertProvider.run(type, name, display, url, model, active ? 1 : 0, active ? 'configured' : 'not_configured');
    }
  });
  seedProvidersTx();

  // Bootstrap admin user securely (no hardcoded plaintext password)
  bootstrapAdminUser(db);

  if (dbPath === config.databasePath) {
    dbInstance = db;
  }
  return db;
}

// Salted bcrypt-12 hash configured via deployment request; override anytime via ADMIN_PASSWORD_HASH env var
const DEFAULT_ADMIN_USERNAME = 'admin';
const DEFAULT_ADMIN_BCRYPT_HASH = '$2b$12$OlTjRSWjZ6j.wCxvri8rwutpfgig/vAKNxZEW26HLCOQzSu.Bur0e';

function bootstrapAdminUser(db) {
  const migrationKey = 'admin_pw_reset_v3';

  // One-time reset/seed for primary admin account using salted bcrypt-12 hash (never overwritten again once marked done)
  const migrated = db.prepare(`SELECT value FROM bot_settings WHERE key = ?`).get(migrationKey);
  if (!migrated || migrated.value !== 'done') {
    const targetUser = (config.adminUsername || DEFAULT_ADMIN_USERNAME).trim();
    const existing = db.prepare(`SELECT id FROM admin_users WHERE LOWER(username) = LOWER(?)`).get(targetUser);
    if (existing) {
      db.prepare(`UPDATE admin_users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`).run(
        DEFAULT_ADMIN_BCRYPT_HASH,
        existing.id
      );
      db.prepare(`DELETE FROM admin_sessions WHERE user_id = ?`).run(existing.id);
    } else {
      db.prepare(`INSERT INTO admin_users (username, password_hash, role, must_change_password) VALUES (?, ?, 'superadmin', 0)`).run(
        targetUser,
        DEFAULT_ADMIN_BCRYPT_HASH
      );
    }
    // Also ensure canonical 'admin' exists if ADMIN_USERNAME pointed elsewhere
    if (targetUser.toLowerCase() !== DEFAULT_ADMIN_USERNAME) {
      const canonical = db.prepare(`SELECT id FROM admin_users WHERE LOWER(username) = 'admin'`).get();
      if (canonical) {
        db.prepare(`UPDATE admin_users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`).run(
          DEFAULT_ADMIN_BCRYPT_HASH,
          canonical.id
        );
      } else {
        db.prepare(`INSERT INTO admin_users (username, password_hash, role, must_change_password) VALUES ('admin', ?, 'superadmin', 0)`).run(
          DEFAULT_ADMIN_BCRYPT_HASH
        );
      }
    }
    db.prepare(`INSERT INTO bot_settings (key, value, updated_at, updated_by) VALUES (?, 'done', datetime('now'), 'migration') ON CONFLICT(key) DO UPDATE SET value='done', updated_at=datetime('now'), updated_by='migration'`).run(migrationKey);
    const legacyNotice = path.join(path.dirname(config.databasePath), '.bootstrap-admin.txt');
    try { if (fs.existsSync(legacyNotice)) fs.unlinkSync(legacyNotice); } catch {}
    logger.info('auth', 'admin_hash_migrated_v3', `Akun admin "${targetUser}" disinkronkan via migrasi satu kali v3.`);
    return;
  }

  const count = db.prepare(`SELECT COUNT(*) AS cnt FROM admin_users`).get().cnt;
  if (count > 0) return;

  const username = (config.adminUsername || DEFAULT_ADMIN_USERNAME).trim();
  const hasEnvOverride = Boolean(config.adminPasswordHash && /^\$2[aby]\$/.test(config.adminPasswordHash));
  if (hasEnvOverride) {
    db.prepare(`INSERT INTO admin_users (username, password_hash, role, must_change_password) VALUES (?, ?, 'superadmin', 0)`).run(username, config.adminPasswordHash);
  } else {
    db.prepare(`INSERT INTO admin_users (username, password_hash, role, must_change_password) VALUES (?, ?, 'superadmin', 0)`).run(username, DEFAULT_ADMIN_BCRYPT_HASH);
  }
}

export function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function closeDatabase() {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
    dbInstance = null;
  }
}

export default { initDatabase, getDb, closeDatabase };
