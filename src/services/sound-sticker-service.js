import fs from 'fs';
import sharp from 'sharp';
import { getDb } from '../database/index.js';
import { settingsRepo } from '../database/repositories.js';
import {
  makeTempFile,
  cleanupFiles,
  runFfmpeg,
  runFfprobe,
  setWebpExif,
} from '../utils/media-handler.js';
import { mediaQueue } from '../utils/media-queue.js';
import { createMediaDownloader } from '../bot/message-parser.js';
import { logger } from '../utils/logger.js';

const SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_MEDIA_BYTES = 20 * 1024 * 1024; // 20 MB input cap
export const MAX_STICKER_SOUND_BYTES = 1_000_000; // Baileys 7.2.3 & WhatsApp hard limit (1 MB)
export const MAX_STICKER_SOUND_SECONDS = 30; // Baileys 7.2.3 & WhatsApp hard limit (30s)
const SAFE_SOUND_BYTES = 950_000;
const SAFE_STICKER_BYTES = 950_000;
const DEFAULT_MAX_DURATION = 10;

// Lazy-load Baileys native sticker-sound helpers (version 7.2.2+)
let _baileysSoundHelpers = null;
async function getBaileysSoundHelpers() {
  if (_baileysSoundHelpers !== null) return _baileysSoundHelpers;
  try {
    const mod = await import('@whiskeysockets/baileys/lib/Utils/sticker-sound.js');
    _baileysSoundHelpers = {
      canCarryStickerSound: typeof mod.canCarryStickerSound === 'function' ? mod.canCarryStickerSound : () => true,
      readStickerSound: typeof mod.readStickerSound === 'function' ? mod.readStickerSound : null,
      maxBytes: Number(mod.MAX_STICKER_SOUND_BYTES || MAX_STICKER_SOUND_BYTES),
      maxSeconds: Number(mod.MAX_STICKER_SOUND_SECONDS || MAX_STICKER_SOUND_SECONDS),
    };
  } catch {
    _baileysSoundHelpers = {
      canCarryStickerSound: (jid = '') => !/@newsletter$|@broadcast$|^status@broadcast/.test(String(jid)),
      readStickerSound: null,
      maxBytes: MAX_STICKER_SOUND_BYTES,
      maxSeconds: MAX_STICKER_SOUND_SECONDS,
    };
  }
  return _baileysSoundHelpers;
}

export const SA_PROMPT_MESSAGE = [
  '╭━━「 *MEBIUS SOUND STICKER* 」━━╮',
  '┃ Mode: *Native WhatsApp WebP + Audio*',
  '╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯',
  '',
  'Kirim salah satu media berikut:',
  '• *Video bersuara* → langsung jadi *Stiker Animasi Bersuara (.webp)*',
  '• *Foto* → lalu balas dengan *Audio / Voice Note (≤30d)*',
  '• *Balas Stiker / Foto / Video* dengan *.sa*',
  '',
  'Untuk mengganti suara stiker, cukup *reply stiker hasil .sa* dengan file audio atau voice note.',
  'Ketik *.sa cancel* untuk membatalkan sesi.',
].join('\n');

function userKey(chatJid, senderJid) {
  return `${chatJid}::${senderJid}`;
}

function getStickerMeta() {
  return {
    packname: settingsRepo.get('sticker_packname', 'MEBIUS Bot'),
    author: settingsRepo.get('sticker_author', 'BimzOfficial'),
  };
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

async function probeMediaInfo(filePath) {
  try {
    const info = await runFfprobe(filePath);
    const streams = Array.isArray(info?.streams) ? info.streams : [];
    const hasAudio = streams.some((s) => s.codec_type === 'audio');
    const hasVideo = streams.some((s) => s.codec_type === 'video');
    const duration = Number(info?.format?.duration || streams[0]?.duration || 0);
    return { hasAudio, hasVideo, duration: Number.isFinite(duration) ? duration : 0 };
  } catch {
    return { hasAudio: false, hasVideo: false, duration: 0 };
  }
}

/**
 * 2-pass FFmpeg libopus encoder matching WhatsApp's native audioStickerMessage requirements:
 * - Pass 1 strips any album-art/Theora video stream (`-vn -map 0:a:0`) → clean stereo Opus 64k
 * - Pass 2 produces mono 48kHz Ogg/Opus (`OggS` + `OpusHead`) <= 950 KB and <= 30s
 */
export async function encodeOpusForSoundSticker(inputAudioPath, maxDurationSec = DEFAULT_MAX_DURATION) {
  const cappedDuration = Math.min(MAX_STICKER_SOUND_SECONDS - 0.5, Math.max(0.5, Number(maxDurationSec) || DEFAULT_MAX_DURATION));
  const pass1 = makeTempFile('.ogg');
  const pass2 = makeTempFile('.ogg');

  try {
    // Pass 1: clean audio extraction, no album art / video stream leakage
    await runFfmpeg([
      '-y',
      '-i', inputAudioPath,
      '-t', cappedDuration.toFixed(2),
      '-vn',
      '-map', '0:a:0',
      '-ar', '48000',
      '-ac', '2',
      '-c:a', 'libopus',
      '-b:a', '64k',
      '-application', 'audio',
      '-vbr', 'on',
      pass1,
    ]);

    // Pass 2: mono Opus adaptive bitrate loop to stay safely under WhatsApp 1 MB limit
    const bitrates = ['36k', '28k', '22k', '16k'];
    let lastBuf = null;
    for (const br of bitrates) {
      await runFfmpeg([
        '-y',
        '-i', pass1,
        '-t', cappedDuration.toFixed(2),
        '-vn',
        '-ac', '1',
        '-ar', '48000',
        '-c:a', 'libopus',
        '-b:a', br,
        '-application', 'audio',
        '-vbr', 'on',
        '-compression_level', '10',
        '-page_duration', '20000',
        pass2,
      ]);
      const buf = fs.readFileSync(pass2);
      lastBuf = buf;
      if (buf.length > 0 && buf.length <= SAFE_SOUND_BYTES) {
        const probe = await probeMediaInfo(pass2);
        return {
          buffer: buf,
          bitrate: br,
          duration: Math.min(MAX_STICKER_SOUND_SECONDS, Number(probe.duration || cappedDuration)),
        };
      }
    }

    if (!lastBuf || !lastBuf.length) {
      throw new Error('Encoding audio Opus gagal menghasilkan buffer valid.');
    }
    if (lastBuf.length > MAX_STICKER_SOUND_BYTES) {
      throw new Error(`Audio terlalu besar (${(lastBuf.length / 1024).toFixed(0)} KB). Potong durasi di bawah 25 detik.`);
    }
    const probe = await probeMediaInfo(pass2);
    return { buffer: lastBuf, bitrate: '16k', duration: Number(probe.duration || cappedDuration) };
  } finally {
    cleanupFiles(pass1, pass2);
  }
}

/**
 * Generates a WhatsApp-compliant 512x512 WebP sticker (static for image, animated for video)
 * with embedded WhatsApp EXIF packname/author metadata.
 */
async function buildWebpSticker(inMediaPath, mediaType, maxDurationSec = DEFAULT_MAX_DURATION) {
  const meta = getStickerMeta();

  if (mediaType === 'sticker') {
    const raw = fs.readFileSync(inMediaPath);
    if (raw.length > 4 && raw.subarray(0, 4).toString('ascii') === 'RIFF') {
      try {
        return await setWebpExif(raw, meta);
      } catch {
        return raw;
      }
    }
  }

  if (mediaType === 'image' || mediaType === 'sticker') {
    const webpBuf = await sharp(inMediaPath, { failOn: 'error' })
      .rotate()
      .resize(512, 512, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 88, effort: 5 })
      .toBuffer();
    return setWebpExif(webpBuf, meta);
  }

  // Video -> Animated 512x512 WebP via libwebp_anim with adaptive quality/fps to stay <= 950 KB
  const outWebp = makeTempFile('.webp');
  try {
    const attempts = [
      { fps: 12, q: 55, dur: Math.min(10, maxDurationSec) },
      { fps: 10, q: 42, dur: Math.min(8, maxDurationSec) },
      { fps: 8, q: 30, dur: Math.min(6, maxDurationSec) },
      { fps: 6, q: 22, dur: Math.min(5, maxDurationSec) },
    ];
    let bestBuf = null;
    for (const a of attempts) {
      await runFfmpeg([
        '-y',
        '-i', inMediaPath,
        '-t', a.dur.toFixed(2),
        '-an',
        '-vf', `fps=${a.fps},scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
        '-vcodec', 'libwebp_anim',
        '-loop', '0',
        '-preset', 'default',
        '-compression_level', '6',
        '-q:v', String(a.q),
        '-vsync', '0',
        outWebp,
      ]);
      const buf = fs.readFileSync(outWebp);
      bestBuf = buf;
      if (buf.length > 0 && buf.length <= SAFE_STICKER_BYTES) {
        return await setWebpExif(buf, meta);
      }
    }
    return bestBuf ? await setWebpExif(bestBuf, meta) : bestBuf;
  } finally {
    cleanupFiles(outWebp);
  }
}

/**
 * Validates the generated sound buffer against Baileys 7.2.3's native readStickerSound() contract.
 */
async function validateNativeSoundBuffer(soundBuf) {
  const isOggOpus =
    soundBuf.length >= 36 &&
    soundBuf.subarray(0, 4).toString('ascii') === 'OggS' &&
    soundBuf.subarray(0, Math.min(512, soundBuf.length)).includes(Buffer.from('OpusHead'));
  if (!isOggOpus) {
    throw new Error('Header audio bukan Ogg/Opus valid (OggS/OpusHead tidak ditemukan).');
  }
  const helpers = await getBaileysSoundHelpers();
  if (soundBuf.length > helpers.maxBytes) {
    throw new Error(`Ukuran audio (${(soundBuf.length / 1024).toFixed(0)} KB) melebihi batas 1 MB WhatsApp.`);
  }
  if (helpers.readStickerSound) {
    const checked = await helpers.readStickerSound(soundBuf);
    return {
      valid: true,
      mime: checked.mimetype || 'audio/ogg; codecs=opus',
      seconds: checked.seconds || 0,
      sizeBytes: soundBuf.length,
      magicOk: true,
    };
  }
  return { valid: true, mime: 'audio/ogg; codecs=opus', seconds: 0, sizeBytes: soundBuf.length, magicOk: true };
}

/**
 * Builds a TRUE Native WhatsApp Sound Sticker pair:
 * - stickerBuffer: 512x512 WebP (static or animated) with WhatsApp EXIF
 * - soundBuffer: mono 48kHz Ogg/Opus (<= 1 MB, <= 30s) validated by Baileys 7.2.3
 * Ready to send directly via: sock.sendMessage(jid, { sticker: stickerBuffer, sound: soundBuffer })
 */
export async function buildNativeSoundSticker({
  mediaBuffer,
  mediaType = 'image',
  audioBuffer = null,
  maxDurationSec = DEFAULT_MAX_DURATION,
}) {
  if (!Buffer.isBuffer(mediaBuffer) || !mediaBuffer.length) {
    throw new Error('File media kosong.');
  }
  if (mediaBuffer.length > MAX_MEDIA_BYTES) {
    throw new Error('Ukuran media melebihi batas maksimal 20 MB.');
  }
  if (audioBuffer && audioBuffer.length > MAX_MEDIA_BYTES) {
    throw new Error('Ukuran audio melebihi batas maksimal 20 MB.');
  }

  const extMap = { video: '.mp4', sticker: '.webp', image: '.png' };
  const inMediaPath = makeTempFile(extMap[mediaType] || '.png');
  const inAudioPath = audioBuffer ? makeTempFile('.audio') : null;
  fs.writeFileSync(inMediaPath, mediaBuffer);
  if (inAudioPath) fs.writeFileSync(inAudioPath, audioBuffer);

  try {
    return await mediaQueue.enqueue('native_sound_sticker', async () => {
      const mediaInfo = await probeMediaInfo(inMediaPath);
      const effectiveDur = mediaType === 'video' && mediaInfo.duration > 0
        ? Math.min(25, Math.max(1, mediaInfo.duration))
        : Math.min(25, Math.max(2, maxDurationSec));

      // Audio source priority: explicit replacement audio > video embedded audio stream
      let soundResult = null;
      let validation = null;
      let audioSourcePath = null;
      let audioCap = effectiveDur;

      if (inAudioPath) {
        const aProbe = await probeMediaInfo(inAudioPath);
        if (!aProbe.hasAudio) {
          throw new Error('File audio tidak mengandung stream suara yang valid.');
        }
        audioSourcePath = inAudioPath;
        audioCap = aProbe.duration > 0
          ? Math.min(MAX_STICKER_SOUND_SECONDS - 0.5, aProbe.duration)
          : effectiveDur;
      } else if (mediaType === 'video' && mediaInfo.hasAudio) {
        audioSourcePath = inMediaPath;
        // Keep audio slightly shorter than sticker loop to avoid trailing Opus frame glitches
        audioCap = Math.max(0.8, Math.min(10, effectiveDur) - 0.15);
      }

      const stickerBuffer = await buildWebpSticker(inMediaPath, mediaType, mediaType === 'video' ? Math.min(10, effectiveDur) : effectiveDur);

      if (audioSourcePath) {
        soundResult = await encodeOpusForSoundSticker(audioSourcePath, audioCap);
        validation = await validateNativeSoundBuffer(soundResult.buffer);
      }

      logger.info(
        'media',
        'native_sound_sticker_built',
        `Native Sound Sticker WebP (${stickerBuffer.length} B) + Opus (${soundResult?.buffer?.length || 0} B, br=${soundResult?.bitrate || 'none'}, dur=${soundResult?.duration?.toFixed(1) || 0}s).`
      );

      return {
        stickerBuffer,
        stickerMime: 'image/webp',
        stickerBytes: stickerBuffer.length,
        animated: mediaType === 'video',
        soundBuffer: soundResult?.buffer || null,
        soundMime: validation?.mime || 'audio/ogg; codecs=opus',
        soundBytes: soundResult?.buffer?.length || 0,
        soundBitrate: soundResult?.bitrate || null,
        soundDuration: Number((validation?.seconds || soundResult?.duration || 0).toFixed(2)),
        hasSound: Boolean(soundResult?.buffer),
        validation,
      };
    });
  } finally {
    cleanupFiles(inMediaPath, inAudioPath);
  }
}

/**
 * Optional MP4 preview export (strictly for browser sharing / social export, NOT what WA bot sends).
 */
export async function buildSoundStickerMedia({ mediaBuffer, mediaType = 'image', audioBuffer = null, durationSec = 6 }) {
  const native = await buildNativeSoundSticker({ mediaBuffer, mediaType, audioBuffer, maxDurationSec: durationSec });
  return {
    ...native,
    // Keep backwards compatibility fields for callers inspecting result.sizeBytes
    buffer: native.stickerBuffer,
    mime: 'image/webp',
    sizeBytes: native.stickerBytes,
  };
}

/**
 * Sends a built native sound sticker directly via Baileys 7.2.3 audioStickerMessage.
 */
export async function sendNativeSoundSticker(sock, chatJid, built, quotedRaw = null) {
  const helpers = await getBaileysSoundHelpers();
  if (built.hasSound && !helpers.canCarryStickerSound(chatJid)) {
    throw new Error('WhatsApp tidak mendukung Sound Sticker di chat ini (channel / status / bot). Kirim di chat pribadi atau grup.');
  }

  const payload = built.hasSound
    ? { sticker: built.stickerBuffer, sound: built.soundBuffer }
    : { sticker: built.stickerBuffer };

  const opts = quotedRaw ? { quoted: quotedRaw } : {};
  return sock.sendMessage(chatJid, payload, opts);
}

/**
 * Processes an incoming media buffer (image / video / sticker) + optional audio buffer
 * directly from a command (.sa reply/caption) or active session.
 */
export async function processAndSendSa({ sock, parsed, mediaBuffer, mediaType, audioBuffer = null, existingMediaPath = null }) {
  const built = await buildNativeSoundSticker({
    mediaBuffer,
    mediaType,
    audioBuffer,
  });

  const sent = await sendNativeSoundSticker(sock, parsed.chatJid, built, parsed.raw);
  const savedSrc = existingMediaPath || makeTempFile(mediaType === 'video' ? '.mp4' : mediaType === 'sticker' ? '.webp' : '.png');
  if (!existingMediaPath) fs.writeFileSync(savedSrc, mediaBuffer);

  updateSaSession(parsed.chatJid, parsed.senderJid, {
    step: 'ready_replace',
    media_path: savedSrc,
    media_type: mediaType,
    last_msg_id: sent?.key?.id || null,
  });

  if (!built.hasSound) {
    await sock.sendMessage(
      parsed.chatJid,
      {
        text: 'Stiker WebP berhasil dibuat (tanpa suara).\n*Balas stiker di atas dengan file audio / voice note (≤30 detik)* untuk menambahkan suara menjadi *Sound Sticker asli WhatsApp*!',
      },
      { quoted: sent || parsed.raw }
    );
  }
  return { built, sent };
}

/**
 * Handles an incoming WhatsApp message when a user either has an active .sa session
 * or replies with audio to a previous .sa output message.
 */
export async function handleSoundStickerMessage({ sock, parsed }) {
  const { chatJid, senderJid, text, directMedia } = parsed;
  const downloader = parsed.downloadMedia || (sock ? createMediaDownloader(sock) : null);
  const trimmed = String(text || '').trim().toLowerCase();

  // Fix: use parsed.quotedKey?.id (NOT broken quotedRaw?.stanzaId!)
  const quotedId = parsed.quotedKey?.id || parsed.raw?.message?.extendedTextMessage?.contextInfo?.stanzaId || null;

  // Allow replacing/adding sound by replying with audio/voice note to ANY previous .sa sticker
  if (quotedId && directMedia?.kind === 'audio' && downloader) {
    const prev = findSaSessionByMsgId(quotedId);
    if (prev && prev.media_path && fs.existsSync(prev.media_path)) {
      try {
        const dl = await downloader(parsed, 'direct');
        if (!dl?.buffer) return false;
        const srcMediaBuf = fs.readFileSync(prev.media_path);
        const built = await buildNativeSoundSticker({
          mediaBuffer: srcMediaBuf,
          mediaType: prev.media_type || 'image',
          audioBuffer: dl.buffer,
        });
        const sent = await sendNativeSoundSticker(sock, chatJid, built, parsed.raw);
        if (sent?.key?.id) {
          updateSaSession(prev.chat_jid, prev.sender_jid, { last_msg_id: sent.key.id, step: 'ready_replace' });
        }
        return true;
      } catch (err) {
        logger.warn('media', 'sa_audio_replace_failed', err.message);
        await sock.sendMessage(chatJid, { text: `Gagal membuat Sound Sticker: ${err.message}` }, { quoted: parsed.raw });
        return true;
      }
    }
  }

  const sess = getSaSession(chatJid, senderJid);
  if (!sess) return false;

  if (trimmed === '.sa cancel' || trimmed === 'cancel' || trimmed === 'batal') {
    clearSaSession(chatJid, senderJid);
    await sock.sendMessage(chatJid, { text: 'Sesi Sound Sticker dibatalkan.' }, { quoted: parsed.raw });
    return true;
  }

  // Step 1: awaiting photo, video, or sticker
  if (sess.step === 'awaiting_media' && ['image', 'video', 'sticker'].includes(directMedia?.kind) && downloader) {
    try {
      const dl = await downloader(parsed, 'direct');
      if (!dl?.buffer) {
        await sock.sendMessage(chatJid, { text: 'Gagal mengunduh media. Kirim ulang foto, video, atau stiker.' }, { quoted: parsed.raw });
        return true;
      }
      await processAndSendSa({
        sock,
        parsed,
        mediaBuffer: dl.buffer,
        mediaType: directMedia.kind,
      });
      return true;
    } catch (err) {
      logger.warn('media', 'sa_step1_failed', err.message);
      await sock.sendMessage(chatJid, { text: `Gagal memproses Sound Sticker: ${err.message}` }, { quoted: parsed.raw });
      return true;
    }
  }

  // Step 2: user sends audio/voice note directly while in ready_replace session
  if (sess.step === 'ready_replace' && directMedia?.kind === 'audio' && sess.media_path && fs.existsSync(sess.media_path) && downloader) {
    try {
      const dl = await downloader(parsed, 'direct');
      if (!dl?.buffer) return false;
      const srcBuf = fs.readFileSync(sess.media_path);
      const built = await buildNativeSoundSticker({
        mediaBuffer: srcBuf,
        mediaType: sess.media_type || 'image',
        audioBuffer: dl.buffer,
      });
      const sent = await sendNativeSoundSticker(sock, chatJid, built, parsed.raw);
      if (sent?.key?.id) {
        updateSaSession(chatJid, senderJid, { last_msg_id: sent.key.id });
      }
      return true;
    } catch (err) {
      logger.warn('media', 'sa_step2_failed', err.message);
      await sock.sendMessage(chatJid, { text: `Gagal mengganti suara stiker: ${err.message}` }, { quoted: parsed.raw });
      return true;
    }
  }

  return false;
}
