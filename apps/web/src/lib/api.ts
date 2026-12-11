export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ??
  'http://localhost:3000/api';

const TOKEN_STORAGE_KEY = 'stubhouse_jwt';

/**
 * In-memory token is primary; localStorage mirror survives page reloads.
 * Security tradeoff: any XSS vulnerability on the same origin could read localStorage,
 * mitigated by strict CSP/helmet on API and avoiding dangerouslySetInnerHTML.
 */
let memoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function getToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    const stored = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (stored) {
      memoryToken = stored;
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function setToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 401) {
    setToken(null);
    if (unauthorizedHandler && !path.startsWith('/auth/')) {
      unauthorizedHandler();
    }
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  const json = text ? (JSON.parse(text) as unknown) : null;

  if (!res.ok) {
    const errBody = json as { error?: { code?: string; message?: string } } | null;
    const code = errBody?.error?.code ?? 'UNKNOWN_ERROR';
    const message = errBody?.error?.message ?? res.statusText ?? 'Request failed';
    throw new ApiError(res.status, code, message);
  }

  return json as T;
}
