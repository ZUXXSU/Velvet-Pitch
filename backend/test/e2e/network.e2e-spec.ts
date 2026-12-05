import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { StoriesService } from '../../src/modules/network/stories.service.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

describe('network: follows, stories, trending, suggestions', () => {
  let h: Harness;
  let w: World;
  let handleA: string;
  let handleB: string;
  let pageSlug: string;
  let pageId: string;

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
    pageSlug = `net-${randomUUID().slice(0, 8)}`;
    const page = await prisma.brandPage.create({
      data: { slug: pageSlug, name: 'Net Page', categoryKey: 'lifestyle', isTest: true, accounts: { create: { brandId: w.brandA.id, role: 'owner' } } },
    });
    pageId = page.id;
  });

  afterAll(async () => {
    await h?.stop();
  });

  const call = (method: 'GET' | 'POST' | 'DELETE', url: string, token?: string, payload?: unknown) =>
    h.inject({ method, url, headers: token ? auth(token) : {}, ...(payload ? { payload: payload as object } : {}) });

  it('creator follows creator, counts and lists update, notification sent', async () => {
    const prisma = h.get(PrismaService);
    const res = await call('POST', `/v1/creators/${handleB}/follow`, w.creatorA.token);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ following: true, followersCount: 1 });
    expect((await call('POST', `/v1/creators/${handleB}/follow`, w.creatorA.token)).json()).toMatchObject({ followersCount: 1 });
    const net = (await call('GET', `/v1/creators/public/${handleB}/network`, w.creatorA.token)).json() as Record<string, unknown>;
    expect(net).toMatchObject({ followersCount: 1, following: true, isSelf: false });
    const followers = (await call('GET', `/v1/creators/public/${handleB}/followers`)).json() as { data: Array<{ id: string; kind: string }> };
    expect(followers.data[0]).toMatchObject({ id: w.creatorA.id, kind: 'creator' });
    expect(JSON.stringify(followers)).not.toMatch(/email|phone/);
    const following = (await call('GET', `/v1/creators/public/${handleA}/following`)).json() as { data: Array<{ id: string }> };
    expect(following.data.map((d) => d.id)).toContain(w.creatorB.id);
    const n = await prisma.notification.findFirst({ where: { userId: w.creatorB.userId, title: 'New follower' } });
    expect(n).not.toBeNull();
    expect((await call('POST', `/v1/creators/${handleA}/follow`, w.creatorA.token)).statusCode).toBe(409);
  });

  it('brand follows a creator as its page and can unfollow', async () => {
    const res = await call('POST', `/v1/creators/${handleB}/follow`, w.brandA.token);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ followersCount: 2 });
    const followers = (await call('GET', `/v1/creators/public/${handleB}/followers`)).json() as { data: Array<{ kind: string; id: string }> };
    expect(followers.data.some((f) => f.kind === 'page' && f.id === pageId)).toBe(true);
    expect((await call('DELETE', `/v1/creators/${handleB}/follow`, w.brandA.token)).json()).toMatchObject({ following: false, followersCount: 1 });
    expect((await call('POST', `/v1/creators/${handleB}/follow`)).statusCode).toBe(401);
  });

  it('stories: create, strip, view, viewers, highlight, expire', async () => {
    const prisma = h.get(PrismaService);
    const key = `story/${w.creatorB.userId}/t/${randomUUID()}.jpg`;
    await prisma.upload.create({ data: { userId: w.creatorB.userId, purpose: 'story', bucket: 'public', key, contentType: 'image/jpeg', sizeBytes: 1000, status: 'uploaded', expiresAt: new Date(Date.now() + 3600_000) } });
    const created = await call('POST', '/v1/stories', w.creatorB.token, { mediaKey: key, mediaType: 'image', caption: 'hi' });
    expect(created.statusCode).toBe(201);
    const story = created.json() as { id: string; viewsCount: number };
    expect(story.viewsCount).toBe(0);
    const strip = (await call('GET', '/v1/stories/strip', w.creatorA.token)).json() as { data: Array<{ author: { id: string }; hasUnseen: boolean; stories: Array<{ viewsCount?: number }> }> };
    const ring = strip.data.find((r) => r.author.id === w.creatorB.id);
    expect(ring?.hasUnseen).toBe(true);
    expect(ring?.stories[0]?.viewsCount).toBeUndefined();
    expect((await call('POST', `/v1/stories/${story.id}/view`, w.creatorA.token)).statusCode).toBe(200);
    await call('POST', `/v1/stories/${story.id}/view`, w.creatorA.token);
    const viewers = (await call('GET', `/v1/stories/${story.id}/viewers`, w.creatorB.token)).json() as { count: number; data: Array<{ id: string }> };
    expect(viewers.count).toBe(1);
    expect(viewers.data[0]?.id).toBe(w.creatorA.id);
    expect((await call('GET', `/v1/stories/${story.id}/viewers`, w.creatorA.token)).statusCode).toBe(404);
    const hl = await call('POST', '/v1/highlights', w.creatorB.token, { title: 'Best', storyIds: [story.id] });
    expect(hl.statusCode).toBe(201);
    await prisma.story.update({ where: { id: story.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await h.get(StoriesService).expire();
    expect(expired.expired).toBeGreaterThanOrEqual(1);
    const active = (await call('GET', `/v1/stories/author/creator/${handleB}`)).json() as { data: unknown[] };
    expect(active.data).toHaveLength(0);
    const highlights = (await call('GET', `/v1/highlights/creator/${handleB}`)).json() as { data: Array<{ title: string; stories: unknown[] }> };
    expect(highlights.data[0]).toMatchObject({ title: 'Best' });
    expect(highlights.data[0]?.stories).toHaveLength(1);
  });

  it('brand page story requires a managed page', async () => {
    const prisma = h.get(PrismaService);
    const key = `story/${w.brandA.ownerId}/t/${randomUUID()}.jpg`;
    await prisma.upload.create({ data: { userId: w.brandA.ownerId, purpose: 'story', bucket: 'public', key, contentType: 'image/jpeg', sizeBytes: 1000, status: 'uploaded', expiresAt: new Date(Date.now() + 3600_000) } });
    expect((await call('POST', '/v1/stories', w.brandA.token, { mediaKey: key, mediaType: 'image', pageId: randomUUID() })).statusCode).toBe(403);
    const ok = await call('POST', '/v1/stories', w.brandA.token, { mediaKey: key, mediaType: 'image', pageId });
    expect(ok.statusCode).toBe(201);
    expect((await call('GET', `/v1/stories/author/page/${pageSlug}`)).json()).toMatchObject({ data: [{ author: { kind: 'page', id: pageId } }] });
  });

  it('trending, cities, similar and suggestions respond', async () => {
    const t = await call('GET', '/v1/trending?limit=5');
    expect(t.statusCode).toBe(200);
    expect(t.json()).toHaveProperty('creators');
    expect((await call('GET', '/v1/trending/cities')).statusCode).toBe(200);
    expect((await call('GET', '/v1/trending/city/Mumbai')).statusCode).toBe(200);
    expect((await call('GET', `/v1/creators/public/${handleA}/similar`)).statusCode).toBe(200);
    expect((await call('GET', `/v1/pages/${pageSlug}/similar`)).statusCode).toBe(200);
    const s = await call('GET', '/v1/network/suggestions', w.creatorA.token);
    expect(s.statusCode).toBe(200);
    expect((s.json() as { creators: Array<{ id: string }> }).creators.map((c) => c.id)).not.toContain(w.creatorB.id);
    expect((await call('GET', '/v1/network/suggestions')).statusCode).toBe(401);
  });
});
