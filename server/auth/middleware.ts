import { Request, Response, NextFunction } from 'express';
import { validateSession, SESSION_DURATION_MS } from './session.js';
import { ownerService } from './ownerService.js';
import { OwnerUser } from './session.js';

export const SESSION_COOKIE_NAME = 'leed_session';

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  partitioned: true,
  path: '/',
};

// Extend Express Request interface to include authenticated owner
declare global {
  namespace Express {
    interface Request {
      owner?: OwnerUser;
      sessionToken?: string;
    }
  }
}

export function setSessionCookie(res: Response, token: string): void {
  // Cross-origin iframe deployment in Google AI Studio requires SameSite=None, Secure, and Partitioned (CHIPS)
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: SESSION_DURATION_MS,
  } as any);
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    ...SESSION_COOKIE_OPTIONS,
  } as any);
}

export async function requireOwnerAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Extract both HTTP-only cookie and Authorization Bearer token so a stale cookie
  // never blocks a valid fresh Bearer session token (e.g. in partitioned iframe contexts).
  const cookieToken: string | undefined = req.cookies?.[SESSION_COOKIE_NAME]?.trim() || undefined;
  let bearerToken: string | undefined;
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const parsed = authHeader.substring(7).trim();
    if (parsed) bearerToken = parsed;
  }

  if (!cookieToken && !bearerToken) {
    res.status(401).json({
      error: 'Authentication required. Please log in as owner.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  try {
    let activeToken: string | undefined;
    let session = null;

    if (cookieToken) {
      session = await validateSession(cookieToken);
      if (session) {
        activeToken = cookieToken;
      }
    }

    if (!session && bearerToken && bearerToken !== cookieToken) {
      session = await validateSession(bearerToken);
      if (session) {
        activeToken = bearerToken;
        // Repair stale/missing session cookie to match the valid active session
        setSessionCookie(res, bearerToken);
      }
    }

    if (!session || !activeToken) {
      if (cookieToken) clearSessionCookie(res);
      res.status(401).json({
        error: 'Session expired or invalidated. Please log in again.',
        code: 'SESSION_EXPIRED',
      });
      return;
    }

    const owner = await ownerService.getOwnerBySession(session);
    if (!owner || !owner.isActive) {
      clearSessionCookie(res);
      res.status(403).json({
        error: 'Owner account is inactive or not found.',
        code: 'ACCOUNT_DISABLED',
      });
      return;
    }

    req.owner = owner;
    req.sessionToken = activeToken;
    next();
  } catch (err) {
    console.error('[Auth Middleware] Error verifying owner session:', err);
    res.status(500).json({
      error: 'Authentication verification encountered an internal error.',
      code: 'AUTH_INTERNAL_ERROR',
    });
  }
}
