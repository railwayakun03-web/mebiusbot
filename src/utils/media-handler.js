import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import sharp from 'sharp';
import webp from 'node-webpmux';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { config, ensureDirectories } from '../config.js';
import { mediaQueue } from './media-queue.js';
import { escapeXml } from './helpers.js';

const execFileAsync = promisify(execFile);

ensureDirectories();

let resolvedFfmpeg = null;
let resolvedFfprobe = null;

function findBinary(name, staticFallback) {
  const pathDirs = (process.env.PATH || '').split(path.delimiter);
  for (const dir of pathDirs) {
    const candidate = path.join(dir, name);
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      }
    } catch {
      // continue
    }
  }
  if (staticFallback && fs.existsSync(staticFallback)) {
    return staticFallback;
  }
  return null;
}

export function getFfmpegPath() {
  if (!resolvedFfmpeg) {
    resolvedFfmpeg = findBinary('ffmpeg', ffmpegStatic);
  }
  return resolvedFfmpeg;
}

export function getFfprobePath() {
  if (!resolvedFfprobe) {
    resolvedFfprobe = findBinary('ffprobe', ffprobeStatic?.path);
  }
  return resolvedFfprobe;
}

export function getMediaCapabilities() {
  return {
    sharp: sharp.versions?.sharp || 'installed',
    ffmpeg: getFfmpegPath(),
    ffprobe: getFfprobePath(),
    webpmux: Boolean(webp?.Image),
    tempPath: config.tempPath,
    maxUploadMb: config.maxUploadSizeMb,
  };
}

export function makeTempFile(ext = '.bin') {
  const cleanExt = ext.startsWith('.') ? ext : `.${ext}`;
  const id = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  return path.join(config.tempPath, `mebius-${id}${cleanExt}`);
}

export function cleanupFiles(...files) {
  for (const f of files) {
    if (!f) continue;
    try {
      if (fs.existsSync(f)) {
        fs.rmSync(f, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function cleanupStaleTempFiles(maxAgeMs = 30 * 60 * 1000) {
  try {
    const now = Date.now();
    for (const entry of fs.readdirSync(config.tempPath)) {
      const full = path.join(config.tempPath, entry);
      const stat = fs.statSync(full);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.rmSync(full, { recursive: true, force: true });
      }
    }
  } catch {
    // Non-fatal
  }
}

export function assertBufferSize(buf, maxMb = config.maxUploadSizeMb) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    throw new Error('File media kosong atau tidak ditemukan.');
  }
  const maxBytes = maxMb * 1024 * 1024;
  if (buf.length > maxBytes) {
    throw new Error(`Ukuran file (${(buf.length / 1048576).toFixed(2)} MB) melebihi batas maksimal ${maxMb} MB.`);
  }
}

export async function runFfmpeg(args, { timeoutMs = config.mediaTimeoutMs } = {}) {
  const bin = getFfmpegPath();
  if (!bin) throw new Error('FFmpeg tidak tersedia di sistem.');
  return execFileAsync(bin, ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
  });
}

export async function runFfprobe(filePath) {
  const bin = getFfprobePath();
  if (!bin) throw new Error('FFprobe tidak tersedia di sistem.');
  const { stdout } = await execFileAsync(
    bin,
    ['-v', 'error', '-show_format', '-show_streams', '-print_format', 'json', filePath],
    { timeout: 15000, maxBuffer: 5 * 1024 * 1024 }
  );
  return JSON.parse(stdout || '{}');
}

export async function withTempFiles(fn) {
  const tracked = [];
  const track = (ext) => {
    const p = makeTempFile(ext);
    tracked.push(p);
    return p;
  };
  try {
    return await fn(track);
  } finally {
    cleanupFiles(...tracked);
  }
}

export function buildStickerExifBuffer({ packname = 'MEBIUS Bot', author = 'BimzOfficial', emojis = ['✨'] } = {}) {
  const json = {
    'sticker-pack-id': `mebius-${crypto.randomBytes(6).toString('hex')}`,
    'sticker-pack-name': String(packname).slice(0, 64),
    'sticker-pack-publisher': String(author).slice(0, 64),
    emojis: Array.isArray(emojis) ? emojis : ['✨'],
  };
  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  const jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const exif = Buffer.concat([exifAttr, jsonBuf]);
  exif.writeUIntLE(jsonBuf.length, 14, 4);
  return exif;
}

export async function setWebpExif(webpBuffer, meta = {}) {
  const img = new webp.Image();
  await img.load(webpBuffer);
  img.exif = buildStickerExifBuffer(meta);
  return img.save(null);
}

export async function readStickerMetadata(webpBuffer) {
  assertBufferSize(webpBuffer);
  const sharpMeta = await sharp(webpBuffer, { animated: true }).metadata();
  let exifJson = null;
  try {
    const img = new webp.Image();
    await img.load(webpBuffer);
    if (img.exif && img.exif.length > 22) {
      const text = img.exif.subarray(22).toString('utf8').replace(/\0+$/, '');
      exifJson = JSON.parse(text);
    }
  } catch {
    exifJson = null;
  }
  return {
    format: sharpMeta.format,
    width: sharpMeta.width,
    height: sharpMeta.pageHeight || sharpMeta.height,
    pages: sharpMeta.pages || 1,
    animated: (sharpMeta.pages || 1) > 1,
    hasAlpha: Boolean(sharpMeta.hasAlpha),
    sizeBytes: webpBuffer.length,
    packname: exifJson?.['sticker-pack-name'] || null,
    author: exifJson?.['sticker-pack-publisher'] || null,
    packId: exifJson?.['sticker-pack-id'] || null,
    emojis: exifJson?.emojis || [],
  };
}

export async function imageToSticker(inputBuffer, { packname = 'MEBIUS Bot', author = 'BimzOfficial', circle = false, watermark = '', cropSquare = false } = {}) {
  assertBufferSize(inputBuffer);
  return mediaQueue.enqueue('image-to-sticker', async () => {
    let pipeline = sharp(inputBuffer, { failOn: 'error' })
      .rotate()
      .resize(512, 512, {
        fit: cropSquare || circle ? 'cover' : 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      });

    const overlays = [];
    if (circle) {
      const circleSvg = Buffer.from(
        `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><circle cx="256" cy="256" r="248" fill="#fff"/></svg>`
      );
      const basePng = await pipeline.png().toBuffer();
      pipeline = sharp(basePng).composite([{ input: circleSvg, blend: 'dest-in' }]);
    }

    if (watermark) {
      const safeWm = escapeXml(String(watermark).slice(0, 40));
      const wmSvg = Buffer.from(
        `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
          <rect x="24" y="428" width="464" height="60" rx="16" fill="rgba(17,24,39,0.72)" stroke="#e11d48" stroke-width="3"/>
          <text x="256" y="467" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="700" fill="#ffffff" text-anchor="middle">${safeWm}</text>
        </svg>`
      );
      overlays.push({ input: wmSvg, top: 0, left: 0 });
    }

    if (overlays.length > 0) {
      pipeline = pipeline.composite(overlays);
    }

    const webpBuf = await pipeline.webp({ quality: 82, effort: 4 }).toBuffer();
    return setWebpExif(webpBuf, { packname, author });
  });
}

export async function videoToAnimatedSticker(inputBuffer, { packname = 'MEBIUS Bot', author = 'BimzOfficial', ext = '.mp4', maxSeconds = 8 } = {}) {
  assertBufferSize(inputBuffer);
  return mediaQueue.enqueue('video-to-sticker', async () =>
    withTempFiles(async (track) => {
      const inFile = track(ext);
      const outFile = track('.webp');
      fs.writeFileSync(inFile, inputBuffer);
      await runFfmpeg([
        '-i', inFile,
        '-t', String(maxSeconds),
        '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,fps=12,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000',
        '-vcodec', 'libwebp',
        '-lossless', '0',
        '-compression_level', '4',
        '-q:v', '60',
        '-loop', '0',
        '-preset', 'default',
        '-an',
        '-vsync', '0',
        outFile,
      ]);
      const buf = fs.readFileSync(outFile);
      return setWebpExif(buf, { packname, author });
    })
  );
}

export async function animatedStickerToVideo(webpBuffer) {
  assertBufferSize(webpBuffer);
  return mediaQueue.enqueue('sticker-to-video', async () =>
    withTempFiles(async (track) => {
      const meta = await sharp(webpBuffer, { animated: true }).metadata();
      const pages = meta.pages || 1;
      if (pages <= 1) {
        throw new Error('Sticker bersifat statis (1 frame). Gunakan .toimg untuk mengubahnya menjadi gambar.');
      }
      const frameDir = makeTempFile('').replace(/\.bin$/, '');
      fs.mkdirSync(frameDir, { recursive: true });
      try {
        const w = meta.width || 512;
        const h = meta.pageHeight || meta.height || 512;
        const maxFrames = Math.min(pages, 120);
        const delays = Array.isArray(meta.delay) && meta.delay.length > 0 ? meta.delay : [80];
        const avgDelayMs = Math.max(25, delays.reduce((a, b) => a + (b || 80), 0) / delays.length);
        const fps = Math.max(4, Math.min(30, Math.round(1000 / avgDelayMs)));

        for (let i = 0; i < maxFrames; i++) {
          const framePath = path.join(frameDir, `frame_${String(i).padStart(4, '0')}.png`);
          await sharp(webpBuffer, { page: i })
            .resize(w % 2 === 0 ? w : w - 1, h % 2 === 0 ? h : h - 1, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
            .flatten({ background: '#ffffff' })
            .png()
            .toFile(framePath);
        }

        const outFile = track('.mp4');
        await runFfmpeg([
          '-framerate', String(fps),
          '-i', path.join(frameDir, 'frame_%04d.png'),
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-movflags', '+faststart',
          outFile,
        ]);
        return fs.readFileSync(outFile);
      } finally {
        cleanupFiles(frameDir);
      }
    })
  );
}

export async function processAudioBuffer(inputBuffer, { ext = '.mp3', ffmpegArgs = [], outputExt = '.mp3' } = {}) {
  assertBufferSize(inputBuffer);
  return mediaQueue.enqueue(`audio-${outputExt}`, async () =>
    withTempFiles(async (track) => {
      const inFile = track(ext);
      const outFile = track(outputExt);
      fs.writeFileSync(inFile, inputBuffer);
      await runFfmpeg(['-i', inFile, ...ffmpegArgs, outFile]);
      return fs.readFileSync(outFile);
    })
  );
}

export async function probeMediaBuffer(inputBuffer, ext = '.bin') {
  assertBufferSize(inputBuffer);
  return withTempFiles(async (track) => {
    const inFile = track(ext);
    fs.writeFileSync(inFile, inputBuffer);
    return runFfprobe(inFile);
  });
}

export async function processVideoBuffer(inputBuffer, { ext = '.mp4', ffmpegArgs = [], outputExt = '.mp4', prefixArgs = [] } = {}) {
  assertBufferSize(inputBuffer);
  return mediaQueue.enqueue(`video-${outputExt}`, async () =>
    withTempFiles(async (track) => {
      const inFile = track(ext);
      const outFile = track(outputExt);
      fs.writeFileSync(inFile, inputBuffer);
      await runFfmpeg([...prefixArgs, '-i', inFile, ...ffmpegArgs, outFile]);
      return fs.readFileSync(outFile);
    })
  );
}

export async function mergeTwoVideos(bufA, bufB, { extA = '.mp4', extB = '.mp4' } = {}) {
  assertBufferSize(bufA);
  assertBufferSize(bufB);
  return mediaQueue.enqueue('merge-video', async () =>
    withTempFiles(async (track) => {
      const fileA = track(extA);
      const fileB = track(extB);
      const normA = track('.mp4');
      const normB = track('.mp4');
      const listFile = track('.txt');
      const outFile = track('.mp4');
      fs.writeFileSync(fileA, bufA);
      fs.writeFileSync(fileB, bufB);

      const normalize = async (src, dst) => {
        const probe = await runFfprobe(src);
        const hasAudio = (probe.streams || []).some((s) => s.codec_type === 'audio');
        const args = ['-i', src];
        if (!hasAudio) {
          args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
        }
        args.push(
          '-vf', 'scale=640:360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p',
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
          '-c:a', 'aac', '-ar', '44100', '-ac', '2',
          '-shortest', '-movflags', '+faststart', dst
        );
        await runFfmpeg(args);
      };

      await normalize(fileA, normA);
      await normalize(fileB, normB);
      fs.writeFileSync(listFile, `file '${normA.replace(/'/g, "'\\''")}'\nfile '${normB.replace(/'/g, "'\\''")}'\n`);
      await runFfmpeg(['-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', outFile]);
      return fs.readFileSync(outFile);
    })
  );
}

export async function renderTebakGambarCard({ title = 'TEBAK GAMBAR', clue = '', hint = '', round = 1, badge = 'MEBIUS GAME' }) {
  const safeClue = escapeXml(clue);
  const safeHint = escapeXml(hint);
  const safeTitle = escapeXml(title);
  const safeBadge = escapeXml(badge);
  const lines = [];
  const words = safeClue.split(' ');
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 26) {
      lines.push(line.trim());
      line = w;
    } else {
      line += ' ' + w;
    }
  }
  if (line.trim()) lines.push(line.trim());

  const tspans = lines
    .slice(0, 4)
    .map((l, idx) => `<tspan x="400" dy="${idx === 0 ? 0 : 48}">${l}</tspan>`)
    .join('');

  const svg = `<svg width="800" height="460" viewBox="0 0 800 460" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#fff1f2"/>
      </linearGradient>
      <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#dc2626"/>
        <stop offset="100%" stop-color="#ef4444"/>
      </linearGradient>
    </defs>
    <rect width="800" height="460" rx="28" fill="url(#bg)"/>
    <circle cx="740" cy="70" r="140" fill="#fee2e2" opacity="0.65"/>
    <circle cx="60" cy="410" r="110" fill="#fecaca" opacity="0.45"/>
    <rect x="28" y="28" width="744" height="404" rx="22" fill="none" stroke="#dc2626" stroke-width="3" opacity="0.25"/>
    <rect x="48" y="48" width="180" height="36" rx="18" fill="url(#bar)"/>
    <text x="138" y="72" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" fill="#ffffff" text-anchor="middle">${safeBadge}</text>
    <text x="750" y="73" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="700" fill="#dc2626" text-anchor="end">#${round}</text>
    <text x="400" y="138" font-family="DejaVu Sans, Arial, sans-serif" font-size="32" font-weight="800" fill="#111827" text-anchor="middle">${safeTitle}</text>
    <rect x="64" y="168" width="672" height="170" rx="20" fill="#ffffff" stroke="#fecdd3" stroke-width="2"/>
    <text x="400" y="${250 - (lines.length - 1) * 18}" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="700" fill="#b91c1c" text-anchor="middle">${tspans}</text>
    <text x="400" y="388" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="600" fill="#4b5563" text-anchor="middle">Petunjuk: ${safeHint}</text>
    <text x="400" y="418" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" fill="#9ca3af" text-anchor="middle">Balas pesan ini dengan jawabanmu • Ketik .tebakgambar menyerah untuk menyerah</text>
  </svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

export function buildAtempoChain(speed) {
  const s = Number(speed);
  if (!Number.isFinite(s) || s <= 0) return 'atempo=1.0';
  const filters = [];
  let rem = s;
  while (rem > 2.0) {
    filters.push('atempo=2.0');
    rem /= 2.0;
  }
  while (rem < 0.5) {
    filters.push('atempo=0.5');
    rem /= 0.5;
  }
  filters.push(`atempo=${rem.toFixed(4)}`);
  return filters.join(',');
}

/**
 * Generates a real Brat-style WhatsApp sticker:
 * Pure white background, centered bold black text, auto-wrapped & auto-sized, zero watermark, 512x512 WebP.
 */
export async function generateBratSticker(rawText) {
  const cleaned = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 260);
  if (!cleaned) {
    throw new Error('Teks untuk stiker Brat tidak boleh kosong.');
  }

  // Dynamic wrapping + width-safe font scaling inside 512x512 (40px horizontal margin)
  const len = cleaned.length;
  let fontSize = 72;
  let maxCharsPerLine = 12;
  if (len > 140) { fontSize = 34; maxCharsPerLine = 26; }
  else if (len > 90) { fontSize = 40; maxCharsPerLine = 21; }
  else if (len > 55) { fontSize = 48; maxCharsPerLine = 17; }
  else if (len > 28) { fontSize = 58; maxCharsPerLine = 14; }
  else if (len > 12) { fontSize = 64; maxCharsPerLine = 12; }

  const words = cleaned.split(' ');
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      if (w.length > maxCharsPerLine) {
        for (let i = 0; i < w.length; i += maxCharsPerLine) {
          lines.push(w.slice(i, i + maxCharsPerLine));
        }
      } else {
        current = w;
      }
    } else if ((current + ' ' + w).length <= maxCharsPerLine) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w.length > maxCharsPerLine ? w.slice(0, maxCharsPerLine) : w;
    }
  }
  if (current) lines.push(current);

  const visibleLines = lines.slice(0, 9);
  const longestLine = Math.max(1, ...visibleLines.map((l) => l.length));
  // Clamp fontSize strictly against bold DejaVu Sans worst-case glyph width (~0.72em/char) + height
  const maxByWidth = Math.floor(428 / (longestLine * 0.72));
  const maxByHeight = Math.floor(428 / (visibleLines.length * 1.22));
  fontSize = Math.max(18, Math.min(fontSize, maxByWidth, maxByHeight));

  const lineHeight = Math.round(fontSize * 1.22);
  const totalHeight = visibleLines.length * lineHeight;
  const startY = Math.round((512 - totalHeight) / 2 + fontSize * 0.88);

  // Subtle blur filter? No — keep razor crisp pure white #FFFFFF bg and bold black #000000 text per spec!
  const tspans = visibleLines
    .map((ln, idx) => `<text x="256" y="${startY + idx * lineHeight}" font-family="DejaVu Sans, Nimbus Sans, Noto Sans CJK TC, Arial, sans-serif" font-size="${fontSize}" font-weight="700" fill="#000000" text-anchor="middle">${escapeXml(ln)}</text>`)
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" fill="#FFFFFF"/>
  ${tspans}
</svg>`;

  const webpBuffer = await mediaQueue.enqueue('brat_sticker', () =>
    sharp(Buffer.from(svg), { density: 144 })
      .resize(512, 512, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .webp({ quality: 90, effort: 4 })
      .toBuffer()
  );

  return webpBuffer;
}

