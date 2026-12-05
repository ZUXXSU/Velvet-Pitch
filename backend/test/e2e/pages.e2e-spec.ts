import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { startHarness, type Harness } from './harness.js';
import { CANARY, auth, buildWorld, type World } from './fixtures.js';

interface PageDto {
  id: string;
  slug: string;
  followersCount: number;
  following: boolean;
  myRole?: string;
  accounts?: { brandId: string; role: string }[];
  brands: { id: string }[];
}

describe('brand pages, feed, search, unified session', () => {
  let h: Harness;
  let w: World;
  let pageId: string;
  let slug: string;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
  });

  afterAll(async () => {
    await h?.stop();
  });

  const req = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, token?: string, payload?: object) =>
    h.inject({ method, url, headers: { ...(token ? auth(token) : {}), ...(payload ? { 'content-type': 'application/json' } : {}) }, payload });

  it('brand creates a page and is its owner', async () => {
    slug = `page-${randomUUID().slice(0, 8)}`;
    const res = await req('POST', '/v1/brand/pages', w.brandA.token, { name: 'Shared Label', slug, categoryKey: 'lifestyle', bio: 'Collabs', socials: { instagram: '@shared' } });
    expect(res.statusCode).toBe(201);
    const body = res.json() as PageDto;
    pageId = body.id;
    expect(body.myRole).toBe('owner');
    expect(body.accounts?.map((a) => a.brandId)).toEqual([w.brandA.id]);
    const dup = await req('POST', '/v1/brand/pages', w.brandB.token, { name: 'Copy', slug, categoryKey: 'lifestyle' });
    expect(dup.statusCode).toBe(409);
  });

  it('owner adds another brand account; that brand can edit but not manage accounts', async () => {
    const add = await req('POST', `/v1/brand/pages/${pageId}/accounts`, w.brandA.token, { brandId: w.brandB.id, role: 'editor' });
    expect(add.statusCode).toBe(200);
    const list = await req('GET', '/v1/brand/pages', w.brandB.token);
    expect((list.json() as { data: PageDto[] }).data.map((p) => p.id)).toContain(pageId);
    expect((await req('PATCH', `/v1/brand/pages/${pageId}`, w.brandB.token, { bio: 'Edited by B' })).statusCode).toBe(200);
    expect((await req('DELETE', `/v1/brand/pages/${pageId}/accounts/${w.brandA.id}`, w.brandB.token)).statusCode).toBe(403);
    expect((await req('POST', `/v1/brand/pages/${pageId}/accounts`, w.brandA.token, { brandId: w.brandA.id, role: 'editor' })).statusCode).toBe(409);
  });

  it('non-managing brands cannot see or edit the page', async () => {
    const prisma = h.get(PrismaService);
    await prisma.brandPageAccount.deleteMany({ where: { pageId, brandId: w.brandB.id } });
    expect((await req('GET', `/v1/brand/pages/${pageId}`, w.brandB.token)).statusCode).toBe(404);
    expect((await req('PATCH', `/v1/brand/pages/${pageId}`, w.brandB.token, { bio: 'x' })).statusCode).toBe(404);
  });

  it('campaign pageId must be a managed page', async () => {
    expect((await req('PATCH', `/v1/brand/campaigns/${w.brandB.campaignId}`, w.brandB.token, { pageId })).statusCode).toBe(403);
    const prisma = h.get(PrismaService);
    await prisma.campaign.update({ where: { id: w.brandA.campaignId }, data: { pageId } });
  });

  it('public page, page campaigns, feed and search work anonymously without contact leaks', async () => {
    const page = await req('GET', `/v1/pages/${slug}`);
    expect(page.statusCode).toBe(200);
    expect((page.json() as PageDto).following).toBe(false);
    const camps = await req('GET', `/v1/pages/${slug}/campaigns`);
    expect((camps.json() as { data: { id: string }[] }).data.map((c) => c.id)).toEqual([w.brandA.campaignId]);
    const feed = await req('GET', '/v1/feed?limit=50');
    expect(feed.statusCode).toBe(200);
    const search = await req('GET', '/v1/search?q=Shared%20Label');
    const s = search.json() as { pages: { id: string }[]; campaigns: { id: string }[] };
    expect(s.pages.map((p) => p.id)).toContain(pageId);
    expect(s.campaigns.map((c) => c.id)).toContain(w.brandA.campaignId);
    for (const raw of [page.body, camps.body, feed.body, search.body]) {
      expect(raw).not.toContain(CANARY.email);
      expect(raw).not.toContain(CANARY.digits);
    }
    expect((await req('GET', '/v1/pages/nope-not-here')).statusCode).toBe(404);
  });

  it('feed paginates with cursors', async () => {
    const first = (await req('GET', '/v1/feed?limit=1')).json() as { data: { id: string }[]; meta: { nextCursor: string | null } };
    expect(first.data).toHaveLength(1);
    expect(first.meta.nextCursor).toBeTruthy();
    const second = (await req('GET', `/v1/feed?limit=1&cursor=${first.meta.nextCursor}`)).json() as { data: { id: string }[] };
    expect(second.data[0]?.id).not.toBe(first.data[0]?.id);
    expect((await req('GET', '/v1/feed?cursor=zzz')).statusCode).toBe(400);
  });

  it('creator follows, saves and sees flags', async () => {
    const f = await req('POST', `/v1/pages/${slug}/follow`, w.creatorA.token);
    expect(f.json()).toEqual({ following: true, followersCount: 1 });
    expect((await req('POST', `/v1/pages/${slug}/follow`, w.creatorA.token)).json()).toEqual({ following: true, followersCount: 1 });
    expect(((await req('GET', `/v1/pages/${slug}`, w.creatorA.token)).json() as PageDto).following).toBe(true);
    const following = (await req('GET', '/v1/creator/following', w.creatorA.token)).json() as { data: { id: string }[] };
    expect(following.data.map((p) => p.id)).toContain(pageId);
    expect((await req('POST', `/v1/feed/${w.brandA.campaignId}/save`, w.creatorA.token)).json()).toEqual({ saved: true });
    const saved = (await req('GET', '/v1/feed/saved', w.creatorA.token)).json() as { data: { id: string; saved: boolean; hasApplied: boolean }[] };
    expect(saved.data).toHaveLength(1);
    expect(saved.data[0]).toMatchObject({ id: w.brandA.campaignId, saved: true, hasApplied: true });
    expect((await req('DELETE', `/v1/feed/${w.brandA.campaignId}/save`, w.creatorA.token)).json()).toEqual({ saved: false });
    expect((await req('DELETE', `/v1/pages/${slug}/follow`, w.creatorA.token)).json()).toEqual({ following: false, followersCount: 0 });
    expect((await req('POST', `/v1/pages/${slug}/follow`, w.brandA.token)).statusCode).toBe(403);
    expect((await req('POST', `/v1/pages/${slug}/follow`)).statusCode).toBe(401);
  });

  it('session endpoint routes creators and brand members', async () => {
    const c = (await req('GET', '/v1/me/session', w.creatorA.token)).json() as { roles: string[]; creator: { id: string } | null; brandMemberships: unknown[] };
    expect(c.roles).toEqual(['creator']);
    expect(c.creator?.id).toBe(w.creatorA.id);
    expect(c.brandMemberships).toEqual([]);
    const b = (await req('GET', '/v1/me/session', w.brandA.token)).json() as {
      roles: string[];
      primaryRole: string;
      brandMemberships: { brandId: string; active: boolean; pages: { id: string; role: string }[] }[];
    };
    expect(b.roles).toEqual(['brand']);
    expect(b.primaryRole).toBe('brand');
    expect(b.brandMemberships[0]).toMatchObject({ brandId: w.brandA.id, active: true });
    expect(b.brandMemberships[0]?.pages.map((p) => p.id)).toContain(pageId);
  });

  it('switch-brand re-issues tokens only for own memberships', async () => {
    const prisma = h.get(PrismaService);
    await prisma.brandMember.create({ data: { brandId: w.brandB.id, userId: w.brandA.ownerId, role: 'analyst' } });
    expect((await req('POST', '/v1/auth/switch-brand', w.creatorA.token, { brandId: w.brandB.id })).statusCode).toBe(403);
    const res = await req('POST', '/v1/auth/switch-brand', w.brandA.token, { brandId: w.brandB.id });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { accessToken: string; refreshToken: string; user: { brandId: string; brandRole: string } };
    expect(body.user).toMatchObject({ brandId: w.brandB.id, brandRole: 'analyst' });
    const refreshed = (await req('POST', '/v1/auth/refresh', undefined, { refreshToken: body.refreshToken })).json() as { user: { brandId: string } };
    expect(refreshed.user.brandId).toBe(w.brandB.id);
    const other = randomUUID();
    expect((await req('POST', '/v1/auth/switch-brand', body.accessToken, { brandId: other })).statusCode).toBe(403);
  });
});
