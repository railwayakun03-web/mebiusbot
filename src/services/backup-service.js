import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config, ensureDirectories } from '../config.js';
import { getDb } from '../database/index.js';
import { encryptBuffer, decryptBuffer } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

ensureDirectories();

export async function createEncryptedBackup({ actor = 'system', includeSessionMeta = false } = {}) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const tmpDbCopy = path.join(config.tempPath, `mebius-backup-${stamp}.db`);
  const outName = `mebius-backup-${stamp}.mebiusenc`;
  const outPath = path.join(config.backupPath, outName);

  try {
    // Consistent online SQLite backup via better-sqlite3 native backup API
    await getDb().backup(tmpDbCopy);
    const dbBuf = fs.readFileSync(tmpDbCopy);
    const manifest = {
      app: config.botName,
      version: config.botVersion,
      createdAt: new Date().toISOString(),
      actor,
      dbSizeBytes: dbBuf.length,
      sha256: crypto.createHash('sha256').update(dbBuf).digest('hex'),
      includesWhatsAppAuthFiles: false, // Never leak raw auth creds in downloadable backups unless handled separately
      includeSessionMeta,
    };

    const payloadJson = JSON.stringify({
      manifest,
      sqliteBase64: dbBuf.toString('base64'),
    });
    const encrypted = encryptBuffer(Buffer.from(payloadJson, 'utf8'));
    fs.writeFileSync(outPath, encrypted, { mode: 0o600 });

    // Verify decryption round-trip integrity immediately
    const verifyRaw = decryptBuffer(fs.readFileSync(outPath));
    const parsed = JSON.parse(verifyRaw.toString('utf8'));
    const checkHash = crypto.createHash('sha256').update(Buffer.from(parsed.sqliteBase64, 'base64')).digest('hex');
    if (checkHash !== manifest.sha256) {
      throw new Error('Verifikasi checksum backup terenkripsi gagal.');
    }

    logger.audit('backup_created', `Backup terenkripsi dibuat: ${outName} (${encrypted.length} bytes)`, actor);
    return {
      filename: outName,
      path: outPath,
      encryptedSizeBytes: encrypted.length,
      dbSizeBytes: dbBuf.length,
      sha256: manifest.sha256,
      createdAt: manifest.createdAt,
      encrypted: true,
      cipher: 'AES-256-GCM',
    };
  } finally {
    if (fs.existsSync(tmpDbCopy)) {
      try { fs.rmSync(tmpDbCopy, { force: true }); } catch {}
    }
  }
}

export function listBackups() {
  ensureDirectories();
  return fs
    .readdirSync(config.backupPath)
    .filter((f) => f.endsWith('.mebiusenc'))
    .map((f) => {
      const st = fs.statSync(path.join(config.backupPath, f));
      return { filename: f, sizeBytes: st.size, createdAt: st.mtime.toISOString(), cipher: 'AES-256-GCM' };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
