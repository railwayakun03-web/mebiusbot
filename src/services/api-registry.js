import { getDb } from '../database/index.js';
import { providersRepo } from '../database/repositories.js';
import { logger } from '../utils/logger.js';

export function logApiCall({ providerName, serviceType = 'general', endpoint, method = 'GET', statusCode = null, ok = false, latencyMs = 0, errorMessage = null }) {
  try {
    getDb()
      .prepare(`
        INSERT INTO api_logs (provider_name, service_type, endpoint, method, status_code, ok, latency_ms, error_message)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        String(providerName || 'unknown'),
        String(serviceType || 'general'),
        String(endpoint || '').slice(0, 260),
        String(method || 'GET').slice(0, 10),
        statusCode,
        ok ? 1 : 0,
        Math.round(latencyMs || 0),
        errorMessage ? String(errorMessage).slice(0, 300) : null
      );
  } catch {
    // non-fatal
  }
}

export function listApiLogs({ limit = 100, provider = '' } = {}) {
  const safeLimit = Math.min(300, Math.max(10, Number.parseInt(limit, 10) || 100));
  if (provider) {
    return getDb()
      .prepare(`SELECT * FROM api_logs WHERE provider_name = ? ORDER BY id DESC LIMIT ?`)
      .all(provider, safeLimit);
  }
  return getDb()
    .prepare(`SELECT * FROM api_logs ORDER BY id DESC LIMIT ?`)
    .all(safeLimit);
}

/**
 * Verified free keyless translation via MyMemory REST API (5,000 chars/day anonymous).
 */
export async function translateWithMyMemory(text, targetLang = 'en', sourceLang = 'id') {
  const start = Date.now();
  const cleanSrc = normalizeLangCode(sourceLang);
  const cleanDst = normalizeLangCode(targetLang);
  const endpoint = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(String(text).slice(0, 480))}&langpair=${cleanSrc}|${cleanDst}`;
  try {
    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/2.0' },
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json().catch(() => ({}));
    const latencyMs = Date.now() - start;
    if (!res.ok || data?.responseStatus !== 200 || !data?.responseData?.translatedText) {
      const msg = data?.responseDetails || `HTTP ${res.status}`;
      logApiCall({ providerName: 'mymemory', serviceType: 'nlp', endpoint: 'api.mymemory.translated.net/get', statusCode: res.status, ok: false, latencyMs, errorMessage: msg });
      providersRepo.update('mymemory', { last_status: 'error' });
      throw new Error(`MyMemory gagal: ${msg}`);
    }
    logApiCall({ providerName: 'mymemory', serviceType: 'nlp', endpoint: 'api.mymemory.translated.net/get', statusCode: res.status, ok: true, latencyMs });
    providersRepo.update('mymemory', { last_status: 'ok' });
    return {
      text: data.responseData.translatedText,
      provider: 'MyMemory (Free API)',
      match: data.responseData.match,
      latencyMs,
    };
  } catch (err) {
    logApiCall({ providerName: 'mymemory', serviceType: 'nlp', endpoint: 'api.mymemory.translated.net/get', ok: false, latencyMs: Date.now() - start, errorMessage: err.message });
    throw err;
  }
}

/**
 * Verified free keyless grammar check via LanguageTool public REST API.
 */
export async function checkGrammarWithLanguageTool(text, language = 'auto') {
  const start = Date.now();
  const endpoint = 'https://api.languagetool.org/v2/check';
  try {
    const body = new URLSearchParams({ text: String(text).slice(0, 1500), language });
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'MEBIUS-Bot/2.0' },
      body,
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json().catch(() => ({}));
    const latencyMs = Date.now() - start;
    if (!res.ok || !Array.isArray(data?.matches)) {
      logApiCall({ providerName: 'languagetool', serviceType: 'nlp', endpoint, method: 'POST', statusCode: res.status, ok: false, latencyMs, errorMessage: `HTTP ${res.status}` });
      providersRepo.update('languagetool', { last_status: 'error' });
      throw new Error(`LanguageTool HTTP ${res.status}`);
    }
    logApiCall({ providerName: 'languagetool', serviceType: 'nlp', endpoint, method: 'POST', statusCode: res.status, ok: true, latencyMs });
    providersRepo.update('languagetool', { last_status: 'ok' });

    // Apply suggestions safely from right-to-left
    let corrected = String(text);
    const notes = [];
    const sorted = [...data.matches].sort((a, b) => b.offset - a.offset);
    for (const m of sorted.slice(0, 12)) {
      const rep = m.replacements?.[0]?.value;
      if (rep) {
        corrected = corrected.slice(0, m.offset) + rep + corrected.slice(m.offset + m.length);
        notes.push(`• ${m.message} → "${rep}"`);
      }
    }
    return {
      corrected,
      issuesCount: data.matches.length,
      notes: notes.reverse(),
      detectedLang: data.language?.name || language,
      provider: 'LanguageTool (Free Public API)',
      latencyMs,
    };
  } catch (err) {
    logApiCall({ providerName: 'languagetool', serviceType: 'nlp', endpoint, method: 'POST', ok: false, latencyMs: Date.now() - start, errorMessage: err.message });
    throw err;
  }
}

/**
 * Multi-provider health probe (used by API Center -> Health Check / Test button).
 */
export async function probeProviderHealth(providerName) {
  const p = providersRepo.getResolved(providerName);
  if (!p) throw new Error(`Provider "${providerName}" tidak ditemukan.`);
  const start = Date.now();

  try {
    let ok = false;
    let statusCode = 0;
    let detail = '';

    if (providerName === 'mymemory') {
      const r = await translateWithMyMemory('Hello', 'id', 'en');
      return { ok: true, statusCode: 200, latencyMs: r.latencyMs, detail: `Live: "Hello" → "${r.text}"` };
    }
    if (providerName === 'languagetool') {
      const r = await checkGrammarWithLanguageTool('I has a apple', 'en-US');
      return { ok: true, statusCode: 200, latencyMs: r.latencyMs, detail: `Live: ${r.issuesCount} koreksi terdeteksi` };
    }
    if (providerName === 'openmeteo') {
      const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=-6.2&longitude=106.8&current=temperature_2m', { signal: AbortSignal.timeout(9000) });
      statusCode = res.status;
      ok = res.ok;
      const d = await res.json().catch(() => ({}));
      detail = ok ? `Live: Jakarta ${d?.current?.temperature_2m}°C` : `HTTP ${statusCode}`;
    } else if (providerName === 'frankfurter') {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(9000) });
      statusCode = res.status;
      const d = await res.json().catch(() => ({}));
      ok = res.ok && d?.result === 'success';
      detail = ok ? `Live: 1 USD = Rp ${Math.round(d?.rates?.IDR || 0).toLocaleString('id-ID')}` : `HTTP ${statusCode}`;
    } else if (providerName === 'tinyurl') {
      const res = await fetch('https://tinyurl.com/api-create.php?url=https://mebiusbot.dpdns.org', { signal: AbortSignal.timeout(9000) });
      statusCode = res.status;
      const txt = await res.text().catch(() => '');
      ok = res.ok && txt.startsWith('http');
      detail = ok ? `Live: ${txt.trim()}` : `HTTP ${statusCode}`;
    } else if (providerName === 'tikwm') {
      const res = await fetch('https://www.tikwm.com/api/', { signal: AbortSignal.timeout(9000) });
      statusCode = res.status;
      ok = res.status > 0 && res.status < 500;
      detail = ok ? `Endpoint aktif (HTTP ${statusCode})` : `HTTP ${statusCode}`;
    } else if (providerName === 'fxtwitter') {
      const res = await fetch('https://api.fxtwitter.com/', { signal: AbortSignal.timeout(9000) });
      statusCode = res.status;
      ok = res.status > 0 && res.status < 500;
      detail = ok ? `Endpoint aktif (HTTP ${statusCode})` : `HTTP ${statusCode}`;
    } else if (providerName === 'jikan') {
      const res = await fetch('https://api.jikan.moe/v4/anime/1', { signal: AbortSignal.timeout(8000) });
      statusCode = res.status;
      ok = res.ok;
      detail = ok ? 'Live Jikan v4 OK' : `HTTP ${statusCode}`;
    } else {
      // Key-based or self-hosted providers
      if (!p.apiKey && !['ollama', 'custom_ai', 'cobalt', 'downloader_custom'].includes(providerName)) {
        return { ok: false, statusCode: 0, latencyMs: 0, detail: 'NEEDS CONFIGURATION: API Key belum diisi.' };
      }
      if (!p.endpoint_url) {
        return { ok: false, statusCode: 0, latencyMs: 0, detail: 'NEEDS CONFIGURATION: Endpoint URL belum diisi.' };
      }
      const res = await fetch(p.endpoint_url, { method: 'GET', signal: AbortSignal.timeout(7000) });
      statusCode = res.status;
      ok = res.status > 0 && res.status < 500;
      detail = ok ? `Host merespons (HTTP ${statusCode})` : `HTTP ${statusCode}`;
    }

    const latencyMs = Date.now() - start;
    logApiCall({ providerName, serviceType: p.service_type, endpoint: p.endpoint_url || providerName, statusCode, ok, latencyMs, errorMessage: ok ? null : detail });
    providersRepo.update(providerName, { last_status: ok ? 'ok' : 'error' });
    return { ok, statusCode, latencyMs, detail };
  } catch (err) {
    const latencyMs = Date.now() - start;
    logger.warn('api', 'health_check_failed', `${providerName}: ${err.message}`);
    logApiCall({ providerName, serviceType: p.service_type, endpoint: p.endpoint_url || providerName, ok: false, latencyMs, errorMessage: err.message });
    providersRepo.update(providerName, { last_status: 'error' });
    return { ok: false, statusCode: 0, latencyMs, detail: err.message };
  }
}

function normalizeLangCode(lang) {
  const s = String(lang || 'id').toLowerCase().trim();
  const map = {
    indonesia: 'id', indonesian: 'id', id: 'id',
    inggris: 'en', english: 'en', en: 'en',
    jepang: 'ja', japanese: 'ja', ja: 'ja',
    korea: 'ko', korean: 'ko', ko: 'ko',
    arab: 'ar', arabic: 'ar', ar: 'ar',
    jerman: 'de', german: 'de', de: 'de',
    prancis: 'fr', french: 'fr', fr: 'fr',
    spanyol: 'es', spanish: 'es', es: 'es',
    mandarin: 'zh', chinese: 'zh', zh: 'zh',
    melayu: 'ms', malay: 'ms', ms: 'ms',
    jawa: 'jv', jv: 'jv', sunda: 'su', su: 'su',
  };
  return map[s] || (s.length === 2 ? s : 'en');
}
