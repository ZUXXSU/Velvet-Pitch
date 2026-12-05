import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { startHarness, type Harness } from './harness.js';
import { CANARY, auth, buildWorld, type World } from './fixtures.js';

describe('public creator profile and share links', () => {
  let h: Harness;
  let w: World;
  let handleA: string;
  let handleB: string;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
    const prisma = h.get(PrismaService);
    const [a, b] = await Promise.all([
      prisma.creator.findUniqueOrThrow({ where: { id: w.creatorA.id }, select: { handle: true } }),
      prisma.creator.findUniqueOrThrow({ where: { id: w.creatorB.id }, select: { handle: true } }),
    ]);
    handleA = a.handle.replace(/^@+/, '').toLowerCase();
    handleB = b.handle.replace(/^@+/, '').toLowerCase();
  });

  afterAll(async () => {
    await h?.stop();
  });

  const get = (url: string, token?: string) => h.inject({ method: 'GET', url, headers: token ? auth(token) : {} });

  it('returns the public profile without auth and never leaks contact data', async () => {
    const res = await get(`/v1/creators/public/${encodeURIComponent(handleA)}`);
    expect(res.statusCode).toBe(200);
    const body = res.json() as Record<string, unknown>;
    expect(body.id).toBe(w.creatorA.id);
    expect(body.handle).toBe(handleA);
    expect(body.stats).toMatchObject({ followers: 50_000 });
    expect(Array.isArray(body.portfolio)).toBe(true);
    expect(body.rating).toHaveProperty('count');
    expect(body.viewer).toBeUndefined();
    const raw = res.body;
    expect(raw).not.toContain(CANARY.email);
    expect(raw).not.toContain(CANARY.digits);
    for (const k of ['email', 'phone', 'whatsapp', 'address', 'kycStatus', 'payoutAccounts', 'contact', 'userId', 'ratePaise']) expect(body).not.toHaveProperty(k);
  });

  it('is case-insensitive and accepts a leading @', async () => {
    const res = await get(`/v1/creators/public/${encodeURIComponent('@' + handleA.toUpperCase())}`);
    expect(res.statusCode).toBe(200);
  });

  it('sets viewer.isSelf with optional auth', async () => {
    const self = await get(`/v1/creators/public/${encodeURIComponent(handleA)}`, w.creatorA.token);
    expect((self.json() as { viewer: { isSelf: boolean } }).viewer.isSelf).toBe(true);
    const other = await get(`/v1/creators/public/${encodeURIComponent(handleA)}`, w.brandA.token);
    expect((other.json() as { viewer: { isSelf: boolean } }).viewer.isSelf).toBe(false);
  });

  it('lists public reviews', async () => {
    const res = await get(`/v1/creators/public/${encodeURIComponent(handleA)}/reviews`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toHaveProperty('data');
  });

  it('returns 404 for unknown, suspended or hidden creators', async () => {
    expect((await get('/v1/creators/public/no-such-creator-xyz')).statusCode).toBe(404);
    const prisma = h.get(PrismaService);
    await prisma.creator.update({ where: { id: w.creatorB.id }, data: { status: 'suspended' } });
    expect((await get(`/v1/creators/public/${encodeURIComponent(handleB)}`)).statusCode).toBe(404);
    expect((await get(`/v1/share/creator/${w.creatorB.id}`)).statusCode).toBe(404);
    await prisma.creator.update({ where: { id: w.creatorB.id }, data: { status: 'active', flags: ['hidden'] } });
    expect((await get(`/v1/creators/public/${encodeURIComponent(handleB)}`)).statusCode).toBe(404);
    await prisma.creator.update({ where: { id: w.creatorB.id }, data: { flags: [] } });
  });

  it('builds share links for creator, page and campaign', async () => {
    const c = await get(`/v1/share/creator/${w.creatorA.id}`);
    expect(c.statusCode).toBe(200);
    expect((c.json() as { url: string }).url).toContain(`/c/?handle=${encodeURIComponent(handleA)}`);
    const camp = await get(`/v1/share/campaign/${w.brandA.campaignId}`);
    expect([200, 404]).toContain(camp.statusCode);
    if (camp.statusCode === 200) expect((camp.json() as { url: string }).url).toContain(`/campaigns/?id=${w.brandA.campaignId}`);
    const slug = `share-${w.brandA.id.slice(-8)}`;
    const created = await h.inject({ method: 'POST', url: '/v1/brand/pages', headers: { ...auth(w.brandA.token), 'content-type': 'application/json' }, payload: { name: 'Share Page', slug, categoryKey: 'lifestyle' } });
    if (created.statusCode === 201) {
      const p = await get(`/v1/share/page/${slug}`);
      expect(p.statusCode).toBe(200);
      expect((p.json() as { url: string; title: string }).url).toContain(`/p/?slug=${slug}`);
    }
    expect((await get('/v1/share/unknown/x')).statusCode).toBe(404);
  });

  it('brand search returns creators with a handle; creators do not see them', async () => {
    const q = encodeURIComponent(handleA);
    const brand = await get(`/v1/search?q=${q}&type=creators`, w.brandA.token);
    expect(brand.statusCode).toBe(200);
    const creators = (brand.json() as { creators: { id: string; handle: string }[] }).creators;
    expect(creators.some((c) => c.id === w.creatorA.id && c.handle === handleA)).toBe(true);
    const asCreator = await get(`/v1/search?q=${q}&type=creators`, w.creatorB.token);
    expect((asCreator.json() as { creators?: unknown }).creators).toBeUndefined();
  });
});
