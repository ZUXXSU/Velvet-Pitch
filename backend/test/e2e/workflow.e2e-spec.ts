import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

describe('workflow: messaging, drafts, board', () => {
  let h: Harness;
  let w: World;
  let convId: string;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
  });

  afterAll(async () => {
    await h?.stop();
  });

  const call = (method: 'GET' | 'POST', url: string, token: string, payload?: unknown) =>
    h.inject({ method, url, headers: auth(token), ...(payload !== undefined ? { payload: payload as Record<string, unknown> } : {}) });

  it('opens a conversation for shortlisted applications only', async () => {
    const res = await call('GET', '/v1/brand/conversations', w.brandA.token);
    expect(res.statusCode).toBe(200);
    const data = (res.json() as { data: Array<{ id: string; applicationId: string }> }).data;
    const conv = data.find((c) => c.applicationId === w.creatorA.applicationToA);
    expect(conv).toBeTruthy();
    convId = conv!.id;
    const b = await call('GET', '/v1/brand/conversations', w.brandB.token);
    expect((b.json() as { data: unknown[] }).data.find((c) => (c as { applicationId: string }).applicationId === w.creatorB.applicationToB)).toBeUndefined();
  });

  it('masks contact details before hire, tracks unread and read receipts', async () => {
    const sent = await call('POST', `/v1/creator/conversations/${convId}/messages`, w.creatorA.token, { body: 'call me at 9876543210 or me@mail.test' });
    expect(sent.statusCode).toBe(201);
    const msg = sent.json() as { body: string; masked: boolean };
    expect(msg.masked).toBe(true);
    expect(msg.body).not.toContain('9876543210');
    expect(msg.body).not.toContain('me@mail.test');
    const unread = await call('GET', '/v1/brand/conversations/unread', w.brandA.token);
    expect((unread.json() as { count: number }).count).toBeGreaterThan(0);
    await call('POST', `/v1/brand/conversations/${convId}/read`, w.brandA.token);
    const after = await call('GET', '/v1/brand/conversations/unread', w.brandA.token);
    expect((after.json() as { count: number }).count).toBe(0);
    const thread = await call('GET', `/v1/creator/conversations/${convId}`, w.creatorA.token);
    expect((thread.json() as { counterpartLastReadAt: string | null }).counterpartLastReadAt).not.toBeNull();
  });

  it('typing indicator, brief, block and BOLA', async () => {
    await call('POST', `/v1/creator/conversations/${convId}/typing`, w.creatorA.token);
    const t = await call('GET', `/v1/brand/conversations/${convId}`, w.brandA.token);
    expect((t.json() as { counterpartTyping: boolean }).counterpartTyping).toBe(true);
    const brief = await call('POST', `/v1/brand/conversations/${convId}/brief`, w.brandA.token);
    expect((brief.json() as { kind: string }).kind).toBe('brief');
    expect((await call('GET', `/v1/brand/conversations/${convId}`, w.brandB.token)).statusCode).toBe(404);
    expect((await call('GET', `/v1/creator/conversations/${convId}`, w.creatorB.token)).statusCode).toBe(404);
    await call('POST', `/v1/creator/conversations/${convId}/block`, w.creatorA.token, { blocked: true });
    const blocked = await call('POST', `/v1/brand/conversations/${convId}/messages`, w.brandA.token, { body: 'hi' });
    expect(blocked.statusCode).toBe(409);
    expect((await call('POST', `/v1/brand/conversations/${convId}/block`, w.brandA.token, { blocked: false })).statusCode).toBe(403);
    await call('POST', `/v1/creator/conversations/${convId}/block`, w.creatorA.token, { blocked: false });
  });

  it('board maps statuses to columns and moves cards', async () => {
    const board = await call('GET', `/v1/brand/campaigns/${w.brandA.campaignId}/board`, w.brandA.token);
    expect(board.statusCode).toBe(200);
    const cols = (board.json() as { columns: Record<string, Array<{ applicationId: string }>> }).columns;
    expect(cols.shortlisted!.map((c) => c.applicationId)).toContain(w.creatorA.applicationToA);
    const moved = await call('POST', '/v1/brand/board/move', w.brandA.token, { applicationIds: [w.creatorA.applicationToA], to: 'hired' });
    expect((moved.json() as { ok: string[] }).ok).toEqual([w.creatorA.applicationToA]);
    const again = await call('GET', `/v1/brand/campaigns/${w.brandA.campaignId}/board`, w.brandA.token);
    expect((again.json() as { columns: Record<string, Array<{ applicationId: string }>> }).columns.hired!.map((c) => c.applicationId)).toContain(w.creatorA.applicationToA);
    const foreign = await call('POST', '/v1/brand/board/move', w.brandA.token, { applicationIds: [w.creatorB.applicationToB], to: 'shortlisted' });
    expect((foreign.json() as { failed: unknown[] }).failed).toHaveLength(1);
    const unmasked = await call('POST', `/v1/creator/conversations/${convId}/messages`, w.creatorA.token, { body: 'now hired: 9876543210' });
    expect((unmasked.json() as { masked: boolean }).masked).toBe(false);
  });

  it('draft review: comments, request changes, approve, versions', async () => {
    const prisma = h.get(PrismaService);
    const draft = await prisma.contentDraft.create({
      data: { applicationId: w.creatorA.applicationToA, version: 1, caption: 'v1', mediaKeys: ['https://example.test/a.png'], mediaTypes: ['image/png'] },
    });
    const c = await call('POST', `/v1/brand/drafts/${draft.id}/comments`, w.brandA.token, { body: 'Tighten the hook', timestampSec: 2.5 });
    expect(c.statusCode).toBe(201);
    expect((await call('POST', `/v1/brand/drafts/${draft.id}/request-changes`, w.brandA.token, { note: 'Show the label' })).statusCode).toBe(200);
    expect((await call('POST', `/v1/brand/drafts/${draft.id}/approve`, w.brandB.token)).statusCode).toBe(404);
    expect((await call('POST', `/v1/brand/drafts/${draft.id}/approve`, w.brandA.token)).statusCode).toBe(200);
    const list = await call('GET', `/v1/creator/applications/${w.creatorA.applicationToA}/drafts`, w.creatorA.token);
    const body = list.json() as { data: Array<{ status: string; comments: Array<{ timestampSec: number | null }> }> };
    expect(body.data[0]!.status).toBe('approved');
    expect(body.data[0]!.comments.some((x) => x.timestampSec === 2.5)).toBe(true);
  });
});
