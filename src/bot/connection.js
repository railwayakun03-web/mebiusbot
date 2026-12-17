import makeWASocket, { Browsers, fetchLatestBaileysVersion, jidNormalizedUser } from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import { Boom } from '@hapi/boom';
import { config } from '../config.js';
import { loadAuthState, clearSessionFiles, hasSavedSession } from './session.js';
import { ReconnectManager } from './reconnect.js';
import { handleIncomingMessages } from './message-handler.js';
import { handleGroupParticipantsUpdate } from './group-handler.js';
import { sessionRepo, settingsRepo } from '../database/repositories.js';
import { normalizePhone, isValidWhatsAppPhone, jidToPhone } from '../utils/helpers.js';
import { maskPhone } from '../utils/crypto.js';
import { baileysLogger, logger } from '../utils/logger.js';
import { events } from '../services/events.js';

export class WhatsAppBotManager {
  constructor() {
    this.sock = null;
    this.status = 'disconnected'; // disconnected | connecting | qr | pairing | open | logged_out | error
    this.connectedAt = null;
    this.lastDisconnectReason = null;
    this.qrDataUrl = null;
    this.activePairing = null; // { phoneMasked, code, requestedLabel, usedCustomCode, issuedAt, expiresAt, note }
    this.reconnect = new ReconnectManager();
    this.connectingPromise = null;
    this.restartCallback = null;
  }

  getBrowserConfig() {
    // Official Baileys Ubuntu 22.04 Chrome browser identity
    if (typeof Browsers?.ubuntu === 'function') {
      const tuple = Browsers.ubuntu(config.browserName || 'Chrome');
      return tuple; // ['Ubuntu', 'Chrome', '22.04.4']
    }
    return [config.browserOs, config.browserName, '22.04.4'];
  }

  getPublicStatus() {
    const row = sessionRepo.getPrimary();
    const userJid = this.sock?.user?.id ? jidNormalizedUser(this.sock.user.id) : row?.jid || null;
    const rawPhone = userJid ? jidToPhone(userJid) : row?.phone_number || '';
    return {
      status: this.status,
      isConnected: this.status === 'open',
      hasSavedSession: hasSavedSession(),
      phoneMasked: rawPhone ? maskPhone(rawPhone) : null,
      pushName: this.sock?.user?.name || row?.push_name || null,
      browserIdentity: this.getBrowserConfig().join(' / ') + ` (${config.browserLabel})`,
      pairingLabel: settingsRepo.get('pairing_label', config.pairingLabel),
      connectedAt: this.connectedAt ? new Date(this.connectedAt).toISOString() : null,
      connectionUptimeMs: this.connectedAt && this.status === 'open' ? Date.now() - this.connectedAt : 0,
      processUptimeMs: Math.round(process.uptime() * 1000),
      lastDisconnectReason: this.lastDisconnectReason || row?.disconnect_reason || null,
      reconnectAttempts: this.reconnect.attempts,
      qrAvailable: Boolean(this.qrDataUrl),
      qrDataUrl: this.qrDataUrl,
      activePairing: this.activePairing,
    };
  }

  _emitStatus() {
    events.emit('bot:status', this.getPublicStatus());
  }

  async connect({ force = false, autoStart = false } = {}) {
    if (this.connectingPromise && !force) return this.connectingPromise;
    if (this.status === 'open' && this.sock && !force) return this.sock;
    if (autoStart && !hasSavedSession()) {
      this.status = 'disconnected';
      sessionRepo.updateStatus('disconnected', { disconnect_reason: 'Belum ada session WhatsApp tersimpan.' });
      this._emitStatus();
      return null;
    }

    this.reconnect.stopped = false;
    this.status = 'connecting';
    this.qrDataUrl = null;
    sessionRepo.updateStatus('connecting');
    this._emitStatus();

    this.connectingPromise = (async () => {
      try {
        if (this.sock) {
          try { this.sock.end(new Error('Reconnecting socket')); } catch {}
          this.sock = null;
        }

        const { state, saveCreds } = await loadAuthState();
        let version = undefined;
        try {
          const fetched = await fetchLatestBaileysVersion();
          if (fetched?.version) version = fetched.version;
        } catch (err) {
          logger.warn('whatsapp', 'version_fetch_warn', `Menggunakan default Baileys version: ${err.message}`);
        }

        const sock = makeWASocket({
          version,
          auth: state,
          browser: this.getBrowserConfig(),
          logger: baileysLogger,
          printQRInTerminal: false,
          markOnlineOnConnect: true,
          syncFullHistory: false,
          generateHighQualityLinkPreview: false,
        });

        this.sock = sock;
        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
          const { connection, lastDisconnect, qr } = update;

          if (qr) {
            try {
              this.qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 1 });
              this.status = 'qr';
              sessionRepo.updateStatus('qr');
              logger.info('whatsapp', 'qr_generated', 'QR code pairing WhatsApp baru tersedia.');
              this._emitStatus();
            } catch (err) {
              logger.error('whatsapp', 'qr_error', err.message);
            }
          }

          if (connection === 'open') {
            this.status = 'open';
            this.connectedAt = Date.now();
            this.qrDataUrl = null;
            this.activePairing = null;
            this.lastDisconnectReason = null;
            this.reconnect.reset();

            const jid = sock.user?.id ? jidNormalizedUser(sock.user.id) : '';
            const phone = jidToPhone(jid);
            sessionRepo.updateStatus('open', {
              jid,
              phone_number: maskPhone(phone),
              push_name: sock.user?.name || config.botName,
              disconnect_reason: null,
            });
            logger.info('whatsapp', 'connected', `WhatsApp terhubung sebagai ${maskPhone(phone)}.`);
            this._emitStatus();
          }

          if (connection === 'close') {
            const err = lastDisconnect?.error;
            const statusCode = err instanceof Boom ? err.output?.statusCode : err?.output?.statusCode;
            const decision = this.reconnect.classifyDisconnect(statusCode);
            this.lastDisconnectReason = decision.reason;
            this.connectedAt = null;
            logger.warn('whatsapp', 'connection_closed', decision.reason, { statusCode, action: decision.action });

            if (decision.action === 'logout') {
              this.status = 'logged_out';
              this.qrDataUrl = null;
              this.activePairing = null;
              clearSessionFiles();
              sessionRepo.updateStatus('logged_out', { disconnect_reason: decision.reason, jid: null, phone_number: null });
              this._emitStatus();
              return;
            }
            if (decision.action === 'bad_session') {
              this.status = 'error';
              clearSessionFiles();
              sessionRepo.updateStatus('error', { disconnect_reason: decision.reason });
              this._emitStatus();
              return;
            }
            if (decision.action === 'stop') {
              this.status = 'disconnected';
              sessionRepo.updateStatus('disconnected', { disconnect_reason: decision.reason });
              this._emitStatus();
              return;
            }

            this.status = 'disconnected';
            sessionRepo.updateStatus('disconnected', { disconnect_reason: decision.reason });
            this._emitStatus();
            if (!this.reconnect.stopped && (hasSavedSession() || decision.action === 'reconnect_now')) {
              this.reconnect.schedule(() => {
                this.connect({ force: true }).catch((e) => logger.error('whatsapp', 'reconnect_err', e.message));
              }, decision.action === 'reconnect_now');
            }
          }
        });

        sock.ev.on('messages.upsert', (upsert) => {
          handleIncomingMessages(sock, upsert, () => ({
            status: this.status === 'open' ? 'ONLINE' : 'OFFLINE',
            uptimeMs: this.connectedAt ? Date.now() - this.connectedAt : process.uptime() * 1000,
          })).catch((err) => logger.error('whatsapp', 'message_handler_err', err.message));
        });

        sock.ev.on('group-participants.update', (update) => {
          handleGroupParticipantsUpdate(sock, update);
        });

        return sock;
      } catch (err) {
        this.status = 'error';
        this.lastDisconnectReason = err.message;
        sessionRepo.updateStatus('error', { disconnect_reason: err.message });
        logger.error('whatsapp', 'connect_failed', err.message);
        this._emitStatus();
        throw err;
      } finally {
        this.connectingPromise = null;
      }
    })();

    return this.connectingPromise;
  }

  async waitForSocketReady(timeoutMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (this.sock && this.sock.ws?.isOpen) return true;
      if (this.status === 'error' || this.status === 'logged_out') return false;
      await new Promise((r) => setTimeout(r, 300));
    }
    return Boolean(this.sock);
  }

  async requestPairing(rawPhone) {
    const phone = normalizePhone(rawPhone);
    if (!isValidWhatsAppPhone(phone)) {
      const err = new Error('Nomor WhatsApp tidak valid. Masukkan kode negara + digit saja, contoh: 6281234567890 (8–15 digit).');
      err.code = 'VALIDATION';
      throw err;
    }

    if (this.status === 'open' && this.sock?.user) {
      throw new Error('WhatsApp sudah terhubung. Lakukan Logout terlebih dahulu untuk pairing nomor baru.');
    }

    // Ensure fresh unregistered socket
    logger.info('pairing', 'stage_initializing', 'Initializing — Menyiapkan koneksi WhatsApp aman...');
    this.reconnect.stopped = true;
    clearSessionFiles();
    const sock = await this.connect({ force: true });
    if (!sock) throw new Error('Gagal membuat koneksi WhatsApp.');

    const ready = await this.waitForSocketReady(15000);
    if (!ready) {
      throw new Error('Koneksi WhatsApp tidak siap atau diblokir oleh jaringan server. Periksa internet server.');
    }

    await new Promise((r) => setTimeout(r, 1500));

    const label = (settingsRepo.get('pairing_label', config.pairingLabel) || 'MEBIUSBT').toUpperCase().replace(/[^A-Z0-9]/g, '');
    logger.info('pairing', 'stage_requesting', `Requesting pairing — Mengirim permintaan kode untuk nomor terdaftar (${label}).`);
    let code = null;
    let usedCustomCode = false;
    let note = '';

    // Attempt official custom 8-char pairing code ("MEBIUSBT") supported by Baileys 7.2.3
    if (label.length === 8) {
      try {
        code = await sock.requestPairingCode(phone, label);
        usedCustomCode = code === label;
        note = usedCustomCode
          ? `Server WhatsApp menerima permintaan kode pairing "${label}". Masukkan kode ini di Perangkat Tertaut.`
          : `Server WhatsApp mengembalikan kode resmi "${code}".`;
      } catch (customErr) {
        logger.warn('whatsapp', 'custom_pairing_rejected', `Custom pairing ${label} ditolak: ${customErr.message}. Mencoba kode standar WhatsApp.`);
      }
    }

    if (!code) {
      code = await sock.requestPairingCode(phone);
      usedCustomCode = false;
      note = `Request label: ${label}. Kode pairing standar diterima dari server WhatsApp (masukkan di Linked Devices).`;
    }

    const formattedCode = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
    this.status = 'pairing';
    this.activePairing = {
      phoneMasked: maskPhone(phone),
      code,
      formattedCode,
      requestedLabel: label,
      usedCustomCode,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60 * 1000).toISOString(),
      note,
    };
    sessionRepo.updateStatus('pairing', { pairing_label: label, phone_number: maskPhone(phone) });
    logger.audit('pairing_requested', `Pairing code diminta untuk ${maskPhone(phone)} (label: ${label}, customUsed: ${usedCustomCode})`);
    this._emitStatus();
    return this.activePairing;
  }

  async disconnect({ logout = false } = {}) {
    this.reconnect.stop();
    if (this.sock) {
      try {
        if (logout) {
          await this.sock.logout().catch(() => {});
        } else {
          this.sock.end(new Error('Manual disconnect'));
        }
      } catch {
        // Ignore
      }
      this.sock = null;
    }
    if (logout) {
      clearSessionFiles();
      this.status = 'logged_out';
      sessionRepo.updateStatus('logged_out', { jid: null, phone_number: null, push_name: null, disconnect_reason: 'Manual logout dari Dashboard' });
      logger.audit('whatsapp_logout', 'Session WhatsApp diputus dan dihapus oleh admin.');
    } else {
      this.status = 'disconnected';
      sessionRepo.updateStatus('disconnected', { disconnect_reason: 'Manual disconnect dari Dashboard' });
    }
    this.connectedAt = null;
    this.qrDataUrl = null;
    this.activePairing = null;
    this._emitStatus();
    return this.getPublicStatus();
  }
}

export const botManager = new WhatsAppBotManager();
export default botManager;
