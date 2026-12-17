import fs from 'fs';
import { getDb } from '../database/index.js';
import { makeTempFile, cleanupFiles, runFfmpeg } from '../utils/media-handler.js';
import { mediaQueue } from '../utils/media-queue.js';
import { logger } from '../utils/logger.js';

const SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_MEDIA_BYTES = 20 * 1024 * 1024; // 20 MB

export const SA_PROMPT_MESSAGE = [
  '「 MEBIUS SOUND STICKER 」',
  '',
  'Kirim foto atau video yang ingin kamu jadikan Sound Sticker.',
  '',
  'Ketik *.sa cancel* untuk membatalkan sesi.',
  '_Catatan: Karena format stiker WebP standar tidak mendukung audio tertanam, hasil Sound Sticker dikirim sebagai video MP4 dengan audio yang kompatibel penuh di WhatsApp._',
].join('\n');

function userKey(chatJid, senderJid) {
  return `${chatJid}::${senderJid}`;
}

export function getSaSession(chatJid, senderJid) {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM sound_sticker_sessions WHERE user_key = ?`)
    .get(userKey(chatJid, senderJid));
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    clearSaSession(chatJid, senderJid);
    return null;
  }
  return row;
}

export function findSaSessionByMsgId(msgId) {
  if (!msgId) return null;
  const row = getDb()
    .prepare(`SELECT * FROM sound_sticker_sessions WHERE last_msg_id = ?`)
    .get(String(msgId));
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  return row;
}

export function startSaSession(chatJid, senderJid) {
  const key = userKey(chatJid, senderJid);
  const existing = getSaSession(chatJid, senderJid);
  if (existing) {
    cleanupFiles(existing.media_path, existing.audio_path, existing.output_path);
  }
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  getDb()
    .prepare(`
      INSERT INTO sound_sticker_sessions (user_key, chat_jid, sender_jid, step, expires_at, updated_at)
      VALUES (?, ?, ?, 'awaiting_media', ?, datetime('now'))
      ON CONFLICT(user_key) DO UPDATE SET
        step = 'awaiting_media',
        media_path = NULL,
        media_type = NULL,
        mime = NULL,
        audio_path = NULL,
        output_path = NULL,
        last_msg_id = NULL,
        expires_at = excluded.expires_at,
        updated_at = datetime('now')
    `)
    .run(key, chatJid, senderJid, expiresAt);
  return getSaSession(chatJid, senderJid);
}

export function updateSaSession(chatJid, senderJid, patch = {}) {
  const key = userKey(chatJid, senderJid);
  const fields = [`updated_at = datetime('now')`, `expires_at = ?`];
  const params = [new Date(Date.now() + SESSION_TTL_MS).toISOString()];
  for (const [col, val] of Object.entries(patch)) {
    if (['step', 'media_path', 'media_type', 'mime', 'audio_path', 'output_path', 'last_msg_id'].includes(col)) {
      fields.push(`${col} = ?`);
      params.push(val);
    }
  }
  params.push(key);
  getDb().prepare(`UPDATE sound_sticker_sessions SET ${fields.join(', ')} WHERE user_key = ?`).run(...params);
  return getSaSession(chatJid, senderJid);
}

export function clearSaSession(chatJid, senderJid) {
  const key = userKey(chatJid, senderJid);
  const row = getDb().prepare(`SELECT * FROM sound_sticker_sessions WHERE user_key = ?`).get(key);
  if (row) {
    cleanupFiles(row.media_path, row.audio_path, row.output_path);
    getDb().prepare(`DELETE FROM sound_sticker_sessions WHERE user_key = ?`).run(key);
  }
}

export function listActiveSaSessions() {
  return getDb()
    .prepare(`SELECT user_key, chat_jid, sender_jid, step, media_type, last_msg_id, expires_at, updated_at FROM sound_sticker_sessions WHERE expires_at > datetime('now') ORDER BY updated_at DESC LIMIT 50`)
    .all();
}

/**
 * Builds an audio-compatible MP4 sound sticker from an image or video + optional audio track.
 * Uses queue processing and guarantees temporary output cleanup by caller (or returns buffer + persistent source path for audio replacement).
 */
export async function buildSoundStickerMedia({ mediaBuffer, mediaType = 'image', audioBuffer = null, durationSec = 5 }) {
  if (!Buffer.isBuffer(mediaBuffer) || !mediaBuffer.length) {
    throw new Error('File media kosong.');
  }
  if (mediaBuffer.length > MAX_MEDIA_BYTES) {
    throw new Error(`Ukuran media melebihi batas maksimal 20 MB.`);
  }
  if (audioBuffer && audioBuffer.length > MAX_MEDIA_BYTES) {
    throw new Error(`Ukuran audio melebihi batas maksimal 20 MB.`);
  }

  const inMediaPath = makeTempFile(mediaType === 'video' ? '.mp4' : '.png');
  const inAudioPath = audioBuffer ? makeTempFile('.mp3') : null;
  const outMp4Path = makeTempFile('.mp4');

  fs.writeFileSync(inMediaPath, mediaBuffer);
  if (inAudioPath) fs.writeFileSync(inAudioPath, audioBuffer);

  try {
    await mediaQueue.enqueue('sound_sticker', async () => {
      if (mediaType === 'image') {
        if (inAudioPath) {
          // Image + replacement audio → MP4 H.264/AAC square 512x512
          await runFfmpeg([
            '-y',
            '-loop', '1',
            '-i', inMediaPath,
            '-i', inAudioPath,
            '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p',
            '-c:v', 'libx264',
            '-tune', 'stillimage',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-shortest',
            '-t', '15',
            '-movflags', '+faststart',
            outMp4Path,
          ]);
        } else {
          // Image alone → silent short MP4 ready for audio replacement
          await runFfmpeg([
            '-y',
            '-loop', '1',
            '-i', inMediaPath,
            '-f', 'lavfi',
            '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
            '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p',
            '-c:v', 'libx264',
            '-tune', 'stillimage',
            '-c:a', 'aac',
            '-b:a', '64k',
            '-t', String(Math.min(10, Math.max(2, durationSec))),
            '-shortest',
            '-movflags', '+faststart',
            outMp4Path,
          ]);
        }
      } else {
        // Video mode: with replacement audio (strip old audio) or keep existing video audio
        if (inAudioPath) {
          await runFfmpeg([
            '-y',
            '-i', inMediaPath,
            '-i', inAudioPath,
            '-map', '0:v:0',
            '-map', '1:a:0',
            '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:black,format=yuv420p',
            '-c:v', 'libx264',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-shortest',
            '-t', '15',
            '-movflags', '+faststart',
            outMp4Path,
          ]);
        } else {
          await runFfmpeg([
            '-y',
            '-i', inMediaPath,
            '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:black,format=yuv420p',
            '-c:v', 'libx264',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-t', '15',
            '-movflags', '+faststart',
            outMp4Path,
          ]);
        }
      }
    });

    const outputBuffer = fs.readFileSync(outMp4Path);
    logger.info('media', 'sound_sticker_built', `Sound sticker MP4 dibuat (${outputBuffer.length} bytes, type=${mediaType}, customAudio=${Boolean(audioBuffer)}).`);
    return { buffer: outputBuffer, mime: 'video/mp4', sizeBytes: outputBuffer.length };
  } finally {
    cleanupFiles(inMediaPath, inAudioPath, outMp4Path);
  }
}

/**
 * Handles an incoming WhatsApp message when a user either has an active .sa session
 * or replies with audio to a previous .sa output message.
 */
export async function handleSoundStickerMessage({ sock, parsed }) {
  const { chatJid, senderJid, text, directMedia, quotedRaw, downloadMedia } = parsed;
  const trimmed = String(text || '').trim().toLowerCase();

  // Check if replying to a previous .sa result message with audio (audio replacement!)
  const quotedId = quotedRaw?.stanzaId || parsed.raw?.message?.extendedTextMessage?.contextInfo?.stanzaId;
  if (quotedId && directMedia?.kind === 'audio') {
    const prev = findSaSessionByMsgId(quotedId);
    if (prev && prev.media_path && fs.existsSync(prev.media_path)) {
      const audioBuf = await downloadMedia(directMedia);
      if (!audioBuf) return false;
      const srcMediaBuf = fs.readFileSync(prev.media_path);
      const res = await buildSoundStickerMedia({
        mediaBuffer: srcMediaBuf,
        mediaType: prev.media_type || 'image',
        audioBuffer: audioBuf,
      });
      const sent = await sock.sendMessage(
        chatJid,
        {
          video: res.buffer,
          mimetype: 'video/mp4',
          caption: '「 MEBIUS SOUND STICKER 」\nAudio berhasil diganti! Balas video ini dengan audio lain jika ingin mengganti lagi.',
        },
        { quoted: parsed.raw }
      );
      if (sent?.key?.id) {
        updateSaSession(prev.chat_jid, prev.sender_jid, { last_msg_id: sent.key.id, step: 'ready_replace' });
      }
      return true;
    }
  }

  const sess = getSaSession(chatJid, senderJid);
  if (!sess) return false;

  if (trimmed === '.sa cancel' || trimmed === 'cancel' || trimmed === 'batal') {
    clearSaSession(chatJid, senderJid);
    await sock.sendMessage(chatJid, { text: 'Sesi Sound Sticker dibatalkan dan file sementara dibersihkan.' }, { quoted: parsed.raw });
    return true;
  }

  // Step 1: awaiting photo or video
  if (sess.step === 'awaiting_media' && (directMedia?.kind === 'image' || directMedia?.kind === 'video')) {
    const buf = await downloadMedia(directMedia);
    if (!buf) {
      await sock.sendMessage(chatJid, { text: 'Gagal mengunduh media. Kirim ulang foto atau video.' }, { quoted: parsed.raw });
      return true;
    }
    const savedSrc = makeTempFile(directMedia.kind === 'video' ? '.mp4' : '.png');
    fs.writeFileSync(savedSrc, buf);

    const res = await buildSoundStickerMedia({
      mediaBuffer: buf,
      mediaType: directMedia.kind,
      audioBuffer: null,
    });
    const sent = await sock.sendMessage(
      chatJid,
      {
        video: res.buffer,
        mimetype: 'video/mp4',
        caption: '「 MEBIUS SOUND STICKER 」\nBerhasil diproses (format MP4 kompatibel audio).\n\nIngin ganti / tambah audio? *Reply video ini dengan file audio / voice note.*',
      },
      { quoted: parsed.raw }
    );
    updateSaSession(chatJid, senderJid, {
      step: 'ready_replace',
      media_path: savedSrc,
      media_type: directMedia.kind,
      mime: directMedia.mime || '',
      last_msg_id: sent?.key?.id || null,
    });
    return true;
  }

  // Step 2: if user sends audio directly while in ready_replace (even without reply)
  if (sess.step === 'ready_replace' && directMedia?.kind === 'audio' && sess.media_path && fs.existsSync(sess.media_path)) {
    const audioBuf = await downloadMedia(directMedia);
    if (!audioBuf) return false;
    const srcBuf = fs.readFileSync(sess.media_path);
    const res = await buildSoundStickerMedia({
      mediaBuffer: srcBuf,
      mediaType: sess.media_type || 'image',
      audioBuffer: audioBuf,
    });
    const sent = await sock.sendMessage(
      chatJid,
      {
        video: res.buffer,
        mimetype: 'video/mp4',
        caption: '「 MEBIUS SOUND STICKER 」\nAudio berhasil diperbarui!',
      },
      { quoted: parsed.raw }
    );
    if (sent?.key?.id) {
      updateSaSession(chatJid, senderJid, { last_msg_id: sent.key.id });
    }
    return true;
  }

  return false;
}
