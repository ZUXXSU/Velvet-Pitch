import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, createWorld, type World } from './fixtures.js';

describe('BOLA / tenant isolation for marketplace endpoints', () => {
  let w: World;

  beforeAll(async () => {
    w = await createWorld();
  }, 120_000);

  afterAll(async () => {
    await w?.close();
  });

  it('brand B cannot read brand A campaigns', async () => {
    for (const url of [
      `/v1/brand/campaigns/${w.campaignId}`,
      `/v1/brand/campaigns/${w.campaignId}/delegation`,
      `/v1/brand/campaigns/${w.campaignId}/posts`,
    ]) {
      const res = await call(w.app, 'GET', url, w.otherBrandOwner.token);
      expect(res.status, url).toBe(404);
    }
    const list = await call(w.app, 'GET', '/v1/brand/campaigns', w.otherBrandOwner.token);
    expect(list.status).toBe(200);
    const ids = (list.body as { data: Array<{ id: string }> }).data.map((c) => c.id);
    expect(ids).not.toContain(w.campaignId);
  });

  it('brand B cannot mutate brand A campaigns', async () => {
    const calls: Array<['POST' | 'PATCH' | 'PUT', string, unknown]> = [
      ['PATCH', `/v1/brand/campaigns/${w.campaignId}`, { guidelines: 'hijack' }],
      ['POST', `/v1/brand/campaigns/${w.campaignId}/pause`, {}],
      ['POST', `/v1/brand/campaigns/${w.campaignId}/close`, {}],
      ['PUT', `/v1/brand/campaigns/${w.campaignId}/delegation`, { delegateToVelvet: false, autoApprove: true, minFollowers: 0 }],
    ];
    for (const [method, url, body] of calls) {
      const res = await call(w.app, method, url, w.otherBrandOwner.token, body);
      expect(res.status, `${method} ${url}`).toBe(404);
    }
    const campaign = await w.prisma.campaign.findUniqueOrThrow({ where: { id: w.campaignId } });
    expect(campaign.status).toBe('live');
    expect(campaign.guidelines).not.toBe('hijack');
  });

  it('brand B cannot read or decide brand A applications', async () => {
    const get = await call(w.app, 'GET', `/v1/brand/applications/${w.applicationId}`, w.otherBrandOwner.token);
    expect(get.status).toBe(404);
    for (const action of ['approve', 'shortlist', 'reject']) {
      const res = await call(w.app, 'POST', `/v1/brand/applications/${w.applicationId}/${action}`, w.otherBrandOwner.token, {});
      expect(res.status, action).toBe(404);
    }
    const list = await call(w.app, 'GET', `/v1/brand/applications?campaignId=${w.campaignId}`, w.otherBrandOwner.token);
    expect(list.status).toBe(200);
    expect((list.body as { data: unknown[] }).data).toHaveLength(0);
    const bulk = await call(w.app, 'POST', '/v1/brand/applications/bulk', w.otherBrandOwner.token, { ids: [w.applicationId], action: 'reject' });
    expect(bulk.status).toBe(200);
    const result = bulk.body as { updated: string[]; failed: Array<{ id: string; code: string }> };
    expect(result.updated).toHaveLength(0);
    expect(result.failed[0]?.code).toBe('NOT_FOUND');
    const app = await w.prisma.application.findUniqueOrThrow({ where: { id: w.applicationId } });
    expect(app.status).toBe('applied');
  });

  it('analyst is read-only', async () => {
    const read = await call(w.app, 'GET', `/v1/brand/applications/${w.applicationId}`, w.brandAnalyst.token);
    expect(read.status).toBe(200);
    for (const [method, url, body] of [
      ['POST', `/v1/brand/applications/${w.applicationId}/shortlist`, {}],
      ['POST', `/v1/brand/applications/${w.applicationId}/reject`, {}],
      ['POST', '/v1/brand/applications/bulk', { ids: [w.applicationId], action: 'shortlist' }],
      ['PATCH', `/v1/brand/campaigns/${w.campaignId}`, { guidelines: 'analyst edit' }],
      ['POST', '/v1/brand/team/invites', [{ email: 'x@brand.test', role: 'owner' }]],
    ] as Array<['POST' | 'PATCH', string, unknown]>) {
      const res = await call(w.app, method, url, w.brandAnalyst.token, body);
      expect(res.status, `${method} ${url}`).toBe(403);
    }
  });

  it('brand owner cannot manage members of another brand', async () => {
    const patch = await call(w.app, 'PATCH', `/v1/brand/team/${w.brandAnalyst.memberId}`, w.otherBrandOwner.token, { role: 'owner' });
    expect(patch.status).toBe(404);
    const del = await call(w.app, 'DELETE', `/v1/brand/team/${w.brandAnalyst.memberId}`, w.otherBrandOwner.token);
    expect(del.status).toBe(404);
  });

  it('last owner cannot be removed or demoted', async () => {
    const demote = await call(w.app, 'PATCH', `/v1/brand/team/${w.brandOwner.memberId}`, w.brandOwner.token, { role: 'analyst' });
    expect(demote.status).toBe(409);
    expect((demote.body as { error: { code: string } }).error.code).toBe('LAST_OWNER');
    const remove = await call(w.app, 'DELETE', `/v1/brand/team/${w.brandOwner.memberId}`, w.brandOwner.token);
    expect(remove.status).toBe(409);
  });

  it('creator cannot read or act on another creator’s application', async () => {
    const base = `/v1/creator/applications/${w.otherApplicationId}`;
    expect((await call(w.app, 'GET', base, w.creator.token)).status).toBe(404);
    expect((await call(w.app, 'GET', `${base}/metrics`, w.creator.token)).status).toBe(404);
    expect((await call(w.app, 'POST', `${base}/withdraw`, w.creator.token, {})).status).toBe(404);
    expect(
      (await call(w.app, 'POST', `${base}/submissions`, w.creator.token, { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })).status,
    ).toBe(404);
    const app = await w.prisma.application.findUniqueOrThrow({ where: { id: w.otherApplicationId } });
    expect(app.status).toBe('applied');
  });

  it('creator applications list only contains own applications', async () => {
    const res = await call(w.app, 'GET', '/v1/creator/applications', w.creator.token);
    expect(res.status).toBe(200);
    const ids = (res.body as { data: Array<{ id: string }> }).data.map((a) => a.id);
    expect(ids).toContain(w.applicationId);
    expect(ids).not.toContain(w.otherApplicationId);
  });

  it('cross-kind access is denied', async () => {
    expect((await call(w.app, 'GET', '/v1/brand/applications', w.creator.token)).status).toBe(403);
    expect((await call(w.app, 'GET', '/v1/brand/campaigns', w.creator.token)).status).toBe(403);
    expect((await call(w.app, 'GET', '/v1/creator/applications', w.brandOwner.token)).status).toBe(403);
    expect((await call(w.app, 'POST', `/v1/campaigns/${w.campaignId}/apply`, w.brandOwner.token, {})).status).toBe(403);
    expect((await call(w.app, 'GET', '/v1/creator/profile', w.brandOwner.token)).status).toBe(403);
  });

  it('unauthenticated access is denied', async () => {
    expect((await call(w.app, 'GET', '/v1/brand/applications')).status).toBe(401);
    expect((await call(w.app, 'GET', '/v1/campaigns')).status).toBe(401);
    expect((await call(w.app, 'GET', '/v1/creator/credits')).status).toBe(401);
  });

  it('duplicate apply is rejected and credits are charged once', async () => {
    const before = await call(w.app, 'GET', '/v1/creator/credits', w.creator.token);
    const res = await call(w.app, 'POST', `/v1/campaigns/${w.campaignId}/apply`, w.creator.token, {});
    expect(res.status).toBe(409);
    expect((res.body as { error: { code: string } }).error.code).toBe('ALREADY_APPLIED');
    const after = await call(w.app, 'GET', '/v1/creator/credits', w.creator.token);
    expect((after.body as { balance: number }).balance).toBe((before.body as { balance: number }).balance);
    const spends = await w.prisma.creditLedger.count({ where: { reason: 'application_spend', applicationId: w.applicationId } });
    expect(spends).toBe(1);
  });

  it('blocked brand campaigns are hidden from the creator', async () => {
    const block = await call(w.app, 'POST', '/v1/creator/blocked-brands', w.otherCreator.token, { brandId: w.brandOwner.brandId });
    expect(block.status).toBe(200);
    const list = await call(w.app, 'GET', '/v1/campaigns', w.otherCreator.token);
    const ids = (list.body as { data: Array<{ id: string }> }).data.map((c) => c.id);
    expect(ids).not.toContain(w.campaignId);
    expect((await call(w.app, 'GET', `/v1/campaigns/${w.campaignId}`, w.otherCreator.token)).status).toBe(404);
    expect((await call(w.app, 'POST', `/v1/campaigns/${w.campaignId}/apply`, w.otherCreator.token, {})).status).toBe(404);
  });

  it('withdraw before review refunds credits exactly once', async () => {
    const before = (await call(w.app, 'GET', '/v1/creator/credits', w.otherCreator.token)).body as { balance: number };
    const res = await call(w.app, 'POST', `/v1/creator/applications/${w.otherApplicationId}/withdraw`, w.otherCreator.token, {});
    expect(res.status).toBe(200);
    const after = (await call(w.app, 'GET', '/v1/creator/credits', w.otherCreator.token)).body as { balance: number };
    expect(after.balance).toBe(before.balance + 25);
    const again = await call(w.app, 'POST', `/v1/creator/applications/${w.otherApplicationId}/withdraw`, w.otherCreator.token, {});
    expect(again.status).toBe(409);
  });
});
