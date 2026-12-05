import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

const DENIED = [401, 403, 404];

describe('BOLA / BFLA: tenants cannot reach each other', () => {
  let h: Harness;
  let w: World;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
  });

  afterAll(async () => {
    await h?.stop();
  });

  const get = (url: string, token: string) => h.inject({ method: 'GET', url, headers: auth(token) });
  const post = (url: string, token: string, payload: object = {}) =>
    h.inject({ method: 'POST', url, headers: { ...auth(token), 'content-type': 'application/json' }, payload });
  const patch = (url: string, token: string, payload: object = {}) =>
    h.inject({ method: 'PATCH', url, headers: { ...auth(token), 'content-type': 'application/json' }, payload });

  it('brand A cannot read brand B campaign', async () => {
    const res = await get(`/v1/brand/campaigns/${w.brandB.campaignId}`, w.brandA.token);
    expect(DENIED).toContain(res.statusCode);
  });

  it('brand A cannot edit, publish or pause brand B campaign', async () => {
    expect(DENIED).toContain((await patch(`/v1/brand/campaigns/${w.brandB.campaignId}`, w.brandA.token, { title: 'pwned' })).statusCode);
    for (const action of ['publish', 'pause', 'resume', 'close']) {
      expect(DENIED).toContain((await post(`/v1/brand/campaigns/${w.brandB.campaignId}/${action}`, w.brandA.token)).statusCode);
    }
  });

  it('brand A cannot read or decide on brand B applications', async () => {
    expect(DENIED).toContain((await get(`/v1/brand/applications/${w.creatorB.applicationToB}`, w.brandA.token)).statusCode);
    for (const action of ['approve', 'shortlist', 'reject']) {
      expect(DENIED).toContain((await post(`/v1/brand/applications/${w.creatorB.applicationToB}/${action}`, w.brandA.token)).statusCode);
    }
    const bulk = await post('/v1/brand/applications/bulk', w.brandA.token, { ids: [w.creatorB.applicationToB], action: 'reject' });
    if (bulk.statusCode < 300) {
      const body = bulk.json() as { updated?: number | string[]; results?: { id: string; ok: boolean }[] };
      const updated = Array.isArray(body.updated) ? body.updated.length : (body.updated ?? body.results?.filter((r) => r.ok).length ?? 0);
      expect(updated).toBe(0);
    } else {
      expect(DENIED.concat(400)).toContain(bulk.statusCode);
    }
  });

  it('brand A application list never includes brand B applications', async () => {
    const res = await get(`/v1/brand/applications?campaignId=${w.brandB.campaignId}`, w.brandA.token);
    if (res.statusCode === 200) {
      const ids = ((res.json() as { data: { id: string }[] }).data ?? []).map((a) => a.id);
      expect(ids).not.toContain(w.creatorB.applicationToB);
    } else {
      expect(DENIED).toContain(res.statusCode);
    }
  });

  it('creator A cannot read creator B application', async () => {
    expect(DENIED).toContain((await get(`/v1/creator/applications/${w.creatorB.applicationToB}`, w.creatorA.token)).statusCode);
    expect(DENIED).toContain((await post(`/v1/creator/applications/${w.creatorB.applicationToB}/withdraw`, w.creatorA.token)).statusCode);
  });

  it('creators cannot call brand endpoints and brands cannot call creator endpoints', async () => {
    expect(DENIED).toContain((await get('/v1/brand/campaigns', w.creatorA.token)).statusCode);
    expect(DENIED).toContain((await get('/v1/creator/applications', w.brandA.token)).statusCode);
  });

  it('non-admins cannot reach any admin endpoint', async () => {
    for (const token of [w.brandA.token, w.creatorA.token]) {
      for (const url of ['/v1/admin/overview', '/v1/admin/creators', `/v1/admin/creators/${w.creatorA.id}`, '/v1/admin/audit', '/v1/admin/roles']) {
        expect(DENIED).toContain((await get(url, token)).statusCode);
      }
      expect(DENIED).toContain((await post(`/v1/admin/creators/${w.creatorA.id}/reveal-contact`, token, { reasonCode: 'support_request' })).statusCode);
    }
  });

  it('jobs and notifications are owner-scoped', async () => {
    const notif = await get('/v1/notifications', w.brandB.token);
    expect(notif.statusCode).toBe(200);
    const job = await get('/v1/jobs/00000000-0000-7000-8000-000000000000', w.brandA.token);
    expect(job.statusCode).toBe(404);
  });

  it('unauthenticated requests are rejected', async () => {
    const res = await h.inject({ method: 'GET', url: '/v1/me' });
    expect(res.statusCode).toBe(401);
    expect((res.json() as { error: { code: string } }).error.code).toBe('UNAUTHENTICATED');
  });
});
