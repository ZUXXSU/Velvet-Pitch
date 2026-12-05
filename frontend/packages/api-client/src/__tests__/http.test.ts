import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as HttpNs from '../http';

type Http = typeof HttpNs;

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

let mod: Http;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  vi.resetModules();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  mod = await import('../http');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function headersOf(call: number): Record<string, string> {
  return (fetchMock.mock.calls[call]![1] as RequestInit).headers as Record<string, string>;
}

describe('buildQuery', () => {
  it('skips empty values and repeats array params', () => {
    expect(mod.buildQuery({ a: 1, b: '', c: null, d: undefined, e: ['x', 'y'], f: false })).toBe('?a=1&e=x&e=y&f=false');
  });

  it('returns an empty string without params', () => {
    expect(mod.buildQuery()).toBe('');
    expect(mod.buildQuery({ a: undefined })).toBe('');
  });
});

describe('request headers', () => {
  it('sends X-Client and credentials but no CSRF header on GET', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await mod.http.get('/things', { page: 2 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/v1/things?page=2');
    expect((init as RequestInit).credentials).toBe('include');
    expect(headersOf(0)['X-Client']).toBe('web');
    expect(headersOf(0)['X-CSRF']).toBeUndefined();
  });

  it.each(['post', 'put', 'patch'] as const)('sends X-CSRF and JSON body on %s', async (m) => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    await mod.http[m]('/things', { a: 1 });
    expect(headersOf(0)['X-CSRF']).toBe('1');
    expect(headersOf(0)['Content-Type']).toBe('application/json');
    expect((fetchMock.mock.calls[0]![1] as RequestInit).body).toBe('{"a":1}');
  });

  it('sends X-CSRF on delete', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(mod.http.del('/things/1')).resolves.toBeUndefined();
    expect(headersOf(0)['X-CSRF']).toBe('1');
  });

  it('adds Accept-Language from getLocale and honours configured baseUrl', async () => {
    mod.configureApiClient({ baseUrl: '/api', getLocale: () => 'hi' });
    fetchMock.mockResolvedValueOnce(json(200, {}));
    await mod.http.get('x');
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/x');
    expect(headersOf(0)['Accept-Language']).toBe('hi');
  });

  it('does not JSON-encode FormData bodies', async () => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    const fd = new FormData();
    fd.append('f', 'v');
    await mod.http.post('/upload', fd);
    expect((fetchMock.mock.calls[0]![1] as RequestInit).body).toBe(fd);
    expect(headersOf(0)['Content-Type']).toBeUndefined();
  });
});

describe('error handling', () => {
  it('maps the error envelope into ApiError', async () => {
    fetchMock.mockResolvedValueOnce(json(422, { error: { code: 'VALIDATION', message: 'Bad input', details: { fields: { email: 'invalid' } } } }));
    const err = await mod.http.post('/x', {}).catch((e: unknown) => e);
    expect(mod.isApiError(err)).toBe(true);
    const e = err as InstanceType<typeof mod.ApiError>;
    expect(e.status).toBe(422);
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toBe('Bad input');
    expect(e.is('VALIDATION')).toBe(true);
    expect(mod.fieldErrors(e)).toEqual({ email: 'invalid' });
  });

  it('falls back to HTTP_<status> and a friendly message for non-JSON 500s', async () => {
    fetchMock.mockResolvedValueOnce(new Response('boom', { status: 500 }));
    const e = (await mod.http.get('/x').catch((x: unknown) => x)) as InstanceType<typeof mod.ApiError>;
    expect(e.code).toBe('HTTP_500');
    expect(e.message).toMatch(/trouble/);
  });

  it('maps network failure to NETWORK_ERROR with status 0', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('failed'));
    const e = (await mod.http.get('/x').catch((x: unknown) => x)) as InstanceType<typeof mod.ApiError>;
    expect(e.status).toBe(0);
    expect(e.code).toBe('NETWORK_ERROR');
  });

  it('rethrows AbortError untouched', async () => {
    fetchMock.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'));
    const e = await mod.http.get('/x').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DOMException);
  });

  it('returns undefined for 204 and empty bodies', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }));
    await expect(mod.http.get('/a')).resolves.toBeUndefined();
    await expect(mod.http.get('/b')).resolves.toBeUndefined();
  });

  it('fieldErrors returns an empty object for non ApiError values', () => {
    expect(mod.fieldErrors(new Error('x'))).toEqual({});
  });
});

describe('refresh on 401', () => {
  it('refreshes once then retries the original request', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHORIZED' } }))
      .mockResolvedValueOnce(json(200, {}))
      .mockResolvedValueOnce(json(200, { v: 1 }));
    await expect(mod.http.get('/me')).resolves.toEqual({ v: 1 });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/v1/me', '/v1/auth/refresh', '/v1/me']);
    const refreshInit = fetchMock.mock.calls[1]![1] as RequestInit;
    expect(refreshInit.method).toBe('POST');
    expect((refreshInit.headers as Record<string, string>)['X-CSRF']).toBe('1');
  });

  it('shares a single in-flight refresh across concurrent 401s', async () => {
    let refreshCalls = 0;
    const retried = new Set<string>();
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/v1/auth/refresh') {
        refreshCalls++;
        await new Promise((r) => setTimeout(r, 10));
        return json(200, {});
      }
      if (!retried.has(url)) {
        retried.add(url);
        return json(401, {});
      }
      return json(200, { url });
    });
    const results = await Promise.all([mod.http.get('/a'), mod.http.get('/b'), mod.http.get('/c')]);
    expect(refreshCalls).toBe(1);
    expect(results).toEqual([{ url: '/v1/a' }, { url: '/v1/b' }, { url: '/v1/c' }]);
  });

  it('notifies onUnauthorized once and throws SESSION_EXPIRED when refresh fails', async () => {
    const onUnauthorized = vi.fn();
    mod.configureApiClient({ onUnauthorized });
    fetchMock.mockImplementation(async (url: string) => (url === '/v1/auth/refresh' ? json(401, {}) : json(401, {})));
    const results = await Promise.all([mod.http.get('/a').catch((e: unknown) => e), mod.http.get('/b').catch((e: unknown) => e)]);
    for (const r of results) {
      expect(r).toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
    }
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not refresh when skipRefresh is set', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Wrong password' } }));
    const e = (await mod.http.post('/auth/login', {}, { skipRefresh: true }).catch((x: unknown) => x)) as InstanceType<typeof mod.ApiError>;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(e.code).toBe('INVALID_CREDENTIALS');
  });

  it('treats a network failure during refresh as a failed refresh', async () => {
    fetchMock.mockResolvedValueOnce(json(401, {})).mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(json(401, {}));
    const e = (await mod.http.get('/me').catch((x: unknown) => x)) as InstanceType<typeof mod.ApiError>;
    expect(e.code).toBe('SESSION_EXPIRED');
  });
});
