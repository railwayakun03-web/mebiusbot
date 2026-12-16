import { DisconnectReason } from '@whiskeysockets/baileys';
import { logger } from '../utils/logger.js';

export class ReconnectManager {
  constructor({ maxAttempts = 10, baseDelayMs = 2000, maxDelayMs = 45000 } = {}) {
    this.maxAttempts = maxAttempts;
    this.baseDelayMs = baseDelayMs;
    this.maxDelayMs = maxDelayMs;
    this.attempts = 0;
    this.timer = null;
    this.stopped = false;
  }

  reset() {
    this.attempts = 0;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  stop() {
    this.stopped = true;
    this.reset();
  }

  classifyDisconnect(statusCode) {
    if (statusCode === DisconnectReason.loggedOut) return { action: 'logout', reason: 'WhatsApp logged out (401)' };
    if (statusCode === DisconnectReason.forbidden) return { action: 'stop', reason: 'Koneksi ditolak WhatsApp (403)' };
    if (statusCode === DisconnectReason.badSession) return { action: 'bad_session', reason: 'Session rusak (500)' };
    if (statusCode === DisconnectReason.connectionReplaced) return { action: 'stop', reason: 'Koneksi digantikan perangkat lain (440)' };
    if (statusCode === DisconnectReason.multideviceMismatch) return { action: 'logout', reason: 'Ketidakcocokan multi-device (411)' };
    if (statusCode === DisconnectReason.restartRequired) return { action: 'reconnect_now', reason: 'Restart socket diminta WhatsApp (515)' };
    return { action: 'reconnect', reason: `Koneksi terputus (kode: ${statusCode ?? 'unknown'})` };
  }

  schedule(fn, immediate = false) {
    if (this.stopped) return false;
    if (this.timer) clearTimeout(this.timer);

    if (immediate) {
      this.timer = setTimeout(() => {
        this.timer = null;
        fn();
      }, 600);
      return true;
    }

    if (this.attempts >= this.maxAttempts) {
      logger.error('whatsapp', 'reconnect_exhausted', `Batas reconnect tercapai (${this.maxAttempts}x).`);
      return false;
    }
    this.attempts++;
    const exp = Math.min(this.maxDelayMs, this.baseDelayMs * Math.pow(1.6, this.attempts - 1));
    const jitter = Math.floor(Math.random() * 800);
    const delay = Math.round(exp + jitter);
    logger.info('whatsapp', 'reconnect_scheduled', `Mencoba reconnect #${this.attempts} dalam ${delay}ms.`);
    this.timer = setTimeout(() => {
      this.timer = null;
      fn();
    }, delay);
    return true;
  }
}

export default ReconnectManager;
