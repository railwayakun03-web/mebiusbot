import fs from 'fs';
import path from 'path';
import pino from 'pino';
import { config, ensureDirectories } from '../config.js';

ensureDirectories();

const SENSITIVE_KEY_RE = /(password|secret|token|apikey|api_key|authorization|cookie|csrf|credential|private|session|auth|key_encrypted|noisekey|signedidentitykey|prekey)/i;

export function redactSecrets(input, depth = 0) {
  if (depth > 6) return '[TRUNCATED]';
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return input
      .replace(/Bearer\s+[A-Za-z0-9._\-+/=]+/gi, 'Bearer [REDACTED]')
      .replace(/sk-[A-Za-z0-9_\-]{12,}/g, 'sk-[REDACTED]')
      .replace(/AIza[0-9A-Za-z_\-]{20,}/g, 'AIza[REDACTED]')
      .replace(/gsk_[0-9A-Za-z_\-]{16,}/g, 'gsk_[REDACTED]')
      .replace(/(api[_-]?key|token|password|secret)=([^&\s]+)/gi, '$1=[REDACTED]');
  }
  if (Array.isArray(input)) {
    return input.map((v) => redactSecrets(v, depth + 1));
  }
  if (typeof input === 'object') {
    if (input instanceof Error) {
      return { name: input.name, message: redactSecrets(input.message, depth + 1) };
    }
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSecrets(v, depth + 1);
      }
    }
    return out;
  }
  return input;
}

const logFile = path.join(config.logDir, 'mebius.log');
const errorFile = path.join(config.logDir, 'mebius-error.log');

function appendLine(filePath, obj) {
  try {
    fs.appendFileSync(filePath, JSON.stringify(obj) + '\n', { mode: 0o600 });
  } catch {
    // Non-fatal
  }
}

export const pinoLogger = pino({
  level: config.logLevel || 'info',
  base: { app: config.botName },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: ['*.password', '*.password_hash', '*.apiKey', '*.api_key', '*.token', '*.secret', '*.cookie', '*.authorization'],
    censor: '[REDACTED]',
  },
});

export const baileysLogger = pino({
  level: process.env.BAILEYS_LOG_LEVEL || 'silent',
  base: { module: 'baileys' },
});

let dbLogHook = null;
let socketLogHook = null;

export function attachLogHooks({ onDbLog, onSocketLog } = {}) {
  if (onDbLog) dbLogHook = onDbLog;
  if (onSocketLog) socketLogHook = onSocketLog;
}

function writeLog(level, category, event, message, meta = null, actor = 'system', ipAddress = null) {
  const safeMsg = redactSecrets(String(message || ''));
  const safeMeta = meta ? redactSecrets(meta) : null;
  const entry = {
    ts: new Date().toISOString(),
    level,
    category,
    event,
    message: safeMsg,
    actor,
    meta: safeMeta,
  };
  appendLine(logFile, entry);
  if (level === 'error' || level === 'fatal') {
    appendLine(errorFile, entry);
  }
  if (pinoLogger[level]) {
    pinoLogger[level]({ category, event, actor, meta: safeMeta }, safeMsg);
  }
  if (dbLogHook) {
    try {
      dbLogHook({ level, category, event, message: safeMsg, actor, ip_address: ipAddress, meta_json: safeMeta ? JSON.stringify(safeMeta) : null });
    } catch {
      // Avoid recursion
    }
  }
  if (socketLogHook) {
    try {
      socketLogHook(entry);
    } catch {
      // Ignore socket failures
    }
  }
  return entry;
}

export const logger = {
  debug: (category, event, message, meta, actor, ip) => writeLog('debug', category, event, message, meta, actor, ip),
  info: (category, event, message, meta, actor, ip) => writeLog('info', category, event, message, meta, actor, ip),
  warn: (category, event, message, meta, actor, ip) => writeLog('warn', category, event, message, meta, actor, ip),
  error: (category, event, message, meta, actor, ip) => writeLog('error', category, event, message, meta, actor, ip),
  audit: (event, message, actor = 'admin', ip = null, meta = null) => writeLog('info', 'audit', event, message, meta, actor, ip),
};

export default logger;
