/**
 * Shared client API fetch helper attaching in-memory Owner Bearer token and CSRF headers
 * for third-party iframe resilience without persisting credentials in browser storage.
 */

let inMemorySessionToken: string | null = null;
let inMemoryCsrfToken: string | null = null;

function clearLegacyStorageToken(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem('leed_session_token');
    }
  } catch {
    // Ignore storage access errors in restricted/partitioned iframe contexts
  }
}

export function setSessionToken(token: string | null | undefined): void {
  inMemorySessionToken = typeof token === 'string' && token.trim().length > 0 ? token.trim() : null;
  clearLegacyStorageToken();
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

export function clearSessionToken(): void {
  inMemorySessionToken = null;
  clearLegacyStorageToken();
}

export function getCsrfToken(): string {
  try {
    const match = typeof document !== 'undefined' ? document.cookie.match(/leed_csrf=([^;]+)/) : null;
    if (match && match[1]) {
      inMemoryCsrfToken = match[1];
      return match[1];
    }
  } catch {
    // Ignore cookie access errors in restricted contexts
  }
  return inMemoryCsrfToken || '';
}

async function ensureCsrfToken(): Promise<string> {
  const existing = getCsrfToken();
  if (existing) return existing;
  try {
    const res = await fetch('/api/auth/csrf', { credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.csrfToken === 'string' && data.csrfToken) {
        inMemoryCsrfToken = data.csrfToken;
        return data.csrfToken;
      }
    }
  } catch {
    // Ignore network probe error and proceed
  }
  return '';
}

export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers || {});
  const method = (options.method || 'GET').toUpperCase();

  const token = getSessionToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
    const csrf = getCsrfToken() || (!token ? await ensureCsrfToken() : '');
    if (csrf && !headers.has('x-leed-csrf-token')) {
      headers.set('x-leed-csrf-token', csrf);
    }
  }

  return fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });
}
