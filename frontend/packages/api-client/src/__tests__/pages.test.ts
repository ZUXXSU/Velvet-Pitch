import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureApiClient } from '../http';
import { brandPagesApi, feedApi, pagesApi, searchApi } from '../endpoints/pages';

function mockFetch(body: unknown, status = 200) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('pages endpoints', () => {
  afterEach(() => vi.unstubAllGlobals());
  configureApiClient({ baseUrl: 'http://api.test/v1' });

  it('passes the feed cursor and filters', async () => {
    const fn = mockFetch({ data: [], meta: { nextCursor: null, limit: 20 } });
    await feedApi.list({ q: 'glow', category: 'beauty', cursor: 'abc' });
    const url = String((fn.mock.calls[0] as unknown[])[0]);
    expect(url).toContain('/feed?');
    expect(url).toContain('q=glow');
    expect(url).toContain('category=beauty');
    expect(url).toContain('cursor=abc');
  });

  it('omits a null cursor', async () => {
    const fn = mockFetch({ data: [], meta: { nextCursor: null, limit: 20 } });
    await feedApi.list({ cursor: null });
    expect(String((fn.mock.calls[0] as unknown[])[0])).not.toContain('cursor');
  });

  it('searches with type and limit', async () => {
    const fn = mockFetch({ pages: [], campaigns: [] });
    await searchApi.search('kaya', 'pages', 5);
    expect(String((fn.mock.calls[0] as unknown[])[0])).toMatch(/\/search\?q=kaya&type=pages&limit=5/);
  });

  it('encodes page slugs and uses DELETE for unfollow', async () => {
    const fn = mockFetch({ following: false, followersCount: 1 });
    await pagesApi.unfollow('a b');
    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/pages/a%20b/follow');
    expect(init.method).toBe('DELETE');
  });

  it('links an account to a managed page', async () => {
    const fn = mockFetch({ id: 'p1' });
    await brandPagesApi.linkAccount('p1', { brandId: 'b2', role: 'editor' });
    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/brand/pages/p1/accounts');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ brandId: 'b2', role: 'editor' });
  });
});
