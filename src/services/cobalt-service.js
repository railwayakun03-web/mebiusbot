import { providersRepo } from '../database/repositories.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

/**
 * Resolves Cobalt v10/v11 instance settings from encrypted SQLite api_providers first,
 * falling back to COBALT_API_URL / COBALT_API_KEY env vars.
 * Auto-enables when COBALT_API_URL is supplied via .env or Railway Variables.
 */
export function getCobaltConfig() {
  let row = null;
  try {
    row = providersRepo.getResolved('cobalt');
  } catch {
    row = null;
  }
  const dbUrl = String(row?.endpoint_url || '').trim().replace(/\/+$/, '');
  const envUrl = String(config.providers.cobaltApiUrl || '').trim().replace(/\/+$/, '');
  const url = dbUrl || envUrl;
  const dbKey = String(row?.apiKey || '').trim();
  const envKey = String(config.providers.cobaltApiKey || '').trim();
  const apiKey = dbKey || envKey;
  const enabled = dbUrl ? Boolean(row?.enabled) : Boolean(envUrl);
  if (!url || !enabled) return null;
  return { url, apiKey, origin: safeOrigin(url) };
}

function safeOrigin(rawUrl) {
  try {
    return new URL(rawUrl).origin;
  } catch {
    return '';
  }
}

function buildAuthHeader(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) return null;
  // Support both UUID Api-Key and JWT Bearer tokens in Cobalt v10/v11
  if (key.startsWith('eyJ') || /^bearer\s+/i.test(key)) {
    return key.replace(/^bearer\s+/i, 'Bearer ');
  }
  return `Api-Key ${key}`;
}

export async function probeCobaltInstance(overrideUrl = '', overrideKey = '') {
  const cur = getCobaltConfig();
  const url = String(overrideUrl || cur?.url || '').trim().replace(/\/+$/, '');
  const apiKey = String(overrideKey || cur?.apiKey || '').trim();
  if (!url) {
    return {
      ok: false,
      configured: false,
      error: 'COBALT_API_URL belum diisi. Deploy folder cobalt/ di Railway atau VPS, lalu isi URL instance Cobalt.',
    };
  }
  let parsed;
  try {
    parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Protokol harus http/https');
  } catch (err) {
    return { ok: false, configured: true, error: `URL Cobalt tidak valid: ${err.message}` };
  }

  const startedAt = Date.now();
  const headers = { Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/3.5' };
  const auth = buildAuthHeader(apiKey);
  if (auth) headers.Authorization = auth;

  try {
    const res = await fetch(`${url}/`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(10000),
    });
    const latencyMs = Date.now() - startedAt;
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.cobalt) {
      return {
        ok: false,
        configured: true,
        url,
        httpStatus: res.status,
        latencyMs,
        error: data?.error?.code || `Instance merespons HTTP ${res.status} (bukan format Cobalt v10/v11).`,
      };
    }
    try { providersRepo.update('cobalt', { last_status: 'ok' }); } catch { /* ignore */ }
    return {
      ok: true,
      configured: true,
      url,
      httpStatus: res.status,
      latencyMs,
      version: data.cobalt.version || 'unknown',
      services: Array.isArray(data.cobalt.services) ? data.cobalt.services : [],
      branch: data.git?.branch || '',
      commit: data.git?.commit ? String(data.git.commit).slice(0, 8) : '',
      hasAuthKey: Boolean(apiKey),
    };
  } catch (err) {
    try { providersRepo.update('cobalt', { last_status: 'error' }); } catch { /* ignore */ }
    return {
      ok: false,
      configured: true,
      url,
      latencyMs: Date.now() - startedAt,
      error: `Gagal menjangkau Cobalt instance: ${err.message}`,
    };
  }
}

/**
 * Cobalt v10/v11 POST / client supporting all 5 official response types:
 * tunnel, redirect, picker, local-processing, and error.
 */
export async function downloadWithCobalt(targetUrl, {
  audioOnly = false,
  videoQuality = '720',
  audioFormat = 'mp3',
  alwaysProxy = false,
} = {}) {
  const cobalt = getCobaltConfig();
  if (!cobalt) {
    const err = new Error('Provider Cobalt belum dikonfigurasi. Deploy cobalt/Dockerfile di Railway atau atur COBALT_API_URL.');
    err.code = 'NEEDS_CONFIGURATION';
    throw err;
  }

  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': 'MEBIUS-Bot/3.5',
  };
  const auth = buildAuthHeader(cobalt.apiKey);
  if (auth) headers.Authorization = auth;

  const payload = {
    url: targetUrl,
    downloadMode: audioOnly ? 'audio' : 'auto',
    videoQuality: String(videoQuality),
    audioFormat: audioOnly ? audioFormat : undefined,
    alwaysProxy: Boolean(alwaysProxy),
    filenameStyle: 'pretty',
  };

  const res = await fetch(`${cobalt.url}/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(config.downloadTimeoutMs),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok || data.status === 'error') {
    try { providersRepo.update('cobalt', { last_status: 'error' }); } catch { /* ignore */ }
    const code = data?.error?.code || data?.text || `HTTP ${res.status}`;
    const err = new Error(`Cobalt error: ${code}`);
    err.cobaltCode = code;
    throw err;
  }

  const status = data.status;
  logger.debug('cobalt', 'response_status', `status=${status} url=${targetUrl.slice(0, 60)}`);

  if (status === 'tunnel' || status === 'redirect') {
    if (!data.url) throw new Error(`Cobalt (${status}) tidak mengembalikan URL.`);
    try { providersRepo.update('cobalt', { last_status: 'ok' }); } catch { /* ignore */ }
    return {
      status,
      mediaUrl: data.url,
      filename: data.filename || '',
      isTunnel: status === 'tunnel',
      cobaltOrigin: cobalt.origin,
      picker: null,
    };
  }

  if (status === 'picker') {
    const picker = Array.isArray(data.picker) ? data.picker : [];
    const mediaUrl = audioOnly
      ? (data.audio || picker[0]?.url)
      : (picker[0]?.url || data.audio);
    if (!mediaUrl) throw new Error('Cobalt picker kosong.');
    try { providersRepo.update('cobalt', { last_status: 'ok' }); } catch { /* ignore */ }
    return {
      status,
      mediaUrl,
      filename: audioOnly ? (data.audioFilename || 'audio.mp3') : (data.filename || ''),
      isTunnel: safeOrigin(mediaUrl) === cobalt.origin,
      cobaltOrigin: cobalt.origin,
      picker,
      extraImages: !audioOnly
        ? picker.filter((p) => p.type === 'photo' && p.url !== mediaUrl).map((p) => p.url).slice(0, 4)
        : [],
    };
  }

  if (status === 'local-processing') {
    const tunnels = Array.isArray(data.tunnel) ? data.tunnel : [];
    if (!tunnels.length) throw new Error('Cobalt local-processing tidak menyertakan stream tunnel.');
    try { providersRepo.update('cobalt', { last_status: 'ok' }); } catch { /* ignore */ }
    return {
      status,
      mediaUrl: tunnels[0],
      filename: data.output?.filename || 'cobalt-media',
      isTunnel: true,
      cobaltOrigin: cobalt.origin,
      tunnels,
      picker: null,
    };
  }

  // Fallback for legacy v7 instances returning { status: 'stream', url }
  if (data.url) {
    try { providersRepo.update('cobalt', { last_status: 'ok' }); } catch { /* ignore */ }
    return {
      status: status || 'legacy',
      mediaUrl: data.url,
      filename: data.filename || '',
      isTunnel: safeOrigin(data.url) === cobalt.origin,
      cobaltOrigin: cobalt.origin,
      picker: null,
    };
  }

  throw new Error(`Status Cobalt tidak dikenali: ${status || 'empty'}`);
}

/**
 * Downloads media buffer cleanly from Cobalt:
 * - Allows internal/private hostnames (e.g. http://cobalt.railway.internal:9000/tunnel?...)
 *   ONLY when the URL origin matches the exact user-configured COBALT_API_URL origin.
 * - Falls back to strict SSRF-safe fetch for all external CDN redirect URLs.
 */
export async function fetchFromCobaltResult(cobaltResult, fetchExternalFn, allowedMimePrefixes = ['video/', 'audio/', 'image/']) {
  let targetOrigin = '';
  try {
    targetOrigin = new URL(cobaltResult.mediaUrl).origin;
  } catch {
    throw new Error('URL media dari Cobalt tidak valid.');
  }

  if (cobaltResult.isTunnel && cobaltResult.cobaltOrigin && targetOrigin === cobaltResult.cobaltOrigin) {
    const res = await fetch(cobaltResult.mediaUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'MEBIUS-Bot/3.5' },
      signal: AbortSignal.timeout(Math.max(config.downloadTimeoutMs, 30000)),
    });
    if (!res.ok) throw new Error(`Gagal membaca stream tunnel Cobalt (HTTP ${res.status}).`);
    const mime = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const buf = Buffer.from(await res.arrayBuffer());
    const maxBytes = config.maxDownloadSizeMb * 1024 * 1024;
    if (buf.length > maxBytes) throw new Error(`Ukuran media Cobalt melebihi batas ${config.maxDownloadSizeMb} MB.`);
    return { buffer: buf, mime, sizeBytes: buf.length, finalUrl: cobaltResult.mediaUrl };
  }

  return fetchExternalFn(cobaltResult.mediaUrl, allowedMimePrefixes);
}
