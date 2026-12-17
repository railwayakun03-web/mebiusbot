import { providersRepo } from '../database/repositories.js';
import { config } from '../config.js';
import { validateSafeHttpUrl, safeFetch, readBodyWithLimit, detectMagicMime } from '../utils/url-safety.js';
import { formatBytes } from '../utils/helpers.js';
import {
  bimzDownloadTikTok,
  yanzDownloadAio,
  yanzDownloadTikTok,
  yanzDownloadInstagram,
  yanzDownloadFacebook,
  yanzDownloadTwitter,
  yanzDownloadPinterest,
  yanzDownloadMediafire,
  yanzDownloadGdrive,
  yanzDownloadGithub,
  yanzDownloadSpotify,
  yanzDownloadSpotifyAudioBuffer,
  yanzDownloadYouTube,
  yanzBypassSfl,
} from './external-apis.js';
import {
  getCobaltConfig,
  downloadWithCobalt,
  fetchFromCobaltResult,
} from './cobalt-service.js';
import { downloadWithYtDlp, isYtDlpAvailable } from './ytdlp-service.js';
import { ensureWhatsAppPlayableMp4 } from '../utils/video-compat.js';

export { downloadWithCobalt, downloadWithYtDlp, isYtDlpAvailable };

function isVideoMime(mime = '') {
  return String(mime || '').toLowerCase().startsWith('video/');
}

async function finalizeVideoIfNeeded(mediaObj) {
  if (!mediaObj || !Buffer.isBuffer(mediaObj.buffer) || !isVideoMime(mediaObj.mime)) {
    return mediaObj;
  }
  try {
    const fixed = await ensureWhatsAppPlayableMp4(mediaObj.buffer);
    return {
      ...mediaObj,
      buffer: fixed.buffer,
      mime: 'video/mp4',
      sizeBytes: fixed.sizeBytes,
      seconds: fixed.seconds || mediaObj.duration || 0,
      width: fixed.width || 0,
      height: fixed.height || 0,
      mp4Mode: fixed.mode,
    };
  } catch (err) {
    // Return original buffer if FFmpeg transcoding unexpectedly fails (never crash valid download)
    return mediaObj;
  }
}

export function extractFirstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>'"]+/i);
  return m ? m[0] : '';
}

export async function fetchMediaBufferChecked(mediaUrl, allowedMimePrefixes = ['video/', 'audio/', 'image/']) {
  const { response, finalUrl } = await safeFetch(mediaUrl, {
    timeoutMs: config.downloadTimeoutMs,
    maxBytes: config.maxDownloadSizeMb * 1024 * 1024,
  });
  if (!response.ok) {
    throw new Error(`Gagal mengunduh media (HTTP ${response.status}).`);
  }
  const headerMime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const buffer = await readBodyWithLimit(response, config.maxDownloadSizeMb * 1024 * 1024);
  const magicMime = detectMagicMime(buffer);
  const resolvedMime = magicMime || headerMime || 'application/octet-stream';

  const allowed = allowedMimePrefixes.some((p) => resolvedMime.startsWith(p));
  if (!allowed) {
    throw new Error(`Format media tidak didukung atau akses dibatasi (${resolvedMime}).`);
  }
  const base = { buffer, mime: resolvedMime, sizeBytes: buffer.length, finalUrl };
  return isVideoMime(resolvedMime) ? finalizeVideoIfNeeded(base) : base;
}

export async function fetchFileBufferChecked(fileUrl) {
  const { response, finalUrl } = await safeFetch(fileUrl, {
    timeoutMs: Math.max(config.downloadTimeoutMs, 30000),
    maxBytes: config.maxDownloadSizeMb * 1024 * 1024,
  });
  if (!response.ok) {
    throw new Error(`Gagal mengunduh berkas (HTTP ${response.status}).`);
  }
  const headerMime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const buffer = await readBodyWithLimit(response, config.maxDownloadSizeMb * 1024 * 1024);
  const magicMime = detectMagicMime(buffer);
  const resolvedMime = magicMime || headerMime || 'application/octet-stream';
  const base = { buffer, mime: resolvedMime, sizeBytes: buffer.length, finalUrl };
  return isVideoMime(resolvedMime) ? finalizeVideoIfNeeded(base) : base;
}

async function tryYanzMultiResult(yResult, { audioOnly = false } = {}) {
  if (!yResult) return null;
  // Photo slide / carousel handling
  if (!audioOnly && yResult.type === 'image' && yResult.images?.length > 1) {
    const first = await fetchMediaBufferChecked(yResult.images[0], ['image/', 'video/']);
    return {
      ...first,
      extraImages: yResult.images.slice(1, 5),
      title: yResult.title,
      author: yResult.author,
      duration: yResult.duration,
      provider: yResult.provider,
    };
  }
  if (!yResult.mediaUrl) return null;
  const allowed = audioOnly ? ['audio/', 'video/'] : ['video/', 'image/', 'audio/'];
  const media = await fetchMediaBufferChecked(yResult.mediaUrl, allowed);
  return {
    ...media,
    title: yResult.title,
    author: yResult.author,
    duration: yResult.duration,
    provider: yResult.provider,
  };
}

export async function downloadTikTok(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com)/i.test(check.url.hostname)) {
    throw new Error('URL bukan tautan TikTok yang valid.');
  }

  // 1. Primary: yanz.api /api/downloader/tiktok (verified live 200 — no-WM video, audio & slide!)
  try {
    const y = await yanzDownloadTikTok(url);
    const out = await tryYanzMultiResult(y);
    if (out) return out;
  } catch { /* fall through */ }

  // 2. Fallback: RESTAPIBIMZ v2 (verified live 200)
  try {
    const b = await bimzDownloadTikTok(url);
    if (b?.videoUrl) {
      const media = await fetchMediaBufferChecked(b.videoUrl, ['video/']);
      return { ...media, title: b.title, author: b.author, duration: b.duration, provider: b.provider };
    }
  } catch { /* fall through */ }

  // 3. Fallback: TikWM public API
  const provider = providersRepo.getResolved('tikwm');
  const apiUrl = (provider?.endpoint_url || config.providers.tikwmApiUrl || 'https://www.tikwm.com/api/').replace(/\/+$/, '');
  if (provider?.enabled !== false) {
    try {
      const res = await fetch(`${apiUrl}/?url=${encodeURIComponent(url)}&hd=1`, {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/3.4' },
        signal: AbortSignal.timeout(config.downloadTimeoutMs),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.code === 0 && data?.data) {
        const videoUrl = data.data.play || data.data.wmplay || data.data.hdplay;
        if (videoUrl) {
          const media = await fetchMediaBufferChecked(videoUrl, ['video/']);
          providersRepo.update('tikwm', { last_status: 'ok' });
          return {
            ...media,
            title: data.data.title || 'TikTok Video',
            author: data.data.author?.nickname || data.data.author?.unique_id || 'Unknown',
            duration: data.data.duration || 0,
            provider: 'TikWM API',
          };
        }
      }
      providersRepo.update('tikwm', { last_status: 'error' });
    } catch { /* fall through */ }
  }

  // 4. Fallback: yanz.api AIO
  try {
    const y = await yanzDownloadAio(url);
    const out = await tryYanzMultiResult(y);
    if (out) return out;
  } catch { /* fall through */ }

  // 5. Fallback: Cobalt v11 (tunnel/redirect/picker)
  if (getCobaltConfig()) {
    const c = await downloadWithCobalt(url);
    const media = await fetchFromCobaltResult(c, fetchMediaBufferChecked, ['video/', 'image/']);
    return { ...media, extraImages: c.extraImages || [], title: 'TikTok Media', author: 'Unknown', provider: `Cobalt v11 (${c.status})` };
  }
  // 6. Built-in zero-config yt-dlp fallback (bundled directly in MEBIUS Docker image!)
  try {
    return await finalizeVideoIfNeeded(await downloadWithYtDlp(url, { audioOnly: false }));
  } catch { /* fall through */ }
  throw new Error('Semua provider TikTok gagal atau video bersifat privat/dibatasi.');
}

export async function downloadInstagram(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(instagram\.com|instagr\.am)/i.test(check.url.hostname)) {
    throw new Error('URL bukan tautan Instagram yang valid.');
  }

  let lastErr = '';
  // 1. Dedicated yanz.api /api/downloader/instagram
  try {
    const y = await yanzDownloadInstagram(url);
    const out = await tryYanzMultiResult(y);
    if (out) return out;
  } catch (e) { lastErr = e.message; }

  // 2. Fallback yanz.api AIO
  try {
    const y = await yanzDownloadAio(url);
    const out = await tryYanzMultiResult(y);
    if (out) return out;
  } catch (e) { if (!lastErr) lastErr = e.message; }

  // 3. Fallback Cobalt / Custom
  return downloadPlatformViaProvider('Instagram', /(instagram\.com|instagr\.am)/i, url, { lastErr });
}

export async function downloadFacebook(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(facebook\.com|fb\.watch|fb\.com)/i.test(check.url.hostname)) {
    throw new Error('URL bukan tautan Facebook yang valid.');
  }

  let lastErr = '';
  // 1. Dedicated yanz.api /api/downloader/facebook (verified live 200 — HD & SD!)
  try {
    const y = await yanzDownloadFacebook(url);
    const candidate = y?.videoHdUrl || y?.mediaUrl || y?.videoSdUrl;
    if (candidate) {
      const media = await fetchMediaBufferChecked(candidate, ['video/', 'image/']);
      return { ...media, title: y.title || 'Facebook Video', provider: y.provider };
    }
  } catch (e) { lastErr = e.message; }

  // 2. Fallback yanz.api AIO
  try {
    const y = await yanzDownloadAio(url);
    const out = await tryYanzMultiResult(y);
    if (out) return out;
  } catch (e) { if (!lastErr) lastErr = e.message; }

  // 3. Fallback Cobalt / Custom
  return downloadPlatformViaProvider('Facebook', /(facebook\.com|fb\.watch|fb\.com)/i, url, { lastErr });
}

export async function downloadTwitterX(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(twitter\.com|x\.com|t\.co)/i.test(check.url.hostname)) {
    throw new Error('URL bukan tautan X / Twitter yang valid.');
  }

  // 1. Try FxTwitter public API first (fast & reliable for public tweets)
  const match = check.url.pathname.match(/\/([^/]+)\/status\/(\d+)/i);
  if (match) {
    try {
      const [, user, id] = match;
      const provider = providersRepo.getResolved('fxtwitter');
      const base = (provider?.endpoint_url || 'https://api.fxtwitter.com').replace(/\/+$/, '');
      const res = await fetch(`${base}/${encodeURIComponent(user)}/status/${id}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/3.4' },
        signal: AbortSignal.timeout(config.downloadTimeoutMs),
      });
      const data = await res.json().catch(() => ({}));
      const mediaItems = data?.tweet?.media?.all || data?.tweet?.media?.videos || data?.tweet?.media?.photos || [];
      if (res.ok && data?.code === 200 && mediaItems.length) {
        const downloaded = await fetchMediaBufferChecked(mediaItems[0].url, ['video/', 'image/']);
        providersRepo.update('fxtwitter', { last_status: 'ok' });
        return {
          ...downloaded,
          title: (data.tweet.text || '').slice(0, 140),
          author: `${data.tweet.author?.name || user} (@${data.tweet.author?.screen_name || user})`,
          mediaCount: mediaItems.length,
          provider: 'FxTwitter API',
        };
      }
      providersRepo.update('fxtwitter', { last_status: 'error' });
    } catch { /* fall through */ }
  }

  // 2. Fallback: dedicated yanz.api /api/downloader/twitter
  try {
    const y = await yanzDownloadTwitter(url);
    const out = await tryYanzMultiResult(y);
    if (out) return out;
  } catch { /* fall through */ }

  // 3. Fallback: yanz.api AIO
  try {
    const y = await yanzDownloadAio(url);
    const out = await tryYanzMultiResult(y);
    if (out) return out;
  } catch { /* fall through */ }

  throw new Error('Tweet tidak dapat diakses, tidak mengandung media, atau bersifat privat.');
}

export async function downloadPinterest(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(pinterest\.|pin\.it)/i.test(check.url.hostname)) {
    throw new Error('URL bukan tautan Pinterest yang valid.');
  }

  // 1. Dedicated yanz.api /api/downloader/pinterest (verified live 200 — supports pin.it, video & original image!)
  try {
    const y = await yanzDownloadPinterest(url);
    const candidate = y?.type === 'video' ? (y.videoHdUrl || y.mediaUrl) : (y?.imageUrl || y?.mediaUrl);
    if (candidate) {
      const downloaded = await fetchMediaBufferChecked(candidate, ['video/', 'image/']);
      return { ...downloaded, title: y.title || '', provider: y.provider };
    }
  } catch { /* fall through */ }

  // 2. Fallback: Pinterest OpenGraph scraper
  try {
    const { response } = await safeFetch(url, {
      timeoutMs: config.downloadTimeoutMs,
      maxBytes: 4 * 1024 * 1024,
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    if (response.ok) {
      const html = (await readBodyWithLimit(response, 4 * 1024 * 1024)).toString('utf8');
      const videoMatch = html.match(/"contentUrl"\s*:\s*"(https:[^"]+\.mp4[^"]*)"/i) || html.match(/property="og:video(?::url)?"\s+content="(https:[^"]+)"/i);
      const imgMatch = html.match(propertyOgImageRegex()) || html.match(/"image"\s*:\s*"(https:\/\/i\.pinimg\.com[^"]+)"/i);
      const mediaUrl = (videoMatch?.[1] || imgMatch?.[1] || '').replace(/\\u002F/g, '/').replace(/&amp;/g, '&');
      if (mediaUrl && !/pinimg\.com\/.*default/i.test(mediaUrl)) {
        const downloaded = await fetchMediaBufferChecked(mediaUrl, ['video/', 'image/']);
        return { ...downloaded, provider: 'Pinterest OpenGraph' };
      }
    }
  } catch { /* fall through */ }

  // 3. Fallback: yanz.api AIO
  try {
    const y = await yanzDownloadAio(url);
    const out = await tryYanzMultiResult(y);
    if (out) return out;
  } catch { /* fall through */ }

  throw new Error('Media Pinterest tidak ditemukan atau memerlukan login.');
}

function propertyOgImageRegex() {
  return /property="og:image"\s+content="(https:[^"]+)"/i;
}

export async function downloadMediafire(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/mediafire\.com/i.test(check.url.hostname)) throw new Error('URL bukan tautan MediaFire yang valid.');
  let info = null;
  try {
    info = await yanzDownloadMediafire(url);
  } catch {
    info = await yanzDownloadAio(url);
  }
  if (!info?.downloadUrl && !info?.mediaUrl) throw new Error('Tautan unduh langsung MediaFire tidak ditemukan.');
  const file = await fetchFileBufferChecked(info.downloadUrl || info.mediaUrl);
  return {
    ...file,
    kind: 'document',
    filename: info.filename || 'mediafire-file',
    title: info.title || info.filename || 'MediaFire File',
    sizeLabel: info.size || formatBytes(file.sizeBytes),
    provider: info.provider,
  };
}

export async function downloadGdrive(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(drive\.google\.com|docs\.google\.com)/i.test(check.url.hostname)) throw new Error('URL bukan tautan Google Drive yang valid.');
  let info = null;
  try {
    info = await yanzDownloadGdrive(url);
  } catch {
    info = await yanzDownloadAio(url);
  }
  if (!info?.downloadUrl && !info?.mediaUrl) throw new Error('Tautan unduh Google Drive tidak ditemukan atau memerlukan izin akses.');
  const file = await fetchFileBufferChecked(info.downloadUrl || info.mediaUrl);
  return {
    ...file,
    kind: 'document',
    filename: info.filename || 'gdrive-file',
    title: info.title || info.filename || 'Google Drive File',
    sizeLabel: info.size || formatBytes(file.sizeBytes),
    provider: info.provider,
  };
}

export async function downloadGithub(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/github\.com/i.test(check.url.hostname)) throw new Error('URL bukan tautan GitHub yang valid.');
  let info = null;
  try {
    info = await yanzDownloadGithub(url);
  } catch {
    info = await yanzDownloadAio(url);
  }
  if (!info?.downloadUrl && !info?.mediaUrl) throw new Error('Tautan ZIP repositori GitHub tidak ditemukan.');
  const file = await fetchFileBufferChecked(info.downloadUrl || info.mediaUrl);
  return {
    ...file,
    kind: 'document',
    mime: 'application/zip',
    filename: info.filename || 'repository.zip',
    title: info.title || 'GitHub Repository',
    description: info.description || '',
    stars: info.stars,
    forks: info.forks,
    provider: info.provider,
  };
}

export async function downloadSpotify(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/open\.spotify\.com/i.test(check.url.hostname)) throw new Error('URL bukan tautan Spotify yang valid.');
  const info = await yanzDownloadSpotify(url);
  if (!info) throw new Error('API yanz.api belum dikonfigurasi untuk Spotify.');
  const dlUrl = info.downloadUrl || info.audioUrl || info.mediaUrl;
  if (dlUrl) {
    try {
      const audio = await fetchMediaBufferChecked(dlUrl, ['audio/', 'application/octet-stream']);
      return {
        ...audio,
        kind: 'audio',
        mime: 'audio/mpeg',
        filename: info.filename || `${info.title || 'spotify'}.mp3`,
        title: info.title,
        artist: info.author,
        album: info.album,
        duration: info.duration,
        provider: info.provider,
      };
    } catch { /* fall through to live spotify-audio stream */ }
  }
  // Fallback: direct live stream endpoint /api/downloader/spotify-audio
  const stream = await yanzDownloadSpotifyAudioBuffer(url);
  return {
    ...stream,
    kind: 'audio',
    mime: 'audio/mpeg',
    filename: info.filename || `${info.title || 'spotify'}.mp3`,
    title: info.title,
    artist: info.author,
    album: info.album,
    duration: info.duration,
  };
}

export async function bypassSafelinkU(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/sfl\.gl/i.test(check.url.hostname)) throw new Error('URL harus berasal dari domain sfl.gl (SafelinkU).');
  const res = await yanzBypassSfl(url);
  if (!res) throw new Error('API yanz.api belum dikonfigurasi untuk bypass SafelinkU.');
  return res;
}

export async function downloadAnyViaAio(url, options = {}) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  const host = check.url.hostname.toLowerCase();

  if (/(tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com)/.test(host)) return { kind: 'video_or_image', ...(await downloadTikTok(url)) };
  if (/(instagram\.com|instagr\.am)/.test(host)) return { kind: 'video_or_image', ...(await downloadInstagram(url)) };
  if (/(facebook\.com|fb\.watch|fb\.com)/.test(host)) return { kind: 'video_or_image', ...(await downloadFacebook(url)) };
  if (/(twitter\.com|x\.com|t\.co)/.test(host)) return { kind: 'video_or_image', ...(await downloadTwitterX(url)) };
  if (/(pinterest\.|pin\.it)/.test(host)) return { kind: 'video_or_image', ...(await downloadPinterest(url)) };
  if (/mediafire\.com/.test(host)) return downloadMediafire(url);
  if (/(drive\.google\.com|docs\.google\.com)/.test(host)) return downloadGdrive(url);
  if (/github\.com/.test(host)) return downloadGithub(url);
  if (/open\.spotify\.com/.test(host)) return downloadSpotify(url);
  if (/sfl\.gl/.test(host)) return { kind: 'link', ...(await bypassSafelinkU(url)) };
  if (/(youtube\.com|youtu\.be)/.test(host)) return { kind: 'video_or_image', ...(await downloadPlatformViaProvider('YouTube', /(youtube\.com|youtu\.be)/i, url, options)) };

  // Generic AIO fallback via yanz.api /api/downloader/aio
  const y = await yanzDownloadAio(url, options);
  if (y?.mediaUrl) {
    const file = await fetchFileBufferChecked(y.mediaUrl);
    return {
      ...file,
      kind: file.mime.startsWith('image/') ? 'image' : file.mime.startsWith('audio/') ? 'audio' : file.mime.startsWith('video/') ? 'video' : 'document',
      filename: y.filename || 'download',
      title: y.title,
      author: y.author,
      provider: y.provider,
    };
  }
  throw new Error('Platform tautan tidak dikenali atau gagal diunduh via yanz.api AIO.');
}

export async function downloadPlatformViaProvider(platformName, domainRegex, url, options = {}) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!domainRegex.test(check.url.hostname)) {
    throw new Error(`URL bukan tautan ${platformName} yang valid.`);
  }

  // Try dedicated yanz.api YouTube / AIO when enabled
  if (/youtube/i.test(platformName)) {
    try {
      const y = await yanzDownloadYouTube(url, { audioOnly: Boolean(options.audioOnly) });
      const out = await tryYanzMultiResult(y, { audioOnly: Boolean(options.audioOnly) });
      if (out) return out;
    } catch { /* fall through to Cobalt / Custom / honest error */ }
  } else {
    try {
      const y = await yanzDownloadAio(url, { audioOnly: Boolean(options.audioOnly) });
      const out = await tryYanzMultiResult(y, { audioOnly: Boolean(options.audioOnly) });
      if (out) return out;
    } catch { /* fall through */ }
  }

  // Never bypass DRM / private accounts — requires configured real API provider (Cobalt v11 / custom) or built-in yt-dlp
  const cobalt = getCobaltConfig();
  if (cobalt) {
    const res = await downloadWithCobalt(url, options);
    const allowed = options.audioOnly ? ['audio/', 'video/'] : ['video/', 'image/', 'audio/'];
    const media = await fetchFromCobaltResult(res, fetchMediaBufferChecked, allowed);
    return { ...media, extraImages: res.extraImages || [], filename: res.filename, provider: `Cobalt v11 (${res.status})` };
  }
  // Built-in zero-config yt-dlp engine (bundled inside MEBIUS Dockerfile — zero 2nd service needed!)
  try {
    const ytRes = await downloadWithYtDlp(url, { audioOnly: Boolean(options.audioOnly) });
    if (ytRes?.buffer?.length) return finalizeVideoIfNeeded(ytRes);
  } catch { /* fall through cleanly to custom / honest message */ }
  const custom = providersRepo.getResolved('downloader_custom');
  if (custom && custom.enabled && custom.endpoint_url) {
    const cCheck = await validateSafeHttpUrl(custom.endpoint_url, { resolveDns: false });
    if (!cCheck.valid) throw new Error(`Custom downloader endpoint tidak valid: ${cCheck.reason}`);
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (custom.apiKey) headers.Authorization = `Bearer ${custom.apiKey}`;
    const res = await fetch(custom.endpoint_url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ url, platform: platformName, audioOnly: Boolean(options.audioOnly) }),
      signal: AbortSignal.timeout(config.downloadTimeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) throw new Error(data.error || `${platformName} custom provider HTTP ${res.status}`);
    const media = await fetchMediaBufferChecked(data.url, ['video/', 'audio/', 'image/']);
    return { ...media, title: data.title || '', provider: 'Custom Downloader API' };
  }

  // For YouTube, fetch public legal oEmbed metadata so user still sees info + clear config instructions
  let oembedInfo = '';
  if (/youtube/i.test(platformName)) {
    try {
      const oe = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, {
        signal: AbortSignal.timeout(8000),
      });
      if (oe.ok) {
        const meta = await oe.json();
        oembedInfo = `\n\n📌 *Metadata Ditemukan (YouTube oEmbed):*\n• Judul: ${meta.title}\n• Channel: ${meta.author_name}`;
      }
    } catch {
      // ignore
    }
  }

  const err = new Error(
    `⚠️ *${platformName.toUpperCase()} DOWNLOADER*\n` +
    `Endpoint upstream (${platformName}) sedang tidak merespons${options.lastErr ? ` (${options.lastErr})` : ''} dan provider cadangan (Cobalt / Custom) belum diatur. MEBIUS tidak melewati DRM/akun privat.\n\n` +
    `Atur cadangan di Dashboard → API Settings atau \`.env\`:\n` +
    `• \`COBALT_API_URL\`\n` +
    `• \`DOWNLOADER_API_URL\` + \`DOWNLOADER_API_KEY\`\n` +
    `Batas ukuran: ${config.maxDownloadSizeMb} MB | Timeout: ${Math.round(config.downloadTimeoutMs / 1000)}s.` +
    oembedInfo
  );
  err.code = 'NEEDS_CONFIGURATION';
  throw err;
}

export async function inspectUrlMedia(url) {
  const start = Date.now();
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);

  let response;
  let finalUrl;
  try {
    ({ response, finalUrl } = await safeFetch(url, { method: 'HEAD', timeoutMs: 12000 }));
    if (response.status === 405 || response.status === 403) {
      ({ response, finalUrl } = await safeFetch(url, { method: 'GET', timeoutMs: 12000, headers: { Range: 'bytes=0-1023' } }));
    }
  } catch (e) {
    throw new Error(`Tidak dapat menjangkau URL: ${e.message}`);
  }
  const latencyMs = Date.now() - start;
  const contentType = response.headers.get('content-type') || 'unknown';
  const contentLength = Number(response.headers.get('content-length') || 0);
  let magic = null;
  if (response.body && response.headers.get('content-range')) {
    const sample = await readBodyWithLimit(response, 4096).catch(() => null);
    if (sample) magic = detectMagicMime(sample);
  }
  return {
    valid: true,
    status: response.status,
    ok: response.ok,
    finalUrl,
    contentType,
    magicMime: magic,
    sizeBytes: contentLength,
    sizeFormatted: contentLength ? formatBytes(contentLength) : 'Tidak dilaporkan',
    mediaCategory: contentType.startsWith('image/') ? 'Image'
      : contentType.startsWith('video/') ? 'Video'
      : contentType.startsWith('audio/') ? 'Audio'
      : contentType.includes('pdf') ? 'Document (PDF)'
      : contentType.includes('html') ? 'Web Page (HTML)'
      : contentType.includes('json') ? 'JSON API'
      : 'Other / Binary',
    latencyMs,
    ips: check.ips,
  };
}
