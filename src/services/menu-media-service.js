import fs from 'fs';
import path from 'path';
import { settingsRepo } from '../database/repositories.js';
import { config } from '../config.js';
import { makeTempFile, cleanupFiles, runFfmpeg } from '../utils/media-handler.js';
import { logger } from '../utils/logger.js';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export function getMenuMediaDir() {
  const dir = path.join(path.dirname(config.databasePath), 'menu-media');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

const DEFAULT_MENU_MEDIA = {
  websiteUrl: config.appUrl || 'https://mebiusbot.dpdns.org',
  promoText: 'Website resmi MebiusBot: {website}',
  menuImage: true,
  menuAudio: true,
  allmenuImage: true,
  allmenuAudio: true,
  audioPtt: false,
  imageFile: '',
  imageMime: '',
  audioFile: '',
  audioMime: '',
};

export function getMenuMediaConfig() {
  try {
    const raw = settingsRepo.get('menu_media_config', '');
    const parsed = raw ? JSON.parse(raw) : {};
    const websiteFallback = settingsRepo.get('bot_website', '') || config.appUrl || 'https://mebiusbot.dpdns.org';
    return {
      ...DEFAULT_MENU_MEDIA,
      websiteUrl: String(parsed.websiteUrl || websiteFallback).trim().replace(/\/+$/, ''),
      promoText: String(parsed.promoText || DEFAULT_MENU_MEDIA.promoText).trim().slice(0, 140),
      menuImage: parsed.menuImage !== undefined ? Boolean(parsed.menuImage) : true,
      menuAudio: parsed.menuAudio !== undefined ? Boolean(parsed.menuAudio) : true,
      allmenuImage: parsed.allmenuImage !== undefined ? Boolean(parsed.allmenuImage) : true,
      allmenuAudio: parsed.allmenuAudio !== undefined ? Boolean(parsed.allmenuAudio) : true,
      audioPtt: Boolean(parsed.audioPtt),
      imageFile: String(parsed.imageFile || ''),
      imageMime: String(parsed.imageMime || ''),
      audioFile: String(parsed.audioFile || ''),
      audioMime: String(parsed.audioMime || ''),
    };
  } catch {
    return { ...DEFAULT_MENU_MEDIA };
  }
}

export function getMenuPromoLine() {
  const cfg = getMenuMediaConfig();
  const site = cfg.websiteUrl || 'https://mebiusbot.dpdns.org';
  return cfg.promoText.replace(/\{website\}/g, site);
}

export function updateMenuMediaConfig(patch = {}, actor = 'admin') {
  const cur = getMenuMediaConfig();
  const next = {
    ...cur,
    websiteUrl: patch.websiteUrl !== undefined
      ? String(patch.websiteUrl).trim().replace(/\/+$/, '').slice(0, 180)
      : cur.websiteUrl,
    promoText: patch.promoText !== undefined
      ? String(patch.promoText).trim().slice(0, 140)
      : cur.promoText,
    menuImage: patch.menuImage !== undefined ? Boolean(patch.menuImage) : cur.menuImage,
    menuAudio: patch.menuAudio !== undefined ? Boolean(patch.menuAudio) : cur.menuAudio,
    allmenuImage: patch.allmenuImage !== undefined ? Boolean(patch.allmenuImage) : cur.allmenuImage,
    allmenuAudio: patch.allmenuAudio !== undefined ? Boolean(patch.allmenuAudio) : cur.allmenuAudio,
    audioPtt: patch.audioPtt !== undefined ? Boolean(patch.audioPtt) : cur.audioPtt,
  };
  settingsRepo.set('menu_media_config', JSON.stringify(next), actor);
  if (next.websiteUrl) settingsRepo.set('bot_website', next.websiteUrl, actor);
  return getPublicMenuMediaState();
}

function detectImageMagic(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: 'image/png', ext: '.png' };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

export async function saveMenuMediaFile(kind, buffer, actor = 'admin') {
  if (!['image', 'audio'].includes(kind)) throw new Error('Tipe media harus image atau audio.');
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('File kosong.');

  const dir = getMenuMediaDir();
  const cur = getMenuMediaConfig();

  if (kind === 'image') {
    if (buffer.length > MAX_IMAGE_BYTES) throw new Error('Ukuran gambar maksimal 5 MB.');
    const magic = detectImageMagic(buffer);
    if (!magic) throw new Error('Format gambar tidak didukung. Gunakan PNG, JPG, atau WebP.');
    const filename = `menu-banner${magic.ext}`;
    const fullPath = path.join(dir, filename);
    // Clean old banner with different ext
    if (cur.imageFile && cur.imageFile !== filename) {
      const oldPath = path.join(dir, path.basename(cur.imageFile));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    fs.writeFileSync(fullPath, buffer);
    const next = { ...cur, imageFile: filename, imageMime: magic.mime };
    settingsRepo.set('menu_media_config', JSON.stringify(next), actor);
    logger.audit('menu_image_saved', `Banner menu disimpan (${filename}, ${buffer.length} B).`, actor);
    return getPublicMenuMediaState();
  }

  // Audio: transcode cleanly to WhatsApp-friendly Ogg/Opus mono 48kHz via FFmpeg (<= 10 MB)
  if (buffer.length > MAX_AUDIO_BYTES) throw new Error('Ukuran audio maksimal 10 MB.');
  const inTmp = makeTempFile('.audio');
  const outName = 'menu-audio.ogg';
  const outPath = path.join(dir, outName);
  fs.writeFileSync(inTmp, buffer);
  try {
    await runFfmpeg([
      '-y',
      '-i', inTmp,
      '-vn',
      '-map', '0:a:0',
      '-t', '60',
      '-ac', '1',
      '-ar', '48000',
      '-c:a', 'libopus',
      '-b:a', '48k',
      '-application', 'audio',
      '-vbr', 'on',
      outPath,
    ]);
    const finalSize = fs.statSync(outPath).size;
    if (!finalSize) throw new Error('Audio hasil konversi kosong.');
    if (cur.audioFile && cur.audioFile !== outName) {
      const oldPath = path.join(dir, path.basename(cur.audioFile));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    const next = { ...cur, audioFile: outName, audioMime: 'audio/ogg; codecs=opus' };
    settingsRepo.set('menu_media_config', JSON.stringify(next), actor);
    logger.audit('menu_audio_saved', `Audio menu disimpan (${outName}, ${finalSize} B).`, actor);
    return getPublicMenuMediaState();
  } finally {
    cleanupFiles(inTmp);
  }
}

export function deleteMenuMediaFile(kind, actor = 'admin') {
  if (!['image', 'audio'].includes(kind)) throw new Error('Tipe media harus image atau audio.');
  const cur = getMenuMediaConfig();
  const dir = getMenuMediaDir();
  const filename = kind === 'image' ? cur.imageFile : cur.audioFile;
  if (filename) {
    const p = path.join(dir, path.basename(filename));
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  const next = kind === 'image'
    ? { ...cur, imageFile: '', imageMime: '' }
    : { ...cur, audioFile: '', audioMime: '' };
  settingsRepo.set('menu_media_config', JSON.stringify(next), actor);
  return getPublicMenuMediaState();
}

export function getMenuMediaFilePath(kind) {
  const cur = getMenuMediaConfig();
  const filename = kind === 'image' ? cur.imageFile : kind === 'audio' ? cur.audioFile : '';
  if (!filename) return null;
  const fullPath = path.join(getMenuMediaDir(), path.basename(filename));
  if (!fs.existsSync(fullPath)) return null;
  return {
    path: fullPath,
    mime: kind === 'image' ? (cur.imageMime || 'image/png') : (cur.audioMime || 'audio/ogg; codecs=opus'),
  };
}

export function getPublicMenuMediaState() {
  const cfg = getMenuMediaConfig();
  const img = getMenuMediaFilePath('image');
  const aud = getMenuMediaFilePath('audio');
  return {
    ...cfg,
    hasImage: Boolean(img),
    imageBytes: img ? fs.statSync(img.path).size : 0,
    imageUrl: img ? `/api/menu-media/file/image?t=${Math.floor(fs.statSync(img.path).mtimeMs)}` : null,
    hasAudio: Boolean(aud),
    audioBytes: aud ? fs.statSync(aud.path).size : 0,
    audioUrl: aud ? `/api/menu-media/file/audio?t=${Math.floor(fs.statSync(aud.path).mtimeMs)}` : null,
  };
}

/**
 * Sends a .menu or .allmenu response on WhatsApp with optional gallery image banner
 * and optional audio file (or voice note / PTT), respecting Dashboard toggles.
 */
export async function sendMenuWithMedia(ctx, text, mode = 'allmenu') {
  const { sock, chatJid, reply, raw } = ctx;
  const cfg = getMenuMediaConfig();
  const wantImage = mode === 'menu' ? cfg.menuImage : cfg.allmenuImage;
  const wantAudio = mode === 'menu' ? cfg.menuAudio : cfg.allmenuAudio;
  const img = wantImage ? getMenuMediaFilePath('image') : null;
  const aud = wantAudio ? getMenuMediaFilePath('audio') : null;

  if (!sock || typeof sock.sendMessage !== 'function') {
    await reply(text);
    return { sentText: true, sentImage: false, sentAudio: false };
  }

  let sentImage = false;
  let sentAudio = false;
  const quotedOpts = raw ? { quoted: raw } : {};

  if (img) {
    const imgBuf = fs.readFileSync(img.path);
    if (text.length <= 1000) {
      await sock.sendMessage(chatJid, { image: imgBuf, caption: text }, quotedOpts);
      sentImage = true;
    } else {
      const promoCaption = `MEBIUS • ${getMenuPromoLine()}`;
      await sock.sendMessage(chatJid, { image: imgBuf, caption: promoCaption }, quotedOpts);
      sentImage = true;
      await reply(text);
    }
  } else {
    await reply(text);
  }

  if (aud) {
    try {
      const audBuf = fs.readFileSync(aud.path);
      await sock.sendMessage(
        chatJid,
        {
          audio: audBuf,
          mimetype: aud.mime || 'audio/ogg; codecs=opus',
          ptt: Boolean(cfg.audioPtt),
        },
        quotedOpts
      );
      sentAudio = true;
    } catch (err) {
      logger.warn('media', 'menu_audio_send_failed', err.message);
    }
  }

  return { sentText: true, sentImage, sentAudio };
}
