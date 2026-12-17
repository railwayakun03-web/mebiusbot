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

async function fetchJson(url, headers = {}, timeoutMs = 18000) {
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/3.3', ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error?.message || data?.error || `HTTP ${res.status}`);
  }
  return data;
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
  const videoUrl = d?.video?.hd || d?.video?.sd || d?.video?.watermark || '';
  const audioUrl = d?.music?.url || '';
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
   yanz.api (https://www.yanzapi.my.id) — Verified Live
   ===================================================================== */

export async function yanzDownloadAio(targetUrl, { audioOnly = false } = {}) {
  const cfg = getYanzApiConfig();
  if (!cfg.enabled) return null;
  const u = `${cfg.baseUrl}/api/downloader/aio?url=${encodeURIComponent(targetUrl)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
  const data = await fetchJson(u, {}, 22000);
  if (!data?.status || !data?.result) {
    recordStatus('yanzapi', false);
    throw new Error(data?.error || 'yanz.api downloader AIO gagal.');
  }
  const r = data.result;
  let mediaUrl = '';
  if (audioOnly) {
    mediaUrl = r.audio || r.media?.find((m) => /audio/i.test(m.type))?.url || '';
  }
  if (!mediaUrl) {
    mediaUrl =
      r.video ||
      r.video_watermark ||
      (Array.isArray(r.images) && r.images[0]) ||
      r.media?.find((m) => m?.url)?.url ||
      r.audio ||
      '';
  }
  if (!mediaUrl) throw new Error('yanz.api tidak mengembalikan tautan media yang dapat diunduh.');
  recordStatus('yanzapi', true);
  return {
    mediaUrl,
    audioUrl: r.audio || '',
    images: Array.isArray(r.images) ? r.images : [],
    title: r.title || `${r.platform || 'Media'} Download`,
    author: r.author_name || r.author || 'Unknown',
    duration: Number(r.duration || 0),
    platform: r.platform || 'unknown',
    provider: 'yanz.api AIO',
  };
}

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
  const ab = await res.arrayBuffer();
  const buf = Buffer.from(ab);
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
