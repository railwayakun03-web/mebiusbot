import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { config } from '../config.js';
import { validateSafeHttpUrl } from '../utils/url-safety.js';
import { makeTempFile, cleanupFiles } from '../utils/media-handler.js';
import ffmpegStatic from 'ffmpeg-static';
import { logger } from '../utils/logger.js';

const execFileAsync = promisify(execFile);

let cachedBin = undefined;

/**
 * Finds built-in yt-dlp binary (installed inside Docker image at /usr/local/bin/yt-dlp,
 * system PATH, or YTDLP_PATH env). Returns null if unavailable.
 */
export function resolveYtDlpBinary() {
  if (cachedBin !== undefined && (!cachedBin || fs.existsSync(cachedBin))) {
    return cachedBin;
  }
  const candidates = [
    config.providers.ytdlpPath,
    '/usr/local/bin/yt-dlp',
    '/usr/bin/yt-dlp',
  ].filter(Boolean);

  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) {
        cachedBin = c;
        return cachedBin;
      }
    } catch { /* ignore */ }
  }
  return null;
}

export async function isYtDlpAvailable() {
  const found = resolveYtDlpBinary();
  if (found) return found;
  try {
    const { stdout } = await execFileAsync('which', ['yt-dlp'], { timeout: 3000 });
    const bin = stdout.trim();
    if (bin && fs.existsSync(bin)) {
      cachedBin = bin;
      return bin;
    }
  } catch { /* not installed on PATH */ }
  cachedBin = null;
  return null;
}

/**
 * Built-in zero-config media downloader using standalone yt-dlp + bundled ffmpeg.
 * Supports YouTube, TikTok, Instagram, Facebook, X/Twitter, Pinterest, SoundCloud, Reddit, Vimeo, etc.
 * Zero external API keys or second Railway service required.
 */
export async function downloadWithYtDlp(targetUrl, { audioOnly = false } = {}) {
  const check = await validateSafeHttpUrl(targetUrl);
  if (!check.valid) throw new Error(check.reason);

  const bin = await isYtDlpAvailable();
  if (!bin) {
    const err = new Error('Binary yt-dlp bawaan tidak ditemukan di runtime ini (otomatis terpasang di Docker Railway).');
    err.code = 'YTDLP_UNAVAILABLE';
    throw err;
  }

  const maxMb = config.maxDownloadSizeMb || 40;
  const outBase = makeTempFile('').replace(/\.[^.]+$/, '');
  const outTemplate = `${outBase}.%(ext)s`;
  const expectedExt = audioOnly ? 'mp3' : 'mp4';
  const ffmpegDir = fs.existsSync('/usr/bin/ffmpeg')
    ? '/usr/bin'
    : (ffmpegStatic ? path.dirname(ffmpegStatic) : '');

  const args = [
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--no-exec',
    '--restrict-filenames',
    '--max-filesize', `${maxMb}M`,
    '--socket-timeout', '15',
    '--retries', '2',
    ...(ffmpegDir ? ['--ffmpeg-location', ffmpegDir] : []),
    '-o', outTemplate,
  ];

  if (audioOnly) {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', '128K');
  } else {
    args.push(
      '-f', 'bv*[ext=mp4][height<=720]+ba[ext=m4a]/b[ext=mp4][height<=720]/b[height<=720]/b',
      '--merge-output-format', 'mp4'
    );
  }

  // Terminate option parsing before user-supplied URL (prevents flag injection)
  args.push('--', check.url.toString());

  let foundFile = '';
  try {
    await execFileAsync(bin, args, {
      timeout: Math.max(config.downloadTimeoutMs || 35000, 45000),
      maxBuffer: 2 * 1024 * 1024,
    });

    const dir = path.dirname(outBase);
    const prefix = path.basename(outBase) + '.';
    const match = fs.readdirSync(dir).find((f) => f.startsWith(prefix) && !f.endsWith('.part'));
    if (!match) {
      throw new Error('yt-dlp selesai tetapi file output tidak ditemukan (mungkin ukuran melebihi batas atau DRM/privat).');
    }
    foundFile = path.join(dir, match);
    const stat = fs.statSync(foundFile);
    if (!stat.size) throw new Error('File hasil yt-dlp kosong.');
    if (stat.size > maxMb * 1024 * 1024) throw new Error(`Ukuran media melebihi batas ${maxMb} MB.`);

    const buffer = fs.readFileSync(foundFile);
    const ext = path.extname(foundFile).toLowerCase().replace('.', '') || expectedExt;
    const mime = audioOnly || ['mp3', 'm4a', 'opus', 'ogg'].includes(ext)
      ? (ext === 'mp3' ? 'audio/mpeg' : `audio/${ext}`)
      : (ext === 'webm' ? 'video/webm' : 'video/mp4');

    logger.info('downloader', 'ytdlp_success', `yt-dlp downloaded ${stat.size} B (${mime})`);
    return {
      buffer,
      mime,
      sizeBytes: stat.size,
      filename: `media.${ext}`,
      title: 'Downloaded Media',
      provider: 'Built-in yt-dlp',
    };
  } finally {
    if (foundFile) cleanupFiles(foundFile);
    // Clean any leftover .part/.temp files matching outBase
    try {
      const dir = path.dirname(outBase);
      const prefix = path.basename(outBase) + '.';
      for (const f of fs.readdirSync(dir)) {
        if (f.startsWith(prefix)) cleanupFiles(path.join(dir, f));
      }
    } catch { /* ignore */ }
  }
}
