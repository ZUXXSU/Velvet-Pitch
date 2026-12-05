import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { startHarness, type Harness } from './harness.js';
import { CANARY, auth, buildWorld, type World } from './fixtures.js';

describe('creator tools', () => {
  let h: Harness;
  let w: World;
  let handle: string;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
    const c = await h.get(PrismaService).creator.findUniqueOrThrow({ where: { id: w.creatorA.id }, select: { handle: true } });
    handle = c.handle.replace(/^@+/, '').toLowerCase();
  });

  afterAll(async () => {
    await h?.stop();
  });

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, token?: string, payload?: unknown) =>
    h.inject({ method, url, headers: token ? auth(token) : {}, ...(payload !== undefined ? { payload: payload as object } : {}) });

  it('serves a media kit with a public web version and no contact data', async () => {
    const res = await call('GET', '/v1/creator-tools/media-kit', w.creatorA.token);
    expect(res.statusCode).toBe(200);
    const kit = res.json() as { token: string; shareUrl: string; data: { rateCard: unknown[]; contactUrl: string } };
    expect(kit.shareUrl).toContain(`/mk/?t=${kit.token}`);
    expect(kit.data.rateCard.length).toBeGreaterThan(0);
    const pub = await call('GET', `/v1/creator-tools/public/media-kit/${kit.token}`);
    expect(pub.statusCode).toBe(200);
    expect(pub.body).not.toContain(CANARY.email);
    expect(pub.body).not.toContain(CANARY.digits);
    expect((await call('GET', '/v1/creator-tools/media-kit', w.brandA.token)).statusCode).toBe(403);
  });

  it('manages calendar entries and serves an ics feed', async () => {
    const startsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const created = await call('POST', '/v1/creator-tools/calendar', w.creatorA.token, { title: 'Reel drop', startsAt, remindMinutesBefore: 60 });
    expect(created.statusCode).toBe(201);
    const id = (created.json() as { id: string }).id;
    const list = await call('GET', `/v1/creator-tools/calendar?from=${new Date().toISOString()}&to=${new Date(Date.now() + 10 * 86_400_000).toISOString()}`, w.creatorA.token);
    expect((list.json() as { items: { id: string }[] }).items.some((i) => i.id === id)).toBe(true);
    const upd = await call('PATCH', `/v1/creator-tools/calendar/${id}`, w.creatorA.token, { done: true });
    expect((upd.json() as { done: boolean }).done).toBe(true);
    expect((await call('PATCH', `/v1/creator-tools/calendar/${id}`, w.creatorB.token, { done: false })).statusCode).toBe(404);
    const feed = (await call('GET', '/v1/creator-tools/calendar/feed', w.creatorA.token)).json() as { token: string };
    const ics = await call('GET', `/v1/creator-tools/ics/${feed.token}.ics`);
    expect(ics.statusCode).toBe(200);
    expect(ics.headers['content-type']).toContain('text/calendar');
    expect(ics.body).toContain('SUMMARY:Reel drop');
    const rotated = (await call('POST', '/v1/creator-tools/calendar/feed/rotate', w.creatorA.token)).json() as { token: string };
    expect((await call('GET', `/v1/creator-tools/ics/${feed.token}.ics`)).statusCode).toBe(404);
    expect(rotated.token).not.toBe(feed.token);
    expect((await call('DELETE', `/v1/creator-tools/calendar/${id}`, w.creatorA.token)).statusCode).toBe(204);
  });

  it('summarises earnings and exports csv', async () => {
    const res = await call('GET', '/v1/creator-tools/earnings', w.creatorA.token);
    expect(res.statusCode).toBe(200);
    const e = res.json() as { fy: string; monthly: unknown[] };
    expect(e.monthly).toHaveLength(12);
    const csv = await call('GET', `/v1/creator-tools/earnings/export?fy=${e.fy}&format=csv`, w.creatorA.token);
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body).toContain('TOTAL');
  });

  it('runs link-in-bio with ordering, theme gating and click analytics', async () => {
    const a = (await call('POST', '/v1/creator-tools/bio/links', w.creatorA.token, { title: 'Shop', url: 'https://example.com/a' })).json() as { id: string };
    const b = (await call('POST', '/v1/creator-tools/bio/links', w.creatorA.token, { title: 'Blog', url: 'https://example.com/b' })).json() as { id: string };
    expect((await call('POST', '/v1/creator-tools/bio/links', w.creatorA.token, { title: 'Bad', url: 'javascript:alert(1)' })).statusCode).toBe(400);
    const order = await call('PUT', '/v1/creator-tools/bio/links/order', w.creatorA.token, { ids: [b.id, a.id] });
    expect((order.json() as { links: { id: string }[] }).links[0]!.id).toBe(b.id);
    expect((await call('PUT', '/v1/creator-tools/bio/theme', w.creatorA.token, { theme: 'noir' })).statusCode).toBe(402);
    expect((await call('POST', `/v1/creator-tools/public/bio/links/${a.id}/click`)).statusCode).toBe(204);
    const pub = (await call('GET', `/v1/creator-tools/public/bio/${handle}`)).json() as { theme: string; links: { id: string }[]; flair: { pro: boolean } };
    expect(pub.theme).toBe('velvet');
    expect(pub.links.map((l) => l.id)).toEqual([b.id, a.id]);
    expect(pub.flair.pro).toBe(false);
    const stats = (await call('GET', '/v1/creator-tools/bio/analytics', w.creatorA.token)).json() as { total: number };
    expect(stats.total).toBe(1);
  });

  it('returns flair for creator ids', async () => {
    const res = await call('GET', `/v1/creator-tools/flair?ids=${w.creatorA.id},${w.creatorB.id}`, w.brandA.token);
    expect(res.statusCode).toBe(200);
    expect(Object.keys((res.json() as { items: Record<string, unknown> }).items)).toHaveLength(2);
  });
});
