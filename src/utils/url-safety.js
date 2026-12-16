import dns from 'dns/promises';
import net from 'net';
import { config } from '../config.js';

const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'metadata.internal', '0.0.0.0']);

export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    if (low === '::1' || low === '::') return true;
    if (low.startsWith('fc') || low.startsWith('fd')) return true;
    if (low.startsWith('fe80') || low.startsWith('ff')) return true;
    if (low.startsWith('::ffff:')) return isPrivateIp(low.slice(7));
    return false;
  }
  return true;
}

export async function validateSafeHttpUrl(rawUrl, { resolveDns = true } = {}) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { valid: false, reason: 'Format URL tidak valid. Gunakan awalan http:// atau https://' };
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { valid: false, reason: `Protokol "${parsed.protocol}" tidak diizinkan. Hanya http/https.` };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { valid: false, reason: 'Hostname lokal/internal diblokir demi keamanan (SSRF guard).' };
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      return { valid: false, reason: 'Alamat IP privat/loopback diblokir demi keamanan.' };
    }
    return { valid: true, url: parsed, ips: [hostname] };
  }
  if (resolveDns) {
    try {
      const records = await dns.lookup(hostname, { all: true });
      const ips = records.map((r) => r.address);
      if (ips.length === 0) {
        return { valid: false, reason: 'DNS tidak menghasilkan alamat IP.' };
      }
      for (const ip of ips) {
        if (isPrivateIp(ip)) {
          return { valid: false, reason: 'Domain mengarah ke alamat IP privat/internal (diblokir).' };
        }
      }
      return { valid: true, url: parsed, ips };
    } catch (err) {
      return { valid: false, reason: `Gagal resolve DNS untuk ${hostname}: ${err.code || err.message}` };
    }
  }
  return { valid: true, url: parsed, ips: [] };
}

export async function safeFetch(url, options = {}) {
  const timeoutMs = options.timeoutMs || config.downloadTimeoutMs;
  const maxRedirects = options.maxRedirects ?? 4;
  const maxBytes = options.maxBytes || config.maxDownloadSizeMb * 1024 * 1024;
  let currentUrl = String(url);

  for (let i = 0; i <= maxRedirects; i++) {
    const check = await validateSafeHttpUrl(currentUrl, { resolveDns: options.resolveDns !== false });
    if (!check.valid) {
      throw new Error(check.reason);
    }
    const res = await fetch(check.url.toString(), {
      method: options.method || 'GET',
      headers: {
        'User-Agent': options.userAgent || 'MEBIUS-Bot/1.0 (+https://mebiusbot.dpdns.org)',
        ...(options.headers || {}),
      },
      body: options.body,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect tanpa header Location.');
      currentUrl = new URL(loc, check.url).toString();
      continue;
    }

    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength && contentLength > maxBytes) {
      throw new Error(`Ukuran file (${Math.round(contentLength / 1048576)} MB) melebihi batas maksimal ${Math.round(maxBytes / 1048576)} MB.`);
    }

    return { response: res, finalUrl: currentUrl };
  }
  throw new Error('Terlalu banyak redirect.');
}

export async function readBodyWithLimit(response, maxBytes = config.maxDownloadSizeMb * 1024 * 1024) {
  if (!response.body) {
    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.length > maxBytes) {
      throw new Error(`Ukuran unduhan melebihi batas ${Math.round(maxBytes / 1048576)} MB.`);
    }
    return buf;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`Ukuran unduhan melebihi batas maksimal ${Math.round(maxBytes / 1048576)} MB.`);
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}

export function detectMagicMime(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return 'image/gif';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') return 'video/mp4';
  if (buf.subarray(0, 3).toString('ascii') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') return 'audio/ogg';
  if (buf.subarray(0, 4).toString('ascii') === '%PDF') return 'application/pdf';
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'video/webm';
  return null;
}
