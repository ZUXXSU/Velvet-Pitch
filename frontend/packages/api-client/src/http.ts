export interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: Record<string, unknown> };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  is(code: string): boolean {
    return this.code === code;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export function fieldErrors(e: unknown): Record<string, string> {
  if (!isApiError(e)) return {};
  const f = e.details.fields;
  if (f && typeof f === 'object') {
    return Object.fromEntries(Object.entries(f as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
  }
  return {};
}

export interface ApiClientConfig {
  baseUrl: string;
  onUnauthorized?: () => void;
  getLocale?: () => string | undefined;
}

const config: ApiClientConfig = { baseUrl: '/v1' };

export function configureApiClient(partial: Partial<ApiClientConfig>): void {
  Object.assign(config, partial);
}

export function getApiBaseUrl(): string {
  return config.baseUrl;
}

export type QueryValue = string | number | boolean | null | undefined | ReadonlyArray<string | number>;
export type Query = Record<string, QueryValue>;

export function buildQuery(query?: Query): string {
  if (!query) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) {
      for (const item of v as ReadonlyArray<string | number>) p.append(k, String(item));
    } else {
      p.append(k, String(v));
    }
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  skipRefresh?: boolean;
}

let refreshInFlight: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${config.baseUrl}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-Client': 'web', 'X-CSRF': '1', Accept: 'application/json' },
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        setTimeout(() => {
          refreshInFlight = null;
        }, 0);
      }
    })();
  }
  return refreshInFlight;
}

function isBodyInit(b: unknown): b is BodyInit {
  return (
    (typeof FormData !== 'undefined' && b instanceof FormData) ||
    (typeof Blob !== 'undefined' && b instanceof Blob) ||
    (typeof URLSearchParams !== 'undefined' && b instanceof URLSearchParams) ||
    b instanceof ArrayBuffer
  );
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const method = opts.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Client': 'web',
    ...opts.headers,
  };
  if (method !== 'GET') headers['X-CSRF'] = '1';
  const locale = config.getLocale?.();
  if (locale) headers['Accept-Language'] = locale;

  let body: BodyInit | undefined;
  if (opts.body !== undefined) {
    if (isBodyInit(opts.body)) {
      body = opts.body;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
  }
  const url = `${config.baseUrl}${path.startsWith('/') ? path : `/${path}`}${buildQuery(opts.query)}`;
  return fetch(url, { method, headers, body, credentials: 'include', signal: opts.signal });
}

async function toError(res: Response): Promise<ApiError> {
  let parsed: ApiErrorBody | null = null;
  try {
    parsed = (await res.json()) as ApiErrorBody;
  } catch {
    parsed = null;
  }
  const code = parsed?.error?.code ?? (res.status === 401 ? 'UNAUTHORIZED' : res.status === 403 ? 'FORBIDDEN' : `HTTP_${res.status}`);
  const message =
    parsed?.error?.message ??
    (res.status === 0 || res.status >= 500 ? 'The server is having trouble. Please try again.' : res.statusText || 'Request failed');
  return new ApiError(res.status, code, message, parsed?.error?.details ?? {});
}

let unauthorizedNotified = false;

export async function requestRaw(path: string, opts: RequestOptions = {}): Promise<Response> {
  let res: Response;
  try {
    res = await send(path, opts);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK_ERROR', 'You appear to be offline. Check your connection and try again.');
  }
  if (res.status === 401 && !opts.skipRefresh) {
    const ok = await refreshSession();
    if (ok) {
      res = await send(path, opts);
    }
    if (res.status === 401) {
      if (!unauthorizedNotified) {
        unauthorizedNotified = true;
        setTimeout(() => {
          unauthorizedNotified = false;
        }, 2000);
        config.onUnauthorized?.();
      }
      throw new ApiError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
    }
  }
  if (!res.ok) throw await toError(res);
  return res;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await requestRaw(path, opts);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export const http = {
  get: <T>(path: string, query?: Query, init?: Omit<RequestOptions, 'method' | 'query' | 'body'>) =>
    request<T>(path, { ...init, method: 'GET', query }),
  post: <T>(path: string, body?: unknown, init?: Omit<RequestOptions, 'method' | 'body'>) => request<T>(path, { ...init, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, init?: Omit<RequestOptions, 'method' | 'body'>) => request<T>(path, { ...init, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, init?: Omit<RequestOptions, 'method' | 'body'>) => request<T>(path, { ...init, method: 'PATCH', body }),
  del: <T>(path: string, init?: Omit<RequestOptions, 'method'>) => request<T>(path, { ...init, method: 'DELETE' }),
};
