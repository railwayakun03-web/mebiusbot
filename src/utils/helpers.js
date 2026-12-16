export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (minutes > 0 || hours > 0 || days > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(' ');
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let idx = -1;
  let val = n;
  do {
    val /= 1024;
    idx++;
  } while (val >= 1024 && idx < units.length - 1);
  return `${val.toFixed(val >= 100 ? 0 : 2)} ${units[idx]}`;
}

export function normalizePhone(raw) {
  let digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  }
  return digits;
}

export function isValidWhatsAppPhone(digits) {
  return /^[1-9]\d{7,14}$/.test(digits);
}

export function phoneToJid(phone) {
  const clean = normalizePhone(phone);
  return clean ? `${clean}@s.whatsapp.net` : '';
}

export function jidToPhone(jid) {
  return String(jid || '').split('@')[0].split(':')[0].replace(/[^\d]/g, '');
}

export function isGroupJid(jid) {
  return typeof jid === 'string' && jid.endsWith('@g.us');
}

export function safeJsonParse(str, fallback = null) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function clamp(num, min, max, fallback = min) {
  const n = Number(num);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function pickRandom(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

export function isSafeRegex(pattern, maxLen = 120) {
  if (!pattern || typeof pattern !== 'string' || pattern.length > maxLen) return false;
  // Reject obvious catastrophic backtracking constructs
  if (/(\([^)]*[+*][^)]*\))[+*]/.test(pattern)) return false;
  if (/(\.\*){3,}/.test(pattern)) return false;
  try {
    // eslint-disable-next-line no-new
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
}

export function truncate(str, max = 200) {
  const s = String(str ?? '');
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

export function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function todayIsoDate(tz = 'Asia/Jakarta') {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
