import { providersRepo } from '../database/repositories.js';
import { config } from '../config.js';
import { validateSafeHttpUrl, safeFetch, readBodyWithLimit, detectMagicMime } from '../utils/url-safety.js';
import { formatBytes } from '../utils/helpers.js';
import { bimzDownloadTikTok, yanzDownloadAio } from './external-apis.js';

export function extractFirstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>'"]+/i);
  return m ? m[0] : '';
}

function getCobaltConfig() {
  const p = providersRepo.getResolved('cobalt');
  if (p && p.enabled && p.endpoint_url) {
    return { url: p.endpoint_url.replace(/\/+$/, ''), apiKey: p.apiKey || '' };
  }
  return null;
}

export async function downloadWithCobalt(targetUrl, { audioOnly = false } = {}) {
  const cobalt = getCobaltConfig();
  if (!cobalt) {
    const err = new Error('Provider Cobalt belum dikonfigurasi. Atur COBALT_API_URL di .env atau Dashboard → API Settings.');
    err.code = 'NEEDS_CONFIGURATION';
    throw err;
  }
  const urlCheck = await validateSafeHttpUrl(cobalt.url, { resolveDns: false });
  if (!urlCheck.valid) throw new Error(`COBALT_API_URL tidak valid: ${urlCheck.reason}`);

  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
  if (cobalt.apiKey) headers.Authorization = `Api-Key ${cobalt.apiKey}`;

  const res = await fetch(cobalt.url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      url: targetUrl,
      downloadMode: audioOnly ? 'audio' : 'auto',
      audioFormat: audioOnly ? 'mp3' : undefined,
      videoQuality: '720',
    }),
    signal: AbortSignal.timeout(config.downloadTimeoutMs),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.status === 'error') {
    throw new Error(data?.error?.code || data?.text || `Cobalt HTTP ${res.status}`);
  }
  const mediaUrl = data.url || (Array.isArray(data.picker) && data.picker[0]?.url);
  if (!mediaUrl) throw new Error('Provider tidak mengembalikan URL media yang dapat diakses.');
  return { mediaUrl, filename: data.filename || '', picker: data.picker || null };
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
  return { buffer, mime: resolvedMime, sizeBytes: buffer.length, finalUrl };
}

export async function downloadTikTok(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com)/i.test(check.url.hostname)) {
    throw new Error('URL bukan tautan TikTok yang valid.');
  }

  const provider = providersRepo.getResolved('tikwm');
  const apiUrl = (provider?.endpoint_url || config.providers.tikwmApiUrl || 'https://www.tikwm.com/api/').replace(/\/+$/, '');
  if (provider?.enabled !== false) {
    const res = await fetch(`${apiUrl}/?url=${encodeURIComponent(url)}&hd=1`, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/1.0' },
      signal: AbortSignal.timeout(config.downloadTimeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.code === 0 && data?.data) {
      const videoUrl = data.data.play || data.data.wmplay || data.data.hdplay;
      if (!videoUrl) throw new Error('TikWM tidak mengembalikan tautan video yang dapat diakses.');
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
    providersRepo.update('tikwm', { last_status: 'error' });
    const reason = data?.msg || `HTTP ${res.status}`;
    // Fallback 1: RESTAPIBIMZ v2 (verified live)
    try {
      const b = await bimzDownloadTikTok(url);
      if (b?.videoUrl) {
        const media = await fetchMediaBufferChecked(b.videoUrl, ['video/']);
        return { ...media, title: b.title, author: b.author, duration: b.duration, provider: b.provider };
      }
    } catch { /* fall through */ }
    // Fallback 2: yanz.api AIO (verified live)
    try {
      const y = await yanzDownloadAio(url);
      if (y?.mediaUrl) {
        const media = await fetchMediaBufferChecked(y.mediaUrl, ['video/', 'image/']);
        return { ...media, title: y.title, author: y.author, duration: y.duration, provider: y.provider };
      }
    } catch { /* fall through */ }
    // Fallback 3: Cobalt if configured
    if (getCobaltConfig()) {
      const c = await downloadWithCobalt(url);
      const media = await fetchMediaBufferChecked(c.mediaUrl, ['video/', 'image/']);
      return { ...media, title: 'TikTok Media', author: 'Unknown', provider: 'Cobalt API' };
    }
    throw new Error(`Provider TikTok gagal (${reason}). Konten mungkin privat, dibatasi, atau memerlukan konfigurasi RESTAPIBIMZ/yanz.api/Cobalt.`);
  }
  const c = await downloadWithCobalt(url);
  const media = await fetchMediaBufferChecked(c.mediaUrl, ['video/', 'image/']);
  return { ...media, title: 'TikTok Media', author: 'Unknown', provider: 'Cobalt API' };
}

export async function downloadTwitterX(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(twitter\.com|x\.com|fxtwitter\.com|vxtwitter\.com)/i.test(check.url.hostname)) {
    throw new Error('URL bukan tautan X / Twitter yang valid.');
  }
  const match = check.url.pathname.match(/\/([^/]+)\/status\/(\d+)/i);
  if (!match) throw new Error('Format tautan tweet tidak valid. Contoh: https://x.com/user/status/123456');

  const [, user, id] = match;
  const provider = providersRepo.getResolved('fxtwitter');
  const base = (provider?.endpoint_url || 'https://api.fxtwitter.com').replace(/\/+$/, '');
  const res = await fetch(`${base}/${encodeURIComponent(user)}/status/${id}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/1.0' },
    signal: AbortSignal.timeout(config.downloadTimeoutMs),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.code !== 200 || !data?.tweet) {
    providersRepo.update('fxtwitter', { last_status: 'error' });
    throw new Error(`Tweet tidak dapat diakses atau bersifat privat (HTTP ${res.status}).`);
  }
  const mediaItems = data.tweet?.media?.all || data.tweet?.media?.videos || data.tweet?.media?.photos || [];
  if (!mediaItems.length) {
    throw new Error('Tweet ini tidak mengandung media gambar/video yang dapat diunduh.');
  }
  const first = mediaItems[0];
  const mediaUrl = first.url;
  const downloaded = await fetchMediaBufferChecked(mediaUrl, ['video/', 'image/']);
  providersRepo.update('fxtwitter', { last_status: 'ok' });
  return {
    ...downloaded,
    title: (data.tweet.text || '').slice(0, 140),
    author: `${data.tweet.author?.name || user} (@${data.tweet.author?.screen_name || user})`,
    mediaCount: mediaItems.length,
    provider: 'FxTwitter API',
  };
}

export async function downloadPinterest(url) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!/(pinterest\.|pin\.it)/i.test(check.url.hostname)) {
    throw new Error('URL bukan tautan Pinterest yang valid.');
  }
  const { response } = await safeFetch(url, {
    timeoutMs: config.downloadTimeoutMs,
    maxBytes: 4 * 1024 * 1024,
    headers: { Accept: 'text/html,application/xhtml+xml' },
  });
  if (!response.ok) throw new Error(`Gagal membuka tautan Pinterest (HTTP ${response.status}).`);
  const html = (await readBodyWithLimit(response, 4 * 1024 * 1024)).toString('utf8');
  const videoMatch = html.match(/"contentUrl"\s*:\s*"(https:[^"]+\.mp4[^"]*)"/i) || html.match(/property="og:video(?::url)?"\s+content="(https:[^"]+)"/i);
  const imgMatch = html.match(/property="og:image"\s+content="(https:[^"]+)"/i) || html.match(/"image"\s*:\s*"(https:\/\/i\.pinimg\.com[^"]+)"/i);
  const mediaUrl = (videoMatch?.[1] || imgMatch?.[1] || '').replace(/\\u002F/g, '/').replace(/&amp;/g, '&');
  if (!mediaUrl || /pinimg\.com\/.*default/i.test(mediaUrl)) {
    throw new Error('Media Pinterest tidak ditemukan atau memerlukan login.');
  }
  const downloaded = await fetchMediaBufferChecked(mediaUrl, ['video/', 'image/']);
  return { ...downloaded, provider: 'Pinterest OpenGraph' };
}

export async function downloadPlatformViaProvider(platformName, domainRegex, url, options = {}) {
  const check = await validateSafeHttpUrl(url);
  if (!check.valid) throw new Error(check.reason);
  if (!domainRegex.test(check.url.hostname)) {
    throw new Error(`URL bukan tautan ${platformName} yang valid.`);
  }
  // Try yanz.api AIO first when configured (verified live for TikTok, IG, FB, Twitter/X, Pinterest, MediaFire, GDrive, GitHub)
  if (!options.audioOnly || /spotify|tiktok|instagram|facebook/i.test(platformName)) {
    try {
      const y = await yanzDownloadAio(url, { audioOnly: Boolean(options.audioOnly) });
      if (y?.mediaUrl) {
        const allowed = options.audioOnly ? ['audio/', 'video/'] : ['video/', 'image/', 'audio/'];
        const media = await fetchMediaBufferChecked(y.mediaUrl, allowed);
        return { ...media, title: y.title || '', author: y.author || '', provider: y.provider };
      }
    } catch {
      // fall through cleanly to Cobalt / custom / honest config message
    }
  }
  // Never bypass DRM / private accounts — requires configured real API provider (Cobalt / custom)
  const cobalt = getCobaltConfig();
  if (cobalt) {
    const res = await downloadWithCobalt(url, options);
    const allowed = options.audioOnly ? ['audio/', 'video/'] : ['video/', 'image/', 'audio/'];
    const media = await fetchMediaBufferChecked(res.mediaUrl, allowed);
    return { ...media, filename: res.filename, provider: 'Cobalt API' };
  }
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
    `⚠️ *${platformName.toUpperCase()} DOWNLOADER — NEEDS CONFIGURATION*\n` +
    `Provider unduhan (${platformName}) belum dikonfigurasi. MEBIUS tidak melewati DRM/pembatasan akses dan tidak memalsukan hasil unduhan.\n\n` +
    `Silakan atur salah satu di Dashboard → API Settings atau \`.env\`:\n` +
    `• \`COBALT_API_URL\` (instance Cobalt self-hosted/resmi)\n` +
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
