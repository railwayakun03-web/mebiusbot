import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

function resolvePath(val, fallback) {
  if (!val) return path.join(ROOT_DIR, fallback);
  return path.isAbsolute(val) ? val : path.resolve(ROOT_DIR, val);
}

function toInt(val, fallback) {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const config = {
  port: toInt(process.env.PORT, 3000),
  host: process.env.HOST || '127.0.0.1',
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  domain: process.env.DOMAIN || 'mebiusbot.dpdns.org',
  appUrl: process.env.APP_URL || 'https://mebiusbot.dpdns.org',
  trustProxy: process.env.TRUST_PROXY === 'false' ? false : Number(process.env.TRUST_PROXY || 1) || 1,
  allowPreviewIframe: process.env.ALLOW_PREVIEW_IFRAME === 'true',

  botName: process.env.BOT_NAME || 'MEBIUS',
  botVersion: '1.0.0',
  defaultPrefix: process.env.BOT_PREFIX || '.',
  pairingLabel: (process.env.PAIRING_LABEL || 'MEBIUSBT').toUpperCase(),
  ownerNumber: (process.env.OWNER_NUMBER || '').replace(/[^\d]/g, ''),
  ownerName: process.env.OWNER_NAME || 'BimzOfficial',
  developer: 'BimzOfficial',
  timezone: process.env.TIMEZONE || 'Asia/Jakarta',

  browserOs: process.env.BAILEYS_BROWSER_OS || 'Ubuntu 22.04',
  browserName: process.env.BAILEYS_BROWSER_NAME || 'Chrome',
  browserLabel: process.env.BAILEYS_BROWSER_LABEL || 'MEBIUS',

  adminUsername: (process.env.ADMIN_USERNAME || '').trim(),
  adminPasswordHash: (process.env.ADMIN_PASSWORD_HASH || '').trim(),
  adminInitialPassword: (process.env.ADMIN_INITIAL_PASSWORD || '').trim(),

  encryptionKeyHex: (process.env.ENCRYPTION_KEY || '').trim(),
  backupEncryptionKeyHex: (process.env.BACKUP_ENCRYPTION_KEY || '').trim(),
  sessionCookieSecret: (process.env.SESSION_COOKIE_SECRET || '').trim(),

  sessionPath: resolvePath(process.env.SESSION_PATH, 'sessions'),
  databasePath: resolvePath(process.env.DATABASE_PATH, 'data/mebius.db'),
  tempPath: resolvePath(process.env.TEMP_PATH, 'temp'),
  backupPath: resolvePath(process.env.BACKUP_PATH, 'backups'),
  logDir: resolvePath(process.env.LOG_DIR, 'logs'),
  logLevel: process.env.LOG_LEVEL || 'info',

  maxUploadSizeMb: toInt(process.env.MAX_UPLOAD_SIZE_MB, 25),
  maxDownloadSizeMb: toInt(process.env.MAX_DOWNLOAD_SIZE_MB, 40),
  mediaTimeoutMs: toInt(process.env.MEDIA_TIMEOUT_MS, 45000),
  downloadTimeoutMs: toInt(process.env.DOWNLOAD_TIMEOUT_MS, 25000),
  maxConcurrentMediaJobs: toInt(process.env.MAX_CONCURRENT_MEDIA_JOBS, 2),
  commandCooldownMs: toInt(process.env.COMMAND_COOLDOWN_MS, 1200),

  ddnsProvider: process.env.DDNS_PROVIDER || '',
  ddnsToken: process.env.DDNS_TOKEN || '',
  ddnsDomain: process.env.DDNS_DOMAIN || 'mebiusbot.dpdns.org',

  providers: {
    aiProvider: process.env.AI_PROVIDER || 'openai',
    aiModel: process.env.AI_MODEL || 'gpt-4o-mini',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    groqApiKey: process.env.GROQ_API_KEY || '',
    openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL || '',
    customAiBaseUrl: process.env.CUSTOM_AI_BASE_URL || '',
    customAiApiKey: process.env.CUSTOM_AI_API_KEY || '',
    removebgApiKey: process.env.REMOVEBG_API_KEY || '',
    removebgEndpoint: process.env.REMOVEBG_ENDPOINT || '',
    cobaltApiUrl: process.env.COBALT_API_URL || '',
    cobaltApiKey: process.env.COBALT_API_KEY || '',
    downloaderApiUrl: process.env.DOWNLOADER_API_URL || '',
    downloaderApiKey: process.env.DOWNLOADER_API_KEY || '',
    bimzv2ApiUrl: process.env.BIMZV2_API_URL || 'https://apirestapibimzv2.vercel.app',
    bimzv2ApiKey: process.env.BIMZV2_API_KEY || '',
    yanzapiApiUrl: process.env.YANZAPI_API_URL || 'https://www.yanzapi.my.id',
    yanzapiApiKey: process.env.YANZAPI_API_KEY || '',
    tikwmApiUrl: process.env.TIKWM_API_URL || 'https://www.tikwm.com/api/',
    fxtwitterApiUrl: process.env.FXTWITTER_API_URL || 'https://api.fxtwitter.com',
    ytdlpPath: process.env.YTDLP_PATH || '',
    bitlyApiKey: process.env.BITLY_API_KEY || '',
    shortlinkProvider: process.env.SHORTLINK_PROVIDER || 'tinyurl',
    openweatherApiKey: process.env.OPENWEATHER_API_KEY || '',
    exchangerateApiKey: process.env.EXCHANGERATE_API_KEY || '',
  },
};

export function ensureDirectories() {
  const dirs = [
    { dir: config.sessionPath, mode: 0o700 },
    { dir: path.dirname(config.databasePath), mode: 0o700 },
    { dir: config.tempPath, mode: 0o750 },
    { dir: config.backupPath, mode: 0o700 },
    { dir: config.logDir, mode: 0o750 },
  ];
  for (const { dir, mode } of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode });
    }
    try {
      fs.chmodSync(dir, mode);
    } catch {
      // Ignore on filesystems that disallow chmod
    }
  }
}

export default config;
