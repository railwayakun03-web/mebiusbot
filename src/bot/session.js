import fs from 'fs';
import path from 'path';
import { useMultiFileAuthState } from '@whiskeysockets/baileys';
import { config, ensureDirectories } from '../config.js';
import { logger } from '../utils/logger.js';

ensureDirectories();

export function secureSessionPermissions() {
  try {
    if (!fs.existsSync(config.sessionPath)) {
      fs.mkdirSync(config.sessionPath, { recursive: true, mode: 0o700 });
    }
    fs.chmodSync(config.sessionPath, 0o700);
    for (const file of fs.readdirSync(config.sessionPath)) {
      const full = path.join(config.sessionPath, file);
      if (fs.statSync(full).isFile()) {
        fs.chmodSync(full, 0o600);
      }
    }
  } catch {
    // Non-fatal on restricted FS
  }
}

export function hasSavedSession() {
  const credsPath = path.join(config.sessionPath, 'creds.json');
  try {
    if (!fs.existsSync(credsPath)) return false;
    const raw = JSON.parse(fs.readFileSync(credsPath, 'utf8'));
    return Boolean(raw && raw.me && raw.me.id);
  } catch {
    return false;
  }
}

export function hasCredsFile() {
  return fs.existsSync(path.join(config.sessionPath, 'creds.json'));
}

export function clearSessionFiles() {
  try {
    if (fs.existsSync(config.sessionPath)) {
      for (const entry of fs.readdirSync(config.sessionPath)) {
        fs.rmSync(path.join(config.sessionPath, entry), { recursive: true, force: true });
      }
    }
    fs.mkdirSync(config.sessionPath, { recursive: true, mode: 0o700 });
    logger.warn('whatsapp', 'session_cleared', 'Kredensial session WhatsApp dihapus.');
  } catch (err) {
    logger.error('whatsapp', 'session_clear_error', `Gagal menghapus session: ${err.message}`);
  }
}

export async function loadAuthState() {
  secureSessionPermissions();
  const { state, saveCreds } = await useMultiFileAuthState(config.sessionPath);
  const safeSaveCreds = async () => {
    await saveCreds();
    secureSessionPermissions();
  };
  return { state, saveCreds: safeSaveCreds };
}
