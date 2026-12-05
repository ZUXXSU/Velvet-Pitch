import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

describe('posts, engagement and mentions', () => {
  let h: Harness;
  let w: World;
  let prisma: PrismaService;
  let pageId: string;
  let slug: string;
  let handleB: string;
  let creatorPostId: string;
  let pagePostId: string;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
    prisma = h.get(PrismaService);
    slug = `social-${randomUUID().slice(0, 8)}`;
    const page = await prisma.brandPage.create({ data: { slug, name: `Social ${slug}`, categoryKey: 'lifestyle', accounts: { create: { brandId: w.brandA.id, role: 'owner' } } } });
    pageId = page.id;
    const b = await prisma.creator.findUniqueOrThrow({ where: { id: w.creatorB.id }, select: { handle: true } });
    handleB = b.handle.replace(/^@+/, '').toLowerCase();
  });

  afterAll(async () => {
    await h?.stop();
  });

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, token?: string, payload?: unknown) =>
    h.inject({ method, url, headers: token ? auth(token) : {}, ...(payload !== undefined ? { payload: payload as object } : {}) });

  it('lets a creator post with a mention and notifies the mentioned creator', async () => {
    const res = await call('POST', '/v1/posts', w.creatorA.token, { text: `Hello @${handleB} and @${slug}!` });
    expect(res.statusCode).toBe(201);
    const post = res.json() as { id: string; author: { type: string }; mentions: { type: string }[]; viewer: { canEdit: boolean } };
    creatorPostId = post.id;
    expect(post.author.type).toBe('creator');
    expect(post.mentions.map((m) => m.type).sort()).toEqual(['creator', 'page']);
    expect(post.viewer.canEdit).toBe(true);
    const n = await prisma.notification.count({ where: { userId: w.creatorB.userId, type: 'social', title: 'You were mentioned' } });
    expect(n).toBe(1);
  });

  it('requires asPageId with editor access for brand posts', async () => {
    expect((await call('POST', '/v1/posts', w.brandA.token, { text: 'x' })).statusCode).toBe(400);
    expect((await call('POST', '/v1/posts', w.brandB.token, { text: 'x', asPageId: pageId })).statusCode).toBe(403);
    const ok = await call('POST', '/v1/posts', w.brandA.token, { text: 'Page post', asPageId: pageId });
    expect(ok.statusCode).toBe(201);
    pagePostId = (ok.json() as { id: string }).id;
    const list = await call('GET', `/v1/posts?page=${slug}`);
    expect((list.json() as { data: { id: string }[] }).data.map((p) => p.id)).toContain(pagePostId);
    expect((await call('PATCH', `/v1/posts/${pagePostId}`, w.creatorA.token, { text: 'hack' })).statusCode).toBe(403);
  });

  it('batches reaction notifications', async () => {
    expect((await call('PUT', `/v1/posts/${creatorPostId}/reaction`, w.creatorB.token, { type: 'fire' })).statusCode).toBe(200);
    const r = await call('PUT', `/v1/posts/${creatorPostId}/reaction`, w.brandA.token, { type: 'heart' });
    expect((r.json() as { counts: { reactions: number; byType: Record<string, number> } }).counts).toMatchObject({ reactions: 2, byType: { fire: 1, heart: 1 } });
    const notes = await prisma.notification.findMany({ where: { userId: w.creatorA.userId, type: 'social', title: 'New reactions' } });
    expect(notes).toHaveLength(1);
    expect(notes[0]!.body).toContain('and 1 other');
    const un = await call('DELETE', `/v1/posts/${creatorPostId}/reaction`, w.brandA.token);
    expect((un.json() as { counts: { reactions: number } }).counts.reactions).toBe(1);
  });

  it('supports one level of replies and moderation by the post owner', async () => {
    const c = await call('POST', `/v1/posts/${creatorPostId}/comments`, w.creatorB.token, { text: 'Nice' });
    expect(c.statusCode).toBe(201);
    const cid = (c.json() as { id: string }).id;
    const reply = await call('POST', `/v1/posts/${creatorPostId}/comments`, w.creatorA.token, { text: 'Thanks', parentId: cid });
    expect(reply.statusCode).toBe(201);
    const rid = (reply.json() as { id: string }).id;
    expect((await call('POST', `/v1/posts/${creatorPostId}/comments`, w.creatorB.token, { text: 'deep', parentId: rid })).statusCode).toBe(422);
    const list = await call('GET', `/v1/posts/${creatorPostId}/comments`);
    const top = (list.json() as { data: { id: string; repliesCount: number; replies: unknown[] }[] }).data[0]!;
    expect(top.repliesCount).toBe(1);
    expect(top.replies).toHaveLength(1);
    expect((await call('DELETE', `/v1/comments/${cid}`, w.brandB.token)).statusCode).toBe(403);
    expect((await call('DELETE', `/v1/comments/${cid}`, w.creatorA.token)).statusCode).toBe(200);
    const post = await call('GET', `/v1/posts/${creatorPostId}`);
    expect((post.json() as { counts: { comments: number } }).counts.comments).toBe(0);
  });

  it('shares and reports posts', async () => {
    const s = await call('GET', `/v1/share/post/${creatorPostId}`);
    expect(s.statusCode).toBe(200);
    expect((s.json() as { url: string }).url).toContain(`/posts/?id=${creatorPostId}`);
    const rep = await call('POST', '/v1/reports', w.creatorB.token, { targetType: 'post', targetId: pagePostId, reason: 'spam' });
    expect(rep.statusCode).toBe(201);
  });

  it('suggests mentions and lets the author delete', async () => {
    const sug = await call('GET', `/v1/mentions/suggest?q=${slug.slice(0, 8)}`, w.creatorA.token);
    expect((sug.json() as { data: { key: string }[] }).data.map((d) => d.key)).toContain(slug);
    expect((await call('DELETE', `/v1/posts/${creatorPostId}`, w.creatorA.token)).statusCode).toBe(200);
    expect((await call('GET', `/v1/posts/${creatorPostId}`)).statusCode).toBe(404);
  });
});
