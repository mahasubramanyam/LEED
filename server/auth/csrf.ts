import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { recordSecurityEvent } from '../security/securityEvents.js';
import { normalizeClientIp } from './rateLimit.js';

const CSRF_HEADER_NAME = 'x-leed-csrf-token';
const CSRF_COOKIE_NAME = 'leed_csrf';

export const CSRF_COOKIE_OPTIONS = {
  httpOnly: false, // Frontend reads this to attach x-leed-csrf-token header
  secure: true,
  sameSite: 'none' as const,
  partitioned: true,
  path: '/',
};

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function setCsrfCookie(res: Response, token: string): void {
  res.cookie(CSRF_COOKIE_NAME, token, {
    ...CSRF_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  } as any);
}

function normalizeHost(rawHost: string | null | undefined): string | null {
  if (!rawHost) return null;
  const trimmed = rawHost.trim().toLowerCase();
  if (!trimmed) return null;
  return trimmed.replace(/:(80|443)$/, '');
}

function extractHostHeader(value: string | string[] | undefined): string | null {
  if (!value) return null;
  const raw = Array.isArray(value) ? value[0] : value;
  const first = raw.split(',')[0]?.trim().toLowerCase();
  return normalizeHost(first);
}

/**
 * Validates Origin/Referer headers against Host (and trusted proxy X-Forwarded-Host / APP_URL)
 * headers to block cross-origin requests even behind reverse proxies like Nginx/Cloud Run/Render.
 */
export function validateSameOrigin(req: Request): boolean {
  const origin = req.headers['origin'];
  const referer = req.headers['referer'];
  const host = extractHostHeader(req.headers['host']);

  if (!host) return !origin && !referer;

  const allowedHosts = new Set<string>([host]);

  const trustProxyEnabled = Boolean((req as any).app?.get?.('trust proxy'));
  const isLoopbackUpstreamHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
  const remoteAddr = req.socket?.remoteAddress || '';
  const isLoopbackRemote =
    remoteAddr === '127.0.0.1' || remoteAddr === '::1' || remoteAddr === '::ffff:127.0.0.1';

  if (trustProxyEnabled || isLoopbackUpstreamHost || isLoopbackRemote) {
    const forwardedHost = extractHostHeader(req.headers['x-forwarded-host']);
    if (forwardedHost) {
      allowedHosts.add(forwardedHost);
    }
    const configuredAppUrl = process.env.APP_URL?.trim();
    if (configuredAppUrl) {
      try {
        const parsedAppUrl = new URL(configuredAppUrl);
        if (parsedAppUrl.protocol === 'http:' || parsedAppUrl.protocol === 'https:') {
          const appHost = normalizeHost(parsedAppUrl.host);
          if (appHost) allowedHosts.add(appHost);
        }
      } catch {
        // Ignore malformed APP_URL
      }
    }
  }

  if (origin) {
    try {
      const originHost = normalizeHost(new URL(origin).host);
      if (!originHost || !allowedHosts.has(originHost)) return false;
    } catch {
      return false;
    }
  }

  if (referer) {
    try {
      const refererHost = normalizeHost(new URL(referer).host);
      if (!refererHost || !allowedHosts.has(refererHost)) return false;
    } catch {
      return false;
    }
  }

  return true;
}

export function validateCsrf(req: Request, res: Response, next: NextFunction): void {
  // Safe HTTP methods do not require CSRF validation
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  // Cross-origin check
  if (!validateSameOrigin(req)) {
    recordSecurityEvent({
      category: 'csrf_blocked',
      severity: 'high',
      path: req.originalUrl || req.path,
      method: req.method,
      ip: normalizeClientIp(req),
      summary: 'Blocked cross-origin state-changing request (Origin/Referer mismatch)',
    });
    res.status(403).json({
      error: 'Cross-origin request blocked.',
      code: 'CSRF_CROSS_ORIGIN',
    });
    return;
  }

  // If request contains Bearer authorization in header, standard CSRF does not apply (browsers cannot inject custom auth headers via cross-site form POST)
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return next();
  }

  // Exempt only login (since users might not have a session yet), but still enforce same-origin above
  if (req.path === '/api/auth/login') {
    return next();
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = (req.headers[CSRF_HEADER_NAME] || req.headers['x-csrf-token']) as string | undefined;

  if (!cookieToken || !headerToken) {
    recordSecurityEvent({
      category: 'csrf_blocked',
      severity: 'warning',
      path: req.originalUrl || req.path,
      method: req.method,
      ip: normalizeClientIp(req),
      summary: 'Blocked request missing CSRF cookie or X-LEED-CSRF-TOKEN header',
    });
    res.status(403).json({
      error: 'CSRF token missing. Please refresh or provide X-LEED-CSRF-TOKEN header.',
      code: 'CSRF_MISSING',
    });
    return;
  }

  // Constant-time comparison
  const cookieBuf = Buffer.from(cookieToken);
  const headerBuf = Buffer.from(headerToken);

  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    recordSecurityEvent({
      category: 'csrf_blocked',
      severity: 'high',
      path: req.originalUrl || req.path,
      method: req.method,
      ip: normalizeClientIp(req),
      summary: 'Blocked request with invalid CSRF token',
    });
    res.status(403).json({
      error: 'Invalid CSRF token.',
      code: 'CSRF_INVALID',
    });
    return;
  }

  next();
}
