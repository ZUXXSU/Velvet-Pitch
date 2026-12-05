import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { SessionService } from '../../src/modules/core/auth/session.service.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

describe('brand tools: templates, roi, agencies', () => {
  let h: Harness;
  let w: World;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
  });

  afterAll(async () => {
    await h?.stop();
  });

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, token: string, payload?: unknown) =>
    h.inject({ method, url, headers: auth(token), ...(payload !== undefined ? { payload: payload as Record<string, unknown> } : {}) });

  it('saves, uses and duplicates campaigns without applicants', async () => {
    const prisma = h.get(PrismaService);
    await prisma.campaignDeliverable.create({ data: { campaignId: w.brandA.campaignId, label: '1 reel', position: 0 } });
    const t = await call('POST', '/v1/brand/templates', w.brandA.token, { campaignId: w.brandA.campaignId, name: 'My playbook' });
    expect(t.statusCode).toBe(201);
    const tpl = t.json() as { id: string; brief: { deliverables: unknown[]; budgetPaise: number } };
    expect(tpl.brief.deliverables).toHaveLength(1);
    expect(tpl.brief.budgetPaise).toBe(2_500_000);
    expect((await call('POST', '/v1/brand/templates', w.brandB.token, { campaignId: w.brandA.campaignId, name: 'Steal' })).statusCode).toBe(404);
    expect((await call('POST', `/v1/brand/templates/${tpl.id}/use`, w.brandB.token, {})).statusCode).toBe(404);
    const used = await call('POST', `/v1/brand/templates/${tpl.id}/use`, w.brandA.token, { title: 'From template' });
    expect(used.statusCode).toBe(201);
    const dup = await call('POST', `/v1/brand/campaigns/${w.brandA.campaignId}/duplicate`, w.brandA.token);
    expect(dup.statusCode).toBe(201);
    const copy = await prisma.campaign.findUniqueOrThrow({ where: { id: (dup.json() as { campaignId: string }).campaignId }, include: { applications: true, deliverables: true } });
    expect(copy.status).toBe('draft');
    expect(copy.applications).toHaveLength(0);
    expect(copy.deliverables).toHaveLength(1);
    const list = await call('GET', '/v1/brand/templates?scope=mine', w.brandA.token);
    expect((list.json() as { items: unknown[] }).items.length).toBeGreaterThan(0);
    expect(((await call('GET', '/v1/brand/templates?scope=mine', w.brandB.token)).json() as { items: unknown[] }).items).toHaveLength(0);
  });

  it('reports roi with anonymized benchmark and gated export', async () => {
    const prisma = h.get(PrismaService);
    await prisma.campaignMetricsDaily.create({ data: { campaignId: w.brandA.campaignId, brandId: w.brandA.id, date: new Date(new Date().toISOString().slice(0, 10)), views: 5000n, reach: 4000n, engagement: 400n, spendPaise: 100_000n, posts: 1 } });
    const r = await call('GET', '/v1/brand/roi?range=30d', w.brandA.token);
    expect(r.statusCode).toBe(200);
    const body = r.json() as { totals: { spendPaise: number; cpePaise: number; reach: number }; benchmark: Record<string, unknown> };
    expect(body.totals.spendPaise).toBe(100_000);
    expect(body.totals.cpePaise).toBe(250);
    expect(JSON.stringify(body.benchmark)).not.toContain(w.brandB.id);
    expect((await call('GET', `/v1/brand/roi/campaigns/${w.brandA.campaignId}`, w.brandB.token)).statusCode).toBe(404);
    const exp = await call('POST', '/v1/brand/roi/export', w.brandA.token, { format: 'csv' });
    expect([200, 402]).toContain(exp.statusCode);
  });

  it('agency member sees all brands and is limited by per-brand permissions', async () => {
    const prisma = h.get(PrismaService);
    const sessions = h.get(SessionService);
    const email = `agency-${randomUUID().slice(0, 8)}@agency.test`;
    const u = await prisma.user.create({ data: { kind: 'brand_member', name: 'Agency', email } });
    await prisma.brandMember.create({ data: { brandId: w.brandA.id, userId: u.id, role: 'campaign_manager' } });
    await prisma.brandMember.create({ data: { brandId: w.brandB.id, userId: u.id, role: 'campaign_manager' } });
    await prisma.brandAgencyGrant.create({ data: { brandId: w.brandB.id, email, agencyName: 'Glow', permissions: ['brand.read', 'campaign.read', 'report.read'] } });
    const tA = (await sessions.issue(u.id, ['pwd'], { clientType: 'mobile' }, { brandId: w.brandA.id })).accessToken;
    const tB = (await sessions.issue(u.id, ['pwd'], { clientType: 'mobile' }, { brandId: w.brandB.id })).accessToken;
    const brands = await call('GET', '/v1/brand/agency/brands', tB);
    expect(brands.statusCode).toBe(200);
    const items = (brands.json() as { items: Array<{ brandId: string; active: boolean; agency: unknown }> }).items;
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.brandId === w.brandB.id)!.agency).not.toBeNull();
    expect((await call('POST', `/v1/brand/campaigns/${w.brandB.campaignId}/duplicate`, tB)).statusCode).toBe(403);
    expect((await call('POST', `/v1/brand/campaigns/${w.brandA.campaignId}/duplicate`, tA)).statusCode).toBe(201);
    expect((await call('GET', '/v1/brand/roi', tB)).statusCode).toBe(200);
    const grants = await call('GET', '/v1/brand/agency/grants', w.brandB.token);
    expect((grants.json() as { items: Array<{ email: string; joined: boolean }> }).items[0]!.joined).toBe(true);
    expect((await call('GET', '/v1/brand/agency/grants', tB)).statusCode).toBe(403);
  });
});
