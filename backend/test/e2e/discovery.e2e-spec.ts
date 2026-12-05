import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { SavedSearchesService } from '../../src/modules/discovery/saved-searches.service.js';
import { scoreMatch } from '../../src/modules/discovery/match.score.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

describe('discovery: match, search, saved searches, rates, trust, showcase', () => {
  let h: Harness;
  let w: World;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
  });

  afterAll(async () => {
    await h?.stop();
  });

  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, token?: string, payload?: unknown) =>
    h.inject({ method, url, headers: token ? auth(token) : {}, ...(payload ? { payload: payload as object } : {}) });

  it('scores deterministically with reasons', () => {
    const c = { categoryKey: 'beauty', city: 'Mumbai', state: 'Maharashtra', followers: 50_000, tier: 'micro', engagementRate: 5, ratingAverage: 5, completed: 4, approved: 0 };
    const k = { categoryKey: 'beauty', minFollowers: 10_000, minEngagement: 3, anyLocation: false, tiers: [], cities: ['Mumbai'], cityStates: ['Maharashtra'] };
    const m = scoreMatch(c, k);
    expect(m.score).toBe(100);
    expect(m.reasons).toHaveLength(6);
    expect(scoreMatch({ ...c, categoryKey: 'tech', city: 'Delhi', state: 'Delhi' }, k).score).toBeLessThan(60);
  });

  it('creator match endpoints and brand applicant matches', async () => {
    const r = await call('POST', '/v1/match/campaigns', w.creatorA.token, { campaignIds: [w.brandA.campaignId] });
    expect(r.statusCode).toBe(200);
    const m = (r.json() as { data: Record<string, { score: number }> }).data[w.brandA.campaignId]!;
    expect(m.score).toBeGreaterThanOrEqual(0);
    expect((await call('GET', `/v1/match/campaigns/${w.brandA.campaignId}`, w.creatorA.token)).statusCode).toBe(200);
    const b = await call('GET', `/v1/brand/campaigns/${w.brandA.campaignId}/matches`, w.brandA.token);
    expect(b.statusCode).toBe(200);
    expect(Object.keys((b.json() as { data: object }).data)).toContain(w.creatorA.applicationToA);
    expect((await call('GET', `/v1/brand/campaigns/${w.brandB.campaignId}/matches`, w.brandA.token)).statusCode).toBe(404);
    expect((await call('POST', '/v1/match/campaigns', w.brandA.token, { campaignIds: [w.brandA.campaignId] })).statusCode).toBe(403);
  });

  it('smart creator search with filters, no contact info', async () => {
    const r = await call('GET', '/v1/search?type=creators&minFollowers=0&sort=engagement&limit=20', w.brandA.token);
    expect(r.statusCode).toBe(200);
    const body = r.json() as { creators: { id: string; engagementRate: number }[] };
    expect(Array.isArray(body.creators)).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/email|phone/);
    expect((await call('GET', '/v1/search?type=pages', w.brandA.token)).statusCode).toBe(400);
  });

  it('saved searches CRUD + alert job', async () => {
    const created = await call('POST', '/v1/saved-searches', w.creatorA.token, { kind: 'campaigns', name: 'All', filters: {} });
    expect(created.statusCode).toBe(201);
    const id = (created.json() as { id: string }).id;
    expect((await call('POST', '/v1/saved-searches', w.creatorA.token, { kind: 'creators', name: 'x', filters: {} })).statusCode).toBe(400);
    const prisma = h.get(PrismaService);
    await prisma.savedSearch.update({ where: { id }, data: { lastCheckedAt: new Date(0) } });
    await prisma.campaign.update({ where: { id: w.brandA.campaignId }, data: { publishedAt: new Date() } });
    await h.get(SavedSearchesService).runAlerts();
    const list = (await call('GET', '/v1/saved-searches', w.creatorA.token)).json() as { data: { id: string; newCount: number }[] };
    expect(list.data.find((s) => s.id === id)).toBeTruthy();
    expect((await call('PATCH', `/v1/saved-searches/${id}`, w.creatorA.token, { alerts: false })).json()).toMatchObject({ alerts: false });
    expect((await call('GET', `/v1/saved-searches/${id}/results`, w.creatorA.token)).statusCode).toBe(200);
    expect((await call('DELETE', `/v1/saved-searches/${id}`, w.creatorB.token)).statusCode).toBe(404);
    expect((await call('DELETE', `/v1/saved-searches/${id}`, w.creatorA.token)).statusCode).toBe(200);
  });

  it('rate card + suggestions', async () => {
    const s = await call('GET', '/v1/creator/rate-card/suggestions', w.creatorA.token);
    expect(s.statusCode).toBe(200);
    expect((s.json() as { items: unknown[] }).items.length).toBe(6);
    const put = await call('PUT', '/v1/creator/rate-card', w.creatorA.token, { items: [{ deliverable: 'reel', minPaise: 500000 }] });
    expect(put.statusCode).toBe(200);
    expect((put.json() as { data: { minPaise: number }[] }).data[0]!.minPaise).toBe(500000);
  });

  it('trust summaries and showcase', async () => {
    const t = await call('GET', `/v1/trust/creators/${w.creatorA.id}`);
    expect(t.statusCode).toBe(200);
    expect(t.json()).toHaveProperty('breakdown');
    expect((await call('GET', `/v1/trust/brands/${w.brandA.id}`)).statusCode).toBe(200);
    const prisma = h.get(PrismaService);
    await prisma.application.update({ where: { id: w.creatorA.applicationToA }, data: { status: 'completed', completedAt: new Date() } });
    const sc = (await call('GET', `/v1/showcase/creators/${w.creatorA.id}`)).json() as { data: { applicationId: string }[] };
    expect(sc.data.map((d) => d.applicationId)).toContain(w.creatorA.applicationToA);
    expect((await call('PUT', `/v1/showcase/${w.creatorA.applicationToA}`, w.brandA.token, { hidden: true })).statusCode).toBe(200);
    const after = (await call('GET', `/v1/showcase/creators/${w.creatorA.id}`)).json() as { data: { applicationId: string }[] };
    expect(after.data.map((d) => d.applicationId)).not.toContain(w.creatorA.applicationToA);
    const mine = (await call('GET', '/v1/showcase/mine', w.creatorA.token)).json() as { data: { applicationId: string; hidden: boolean }[] };
    expect(mine.data.find((d) => d.applicationId === w.creatorA.applicationToA)).toBeTruthy();
  });
});
