import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config, ensureDirectories } from '../config.js';

ensureDirectories();

function loadOrCreateKey(envHex, filename) {
  if (envHex && /^[0-9a-fA-F]{64}$/.test(envHex)) {
    return Buffer.from(envHex, 'hex');
  }
  const keyPath = path.join(path.dirname(config.databasePath), filename);
  if (fs.existsSync(keyPath)) {
    const raw = fs.readFileSync(keyPath, 'utf8').trim();
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(keyPath, generated.toString('hex') + '\n', { mode: 0o600 });
  try {
    fs.chmodSync(keyPath, 0o600);
  } catch {
    // Ignore
  }
  return generated;
}

let cachedDataKey = null;
let cachedBackupKey = null;

export function getDataKey() {
  if (!cachedDataKey) {
    cachedDataKey = loadOrCreateKey(config.encryptionKeyHex, '.encryption.key');
  }
  return cachedDataKey;
}

export function getBackupKey() {
  if (!cachedBackupKey) {
    cachedBackupKey = loadOrCreateKey(config.backupEncryptionKeyHex, '.backup.key');
  }
  return cachedBackupKey;
}

export function encryptString(plaintext, keyBuf = getDataKey()) {
  if (!plaintext) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('base64')}`;
}

export function decryptString(payload, keyBuf = getDataKey()) {
  if (!payload || typeof payload !== 'string') return '';
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted payload format');
  }
  const [, ivHex, tagHex, dataB64] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
  return decrypted.toString('utf8');
}

export function encryptBuffer(buffer, keyBuf = getBackupKey()) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  const magic = Buffer.from('MEBIUSENC1'); // 10 bytes
  return Buffer.concat([magic, iv, tag, encrypted]);
}

export function decryptBuffer(buffer, keyBuf = getBackupKey()) {
  const magic = buffer.subarray(0, 10).toString('utf8');
  if (magic !== 'MEBIUSENC1') throw new Error('Invalid backup archive header');
  const iv = buffer.subarray(10, 22);
  const tag = buffer.subarray(22, 38);
  const encrypted = buffer.subarray(38);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function maskSecret(value) {
  if (!value) return '';
  if (value.length <= 6) return '***';
  return `${value.slice(0, 3)}••••${value.slice(-3)}`;
}

export function maskPhone(phone) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (digits.length < 6) return digits ? '***' : '';
  return `${digits.slice(0, 4)}****${digits.slice(-2)}`;
}
