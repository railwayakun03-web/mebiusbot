import { providersRepo } from '../database/repositories.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

/**
 * Resolves credentials cleanly from encrypted SQLite api_providers first,
 * falling back to environment variables. ZERO hardcoded secrets in source code.
 */
function resolveExternalApi(providerName, defaultBaseUrl, envKey) {
  let row = null;
  try {
    row = providersRepo.getResolved(providerName);
  } catch {
    row = null;
  }
  const baseUrl = String(row?.endpoint_url || defaultBaseUrl || '').replace(/\/+$/, '');
  const dbKey = String(row?.apiKey || '').trim();
  const envKeyClean = String(envKey || '').trim();
  const apiKey = dbKey || envKeyClean;
  // Respect explicit Dashboard toggle when DB key exists; auto-enable when provided via .env / Railway Variables
  const enabled = dbKey ? Boolean(row?.enabled) : Boolean(envKeyClean);
  return { baseUrl, apiKey, enabled: enabled && Boolean(apiKey) && Boolean(baseUrl) };
}

export function getBimzV2Config() {
  return resolveExternalApi(
    'bimzv2',
    config.providers.bimzv2ApiUrl || 'https://apirestapibimzv2.vercel.app',
    config.providers.bimzv2ApiKey
  );
}

export function getYanzApiConfig() {
  return resolveExternalApi(
    'yanzapi',
    config.providers.yanzapiApiUrl || 'https://www.yanzapi.my.id',
    config.providers.yanzapiApiKey
  );
}

function recordStatus(providerName, ok) {
  try {
    providersRepo.update(providerName, { last_status: ok ? 'ok' : 'error' });
  } catch {
    // ignore if db not ready
  }
}

async function fetchJson(url, headers = {}, timeoutMs = 20000) {
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/3.4', ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error?.message || data?.error || `HTTP ${res.status}`);
  }
  return data;
}

function pickFirstUrl(...candidates) {
  for (const c of candidates) {
    if (typeof c === 'string' && /^https?:\/\//i.test(c.trim())) return c.trim();
  }
  return '';
}

function normalizeYanzMediaResult(r, { audioOnly = false, fallbackPlatform = 'unknown' } = {}) {
  const images = Array.isArray(r.images)
    ? r.images.map((x) => (typeof x === 'string' ? x : x?.url)).filter((x) => typeof x === 'string' && /^https?:\/\//i.test(x))
    : [];
  const mediaList = Array.isArray(r.media)
    ? r.media.filter((m) => m && typeof m.url === 'string' && /^https?:\/\//i.test(m.url))
    : [];

  let mediaUrl = '';
  if (audioOnly) {
    mediaUrl = pickFirstUrl(
      r.audio,
      r.download,
      mediaList.find((m) => /audio|mp3/i.test(m.type || ''))?.url
    );
  }
  if (!mediaUrl) {
    mediaUrl = pickFirstUrl(
      r.video_hd,
      r.video,
      r.video_sd,
      r.video_watermark,
      r.download,
      r.image,
      images[0],
      mediaList[0]?.url,
      r.audio
    );
  }

  return {
    mediaUrl,
    videoHdUrl: pickFirstUrl(r.video_hd, r.video),
    videoSdUrl: pickFirstUrl(r.video_sd, r.video_watermark),
    imageUrl: pickFirstUrl(r.image, images[0]),
    audioUrl: pickFirstUrl(r.audio, r.download),
    downloadUrl: pickFirstUrl(r.download, r.tarball),
    images,
    mediaList,
    type: r.type || (r.video || r.video_hd ? 'video' : images.length || r.image ? 'image' : r.download ? 'file' : 'media'),
    title: r.title || r.repo || r.filename || `${r.platform || fallbackPlatform} Media`,
    author: r.author_name || r.author || r.artist || r.repo || '',
    album: r.album || '',
    filename: r.filename || '',
    size: r.size || (r.size_kb ? `${r.size_kb} KB` : ''),
    description: r.description || '',
    stars: r.stars ?? null,
    forks: r.forks ?? null,
    cover: pickFirstUrl(r.cover, r.thumbnail),
    duration: r.duration || 0,
    platform: r.platform || fallbackPlatform,
  };
}

/* =====================================================================
   RESTAPIBIMZ v2 (https://apirestapibimzv2.vercel.app) — Verified Live
   ===================================================================== */

export async function bimzDownloadTikTok(targetUrl) {
  const cfg = getBimzV2Config();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/downloader/tiktok?url=${encodeURIComponent(targetUrl)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u, { 'x-api-key': cfg.apiKey });
  if (!data?.success || !data?.data) {
    recordStatus('bimzv2', false);
    throw new Error(data?.error?.message || 'RESTAPIBIMZ TikTok gagal.');
  }
  const d = data.data;
  const videoUrl = pickFirstUrl(d?.video?.hd, d?.video?.sd, d?.video?.watermark);
  const audioUrl = pickFirstUrl(d?.music?.url);
  if (!videoUrl && !audioUrl) throw new Error('RESTAPIBIMZ tidak mengembalikan tautan media.');
  recordStatus('bimzv2', true);
  return {
    videoUrl,
    audioUrl,
    title: d.title || 'TikTok Video',
    author: d.author?.nickname || d.author?.unique_id || 'Unknown',
    duration: Number(d.duration || 0),
    provider: 'RESTAPIBIMZ v2',
  };
}

export async function bimzSearchYoutube(query) {
  const cfg = getBimzV2Config();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/search/youtube?q=${encodeURIComponent(query)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u, { 'x-api-key': cfg.apiKey });
  if (!data?.success || !Array.isArray(data?.data?.results)) {
    recordStatus('bimzv2', false);
    throw new Error('RESTAPIBIMZ YouTube search gagal.');
  }
  recordStatus('bimzv2', true);
  return data.data.results;
}

export async function bimzSearchWikipedia(query) {
  const cfg = getBimzV2Config();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/search/wikipedia?q=${encodeURIComponent(query)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u, { 'x-api-key': cfg.apiKey });
  if (!data?.success || !Array.isArray(data?.data?.results)) {
    recordStatus('bimzv2', false);
    throw new Error('RESTAPIBIMZ Wikipedia gagal.');
  }
  recordStatus('bimzv2', true);
  return data.data.results;
}

export async function bimzWeather(city) {
  const cfg = getBimzV2Config();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/info/weather?city=${encodeURIComponent(city)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u, { 'x-api-key': cfg.apiKey });
  if (!data?.success || !data?.data) {
    recordStatus('bimzv2', false);
    throw new Error('RESTAPIBIMZ cuaca gagal.');
  }
  recordStatus('bimzv2', true);
  return data.data;
}

export async function bimzShortUrl(targetUrl) {
  const cfg = getBimzV2Config();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/tools/shorturl?url=${encodeURIComponent(targetUrl)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u, { 'x-api-key': cfg.apiKey });
  if (!data?.success || !data?.data?.short) {
    recordStatus('bimzv2', false);
    throw new Error('RESTAPIBIMZ shorturl gagal.');
  }
  recordStatus('bimzv2', true);
  return data.data.short;
}

/* =====================================================================
   yanz.api (https://www.yanzapi.my.id) — ALL 13 Downloader Endpoints
   ===================================================================== */

async function callYanzDownloader(slug, targetUrl, { timeoutMs = 24000, audioOnly = false, fallbackPlatform = slug } = {}) {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/downloader/${slug}?url=${encodeURIComponent(targetUrl)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u, {}, timeoutMs);
  if (!data?.status || !data?.result) {
    recordStatus('yanzapi', false);
    throw new Error(data?.error || `yanz.api /${slug} gagal.`);
  }
  const normalized = normalizeYanzMediaResult(data.result, { audioOnly, fallbackPlatform });
  recordStatus('yanzapi', true);
  return { ...normalized, provider: `yanz.api (${slug})` };
}

export async function yanzDownloadAio(targetUrl, options = {}) {
  return callYanzDownloader('aio', targetUrl, { ...options, fallbackPlatform: 'aio' });
}

export async function yanzDownloadTikTok(targetUrl, options = {}) {
  return callYanzDownloader('tiktok', targetUrl, { ...options, fallbackPlatform: 'tiktok' });
}

export async function yanzDownloadInstagram(targetUrl, options = {}) {
  return callYanzDownloader('instagram', targetUrl, { ...options, fallbackPlatform: 'instagram' });
}

export async function yanzDownloadFacebook(targetUrl, options = {}) {
  return callYanzDownloader('facebook', targetUrl, { ...options, fallbackPlatform: 'facebook' });
}

export async function yanzDownloadTwitter(targetUrl, options = {}) {
  return callYanzDownloader('twitter', targetUrl, { ...options, fallbackPlatform: 'twitter' });
}

export async function yanzDownloadPinterest(targetUrl, options = {}) {
  return callYanzDownloader('pinterest', targetUrl, { ...options, fallbackPlatform: 'pinterest' });
}

export async function yanzDownloadMediafire(targetUrl) {
  return callYanzDownloader('mediafire', targetUrl, { timeoutMs: 26000, fallbackPlatform: 'mediafire' });
}

export async function yanzDownloadGdrive(targetUrl) {
  return callYanzDownloader('gdrive', targetUrl, { timeoutMs: 26000, fallbackPlatform: 'gdrive' });
}

export async function yanzDownloadGithub(targetUrl) {
  return callYanzDownloader('github', targetUrl, { timeoutMs: 20000, fallbackPlatform: 'github' });
}

export async function yanzDownloadSpotify(targetUrl) {
  return callYanzDownloader('spotify', targetUrl, { timeoutMs: 25000, audioOnly: true, fallbackPlatform: 'spotify' });
}

export async function yanzDownloadSpotifyAudioBuffer(targetUrl) {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/downloader/spotify-audio?url=${encodeURIComponent(targetUrl)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetch(u, {
    method: 'GET',
    headers: { 'User-Agent': 'MEBIUS-Bot/3.4' },
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`yanz.api spotify-audio HTTP ${res.status} ${errText.slice(0, 120)}`);
  }
  const ctype = res.headers.get('content-type') || 'audio/mpeg';
  if (ctype.includes('application/json')) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error || 'yanz.api spotify-audio mengembalikan JSON error.');
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error('Stream audio Spotify kosong.');
  recordStatus('yanzapi', true);
  return { buffer: buf, mime: ctype, sizeBytes: buf.length, provider: 'yanz.api (spotify-audio)' };
}

export async function yanzDownloadYouTube(targetUrl, options = {}) {
  return callYanzDownloader('youtube', targetUrl, { timeoutMs: 28000, ...options, fallbackPlatform: 'youtube' });
}

export async function yanzBypassSfl(targetUrl) {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/downloader/sfl?url=${encodeURIComponent(targetUrl)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  // SafelinkU executes real verification timers (15-40s)
  const data = await fetchJson(u, {}, 55000);
  if (!data?.status || !data?.result) {
    recordStatus('yanzapi', false);
    throw new Error(data?.error || 'Bypass sfl.gl gagal (captcha/passcode atau tidak valid).');
  }
  const r = data.result;
  const finalUrl = pickFirstUrl(r.destination, r.final_url, r.finalUrl, r.url, r.target, r.result);
  if (!finalUrl) throw new Error('Tautan akhir sfl.gl tidak ditemukan.');
  recordStatus('yanzapi', true);
  return {
    finalUrl,
    hops: Array.isArray(r.hops || r.steps || r.redirects) ? (r.hops || r.steps || r.redirects) : [],
    provider: 'yanz.api (sfl)',
  };
}

/* =====================================================================
   yanz.api — AI, Tools, Info & Islami (Verified Live)
   ===================================================================== */

export async function yanzAiDeepAi(prompt) {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/ai/deepai?text=${encodeURIComponent(prompt)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u, {}, 22000);
  const reply = data?.result?.response;
  if (!data?.status || !reply) {
    recordStatus('yanzapi', false);
    throw new Error(data?.error || 'yanz.api AI kosong.');
  }
  recordStatus('yanzapi', true);
  return {
    text: String(reply).trim(),
    provider: 'yanz.api (DeepAI fallback)',
    model: data.result.model || 'standard',
  };
}

export async function yanzTranslate(text, to = 'id') {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/tools/translate?text=${encodeURIComponent(text)}&to=${encodeURIComponent(to)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u);
  if (!data?.status || !data?.result?.translated) {
    recordStatus('yanzapi', false);
    throw new Error(data?.error || 'yanz.api translate gagal.');
  }
  recordStatus('yanzapi', true);
  return data.result;
}

export async function yanzGempa() {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/info/gempa?apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u);
  if (!data?.status || !data?.result) {
    recordStatus('yanzapi', false);
    throw new Error(data?.error || 'yanz.api gempa gagal.');
  }
  recordStatus('yanzapi', true);
  return data.result;
}

export async function yanzSholat(kota = 'Medan') {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/islami/sholat?kota=${encodeURIComponent(kota)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u);
  if (!data?.status || !data?.result?.timings) {
    recordStatus('yanzapi', false);
    throw new Error(data?.error || 'yanz.api jadwal sholat gagal.');
  }
  recordStatus('yanzapi', true);
  return data.result;
}

export async function yanzWeather(kota) {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/info/cuaca?kota=${encodeURIComponent(kota)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u);
  if (!data?.status || !data?.result) {
    recordStatus('yanzapi', false);
    throw new Error(data?.error || 'yanz.api cuaca gagal.');
  }
  recordStatus('yanzapi', true);
  return data.result;
}

export async function yanzQrCodeBuffer(text) {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/tools/qrcode?text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`yanz.api QR HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  recordStatus('yanzapi', true);
  return buf;
}

export function getExternalApiSummary() {
  const bimz = getBimzV2Config();
  const yanz = getYanzApiConfig();
  logger.debug('api', 'external_summary', `bimzv2=${bimz.enabled}, yanzapi=${yanz.enabled}`);
  return {
    bimzv2: {
      configured: bimz.enabled,
      baseUrl: bimz.baseUrl,
      endpoints: [
        '/api/downloader/tiktok',
        '/api/search/youtube',
        '/api/search/wikipedia',
        '/api/info/weather',
        '/api/tools/shorturl',
      ],
    },
    yanzapi: {
      configured: yanz.enabled,
      baseUrl: yanz.baseUrl,
      endpoints: [
        '/api/downloader/aio',
        '/api/downloader/tiktok',
        '/api/downloader/instagram',
        '/api/downloader/facebook',
        '/api/downloader/twitter',
        '/api/downloader/pinterest',
        '/api/downloader/mediafire',
        '/api/downloader/gdrive',
        '/api/downloader/github',
        '/api/downloader/spotify',
        '/api/downloader/spotify-audio',
        '/api/downloader/youtube',
        '/api/downloader/sfl',
        '/api/ai/deepai',
        '/api/tools/translate',
        '/api/info/gempa',
        '/api/info/cuaca',
        '/api/islami/sholat',
        '/api/tools/qrcode',
      ],
    },
  };
}
