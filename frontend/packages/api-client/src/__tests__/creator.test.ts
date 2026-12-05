import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureApiClient } from '../http';
import { creatorApi } from '../endpoints/creator';

function mockFetch(body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fn);
  return fn;
}
const call = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls[0] as unknown as [string, RequestInit];

describe('creator endpoints', () => {
  afterEach(() => vi.unstubAllGlobals());
  configureApiClient({ baseUrl: 'http://api.test/v1' });

  it('applies with an optional note', async () => {
    const fn = mockFetch({ application: { id: 'a1' }, creditsCharged: 1, balanceAfter: 4 });
    await creatorApi.apply('c1', 'hi');
    const [url, init] = call(fn);
    expect(url).toContain('/campaigns/c1/apply');
    expect(JSON.parse(String(init.body))).toEqual({ note: 'hi' });
  });

  it('submits content for an application', async () => {
    const fn = mockFetch({ id: 'a1' });
    await creatorApi.submit('a1', { url: 'https://instagram.com/p/x' });
    const [url, init] = call(fn);
    expect(url).toContain('/creator/applications/a1/submissions');
    expect(init.method).toBe('POST');
  });

  it('filters applications by status', async () => {
    const fn = mockFetch({ data: [], meta: {} });
    await creatorApi.applications({ status: 'shortlisted', page: 2 });
    expect(call(fn)[0]).toMatch(/\/creator\/applications\?status=shortlisted&page=2/);
  });

  it('updates settings with PUT', async () => {
    const fn = mockFetch({});
    await creatorApi.updateSettings({ notifications: { email: false } });
    expect(call(fn)[1].method).toBe('PUT');
  });

  it('connects a social platform', async () => {
    const fn = mockFetch({ authUrl: 'https://x' });
    await creatorApi.connectSocial('instagram');
    expect(call(fn)[0]).toContain('/creator/socials/instagram/connect');
  });
});
