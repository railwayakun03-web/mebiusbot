import crypto from 'crypto';
import { adminRepo } from '../database/repositories.js';
import { timingSafeEqualStr } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

export const SESSION_COOKIE_NAME = 'mebius_sid';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const SESSION_REMEMBER_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function isRequestSecure(req) {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return proto === 'https';
}

export function getCookieOptions(req, maxAgeMs = SESSION_TTL_MS) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isRequestSecure(req),
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function parseSessionFromCookieHeader(cookieHeader) {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === SESSION_COOKIE_NAME && v) {
      return decodeURIComponent(v);
    }
  }
  return null;
}

export function requireAuth(req, res, next) {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return res.status(401).json({ ok: false, error: 'Autentikasi diperlukan. Silakan login terlebih dahulu.' });
  }
  const tokenHash = hashSessionToken(rawToken);
  const session = adminRepo.getSession(tokenHash);
  if (!session) {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return res.status(401).json({ ok: false, error: 'Sesi kedaluwarsa atau tidak valid. Silakan login ulang.' });
  }
  req.auth = {
    tokenHash,
    csrfToken: session.csrf_token,
    user: {
      id: session.user_id,
      username: session.username,
      role: session.role,
      mustChangePassword: Boolean(session.must_change_password),
    },
  };
  return next();
}

export function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const headerToken = String(req.headers['x-csrf-token'] || '');
  if (!req.auth?.csrfToken || !headerToken || !timingSafeEqualStr(headerToken, req.auth.csrfToken)) {
    logger.warn('security', 'csrf_rejected', `Token CSRF tidak valid pada ${req.method} ${req.originalUrl}`, null, req.auth?.user?.username || 'anon', req.ip);
    return res.status(403).json({ ok: false, error: 'Validasi CSRF gagal. Muat ulang halaman dashboard.' });
  }
  return next();
}
