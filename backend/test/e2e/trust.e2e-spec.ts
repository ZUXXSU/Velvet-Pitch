import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CryptoService } from '../../src/infra/crypto/crypto.service.js';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { SessionService } from '../../src/modules/core/auth/session.service.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

const ADMIN_PERMISSIONS = ['moderation.manage', 'brand.read', 'brand.create', 'brand.update', 'brand.verify'];

async function makeAdmin(h: Harness, label: string): Promise<{ id: string; token: string }> {
  const prisma = h.get(PrismaService);
  const crypto = h.get(CryptoService);
  const sessions = h.get(SessionService);
  for (const key of ADMIN_PERMISSIONS) {
    const [resource, action] = key.split('.') as [string, string];
    await prisma.permission.upsert({ where: { key }, create: { key, resource, action, label: key, description: key }, update: {} });
  }
  const roleKey = `e2e_trust_${randomUUID().slice(0, 8)}`;
  const role = await prisma.role.create({ data: { scope: 'admin', key: roleKey, name: roleKey, permissions: { create: ADMIN_PERMISSIONS.map((permissionKey) => ({ permissionKey })) } } });
  const email = `trust-${label}-${randomUUID().slice(0, 8)}@velvet-staff.test`;
  const user = await prisma.user.create({ data: { kind: 'admin', name: `Admin ${label}`, email, emailHash: crypto.blindIndexEmail(email), mfaEnabled: true } });
  await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
  const tokens = await sessions.issue(user.id, ['pwd', 'otp'], { clientType: 'web' }, { mfa: true });
  return { id: user.id, token: tokens.accessToken };
}

describe('page hierarchy, enforcement, reports, ratings, verification', () => {
  let h: Harness;
  let w: World;
  let admin1: { id: string; token: string };
  let admin2: { id: string; token: string };
  let prisma: PrismaService;
  let masterId: string;
  let masterSlug: string;
  let branchPageId: string;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
    prisma = h.get(PrismaService);
    admin1 = await makeAdmin(h, 'one');
    admin2 = await makeAdmin(h, 'two');
  });

  afterAll(async () => {
    await h?.stop();
  });

  const req = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT', url: string, token?: string, payload?: object) =>
    h.inject({ method, url, headers: { ...(token ? auth(token) : {}), ...(payload ? { 'content-type': 'application/json' } : {}) }, payload });

  it('admin creates a master page whose name is reserved', async () => {
    const name = `Mega Brand ${randomUUID().slice(0, 6)}`;
    const res = await req('POST', '/v1/admin/pages', admin1.token, { name, categoryKey: 'lifestyle' });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { id: string; slug: string; kind: string; avatarFallback: { initials: string } };
    expect(body.kind).toBe('master');
    expect(body.avatarFallback.initials).toBe('MB');
    masterId = body.id;
    masterSlug = body.slug;
    const clash = await req('POST', '/v1/brand/pages', w.brandA.token, { name: `  ${name.toUpperCase().replace(/ /g, '   ')} `, categoryKey: 'lifestyle' });
    expect(clash.statusCode).toBe(409);
    expect((clash.json() as { error: { code: string } }).error.code).toBe('NAME_RESERVED');
    expect((await req('POST', '/v1/admin/pages', w.brandA.token, { name: 'Sneaky', categoryKey: 'lifestyle' })).statusCode).toBe(403);
  });

  it('brand requests a branch and an admin approves it', async () => {
    const now = new Date();
    await prisma.subscription.create({ data: { subjectType: 'brand', subjectId: w.brandA.id, planKey: 'brand_growth', period: 'monthly', status: 'active', currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000), pricePaise: 299900 } });
    const page = await req('POST', '/v1/brand/pages', w.brandA.token, { name: `Vendor ${randomUUID().slice(0, 6)}`, categoryKey: 'lifestyle' });
    branchPageId = (page.json() as { id: string }).id;
    const r = await req('POST', `/v1/brand/pages/${branchPageId}/branch-requests`, w.brandA.token, { masterPageId: masterId, message: 'We sell their products' });
    expect(r.statusCode).toBe(201);
    const requestId = (r.json() as { id: string }).id;
    expect((await req('POST', `/v1/brand/pages/${branchPageId}/branch-requests`, w.brandA.token, { masterPageId: masterId })).statusCode).toBe(409);
    expect((await req('POST', `/v1/brand/branch-requests/${requestId}/approve`, w.brandB.token, {})).statusCode).toBe(404);
    const ok = await req('POST', `/v1/admin/branch-requests/${requestId}/approve`, admin1.token, {});
    expect(ok.statusCode).toBe(200);
    expect((ok.json() as { status: string }).status).toBe('approved');
    await prisma.campaign.update({ where: { id: w.brandA.campaignId }, data: { pageId: branchPageId } });
    const branches = (await req('GET', `/v1/pages/${masterSlug}/branches`)).json() as { data: { id: string }[] };
    expect(branches.data.map((b) => b.id)).toContain(branchPageId);
    const camps = (await req('GET', `/v1/pages/${masterSlug}/branch-campaigns`)).json() as { data: { id: string }[] };
    expect(camps.data.map((c) => c.id)).toContain(w.brandA.campaignId);
    const master = (await req('GET', `/v1/pages/${masterSlug}`)).json() as { branchesCount: number };
    expect(master.branchesCount).toBe(1);
  });

  it('reports are deduplicated and resolved with credibility updates', async () => {
    const r = await req('POST', '/v1/reports', w.creatorA.token, { targetType: 'brand', targetId: w.brandB.id, reason: 'non_payment', details: 'Never paid' });
    expect(r.statusCode).toBe(201);
    const id = (r.json() as { id: string }).id;
    expect((await req('POST', '/v1/reports', w.creatorA.token, { targetType: 'brand', targetId: w.brandB.id, reason: 'spam' })).statusCode).toBe(409);
    const queue = (await req('GET', '/v1/admin/reports?status=open', admin1.token)).json() as { data: { id: string; priority: string }[] };
    expect(queue.data.find((x) => x.id === id)?.priority).toBe('high');
    expect((await req('POST', `/v1/admin/reports/${id}/assign`, admin1.token, {})).statusCode).toBe(200);
    const resolved = await req('POST', `/v1/admin/reports/${id}/resolve`, admin1.token, { action: 'warn', note: 'Warned the brand' });
    expect((resolved.json() as { status: string; outcome: string }).outcome).toBe('warn');
    const u = await prisma.user.findUniqueOrThrow({ where: { id: w.creatorA.userId }, select: { reportCredibility: true } });
    expect(u.reportCredibility).toBeCloseTo(0.6);
    const mine = (await req('GET', '/v1/reports/mine', w.creatorA.token)).json() as { data: { id: string; status: string }[] };
    expect(mine.data.find((x) => x.id === id)?.status).toBe('resolved');
  });

  it('auto-hides a campaign after enough credible reports', async () => {
    await prisma.systemSetting.upsert({ where: { key: 'reports.autoHideThreshold' }, create: { key: 'reports.autoHideThreshold', value: 1 }, update: { value: 1 } });
    await prisma.campaign.update({ where: { id: w.brandB.campaignId }, data: { status: 'live' } });
    await req('POST', '/v1/reports', w.creatorB.token, { targetType: 'campaign', targetId: w.brandB.campaignId, reason: 'contact_leak' });
    expect((await prisma.campaign.findUniqueOrThrow({ where: { id: w.brandB.campaignId } })).status).toBe('paused');
    await prisma.systemSetting.update({ where: { key: 'reports.autoHideThreshold' }, data: { value: 3 } });
  });

  it('two-admin rule, cascade, hiding and appeal', async () => {
    await prisma.campaign.update({ where: { id: w.brandA.campaignId }, data: { status: 'live' } });
    const res = await req('POST', '/v1/admin/enforcement', admin1.token, { targetType: 'brand', targetId: w.brandA.id, action: 'suspend', reason: 'Multiple fraud reports confirmed' });
    expect(res.statusCode).toBe(201);
    const action = res.json() as { id: string; status: string; requiresSecondApproval: boolean };
    expect(action.requiresSecondApproval).toBe(true);
    expect(action.status).toBe('pending_approval');
    expect((await req('POST', `/v1/admin/enforcement/${action.id}/approve`, admin1.token)).statusCode).toBe(409);
    const ok = await req('POST', `/v1/admin/enforcement/${action.id}/approve`, admin2.token);
    expect(ok.statusCode).toBe(200);
    const applied = ok.json() as { status: string; cascade: { campaignsPaused: number; applicationsNotified: number } };
    expect(applied.status).toBe('applied');
    expect(applied.cascade.campaignsPaused).toBeGreaterThanOrEqual(1);
    expect(applied.cascade.applicationsNotified).toBeGreaterThanOrEqual(1);
    const feed = (await req('GET', '/v1/feed?limit=50')).json() as { data: { id: string }[] };
    expect(feed.data.map((c) => c.id)).not.toContain(w.brandA.campaignId);
    const page = await req('POST', '/v1/admin/enforcement', admin1.token, { targetType: 'page', targetId: branchPageId, action: 'terminate', reason: 'Page used for impersonation' });
    expect((page.json() as { status: string }).status).toBe('applied');
    const slug = (await prisma.brandPage.findUniqueOrThrow({ where: { id: branchPageId } })).slug;
    expect((await req('GET', `/v1/pages/${slug}`)).statusCode).toBe(404);
    const mine = (await req('GET', '/v1/enforcement/mine', w.brandA.token)).json() as { data: { id: string }[] };
    expect(mine.data.map((m) => m.id)).toContain(action.id);
    expect((await req('POST', `/v1/enforcement/${action.id}/appeal`, w.brandA.token, { text: 'short' })).statusCode).toBe(400);
    expect((await req('POST', `/v1/enforcement/${action.id}/appeal`, w.brandA.token, { text: 'We resolved the issue and refunded every creator involved.' })).statusCode).toBe(200);
    expect((await req('POST', `/v1/enforcement/${action.id}/appeal`, w.brandA.token, { text: 'We resolved the issue and refunded every creator involved.' })).statusCode).toBe(409);
    const over = await req('POST', `/v1/admin/enforcement/${action.id}/appeal/overturn`, admin2.token, { reason: 'Evidence of refunds verified' });
    expect((over.json() as { status: string }).status).toBe('overturned');
    expect((await prisma.brand.findUniqueOrThrow({ where: { id: w.brandA.id } })).status).toBe('active');
  });

  it('ratings are double-blind and revealed once both sides submit', async () => {
    const app = await prisma.application.update({ where: { id: w.creatorA.applicationToA }, data: { status: 'completed' } });
    const c = await req('POST', `/v1/creator/applications/${app.id}/review`, w.creatorA.token, { paymentTimeliness: 5, communication: 4, briefClarity: 4, text: 'Mail me at someone@example.com' });
    expect(c.statusCode).toBe(201);
    const cr = c.json() as { id: string; revealed: boolean; text: string };
    expect(cr.revealed).toBe(false);
    expect(cr.text).not.toContain('someone@example.com');
    const brandView = (await req('GET', `/v1/brand/applications/${app.id}/review`, w.brandA.token)).json() as { eligible: boolean; theirs: { submitted?: boolean; overall?: number } };
    expect(brandView.theirs).toEqual({ submitted: true });
    expect((await req('POST', `/v1/creator/applications/${app.id}/review`, w.creatorA.token, { paymentTimeliness: 5, communication: 5, briefClarity: 5 })).statusCode).toBe(409);
    const b = await req('POST', `/v1/brand/applications/${app.id}/review`, w.brandA.token, { quality: 5, timeliness: 5, professionalism: 4 });
    expect((b.json() as { revealed: boolean }).revealed).toBe(true);
    const reply = await req('POST', `/v1/reviews/${cr.id}/reply`, w.brandA.token, { text: 'Thank you!' });
    expect(reply.statusCode).toBe(200);
    expect((await req('POST', `/v1/reviews/${cr.id}/reply`, w.brandA.token, { text: 'Again' })).statusCode).toBe(409);
    const creatorReviews = (await req('GET', `/v1/creators/${w.creatorA.id}/reviews`, w.brandA.token)).json() as { rating: { count: number } };
    expect(creatorReviews.rating.count).toBe(1);
    expect((await req('POST', `/v1/creator/applications/${w.creatorB.applicationToB}/review`, w.creatorB.token, { paymentTimeliness: 1, communication: 1, briefClarity: 1 })).statusCode).toBe(422);
  });

  it('verification progress lists criteria and admins confirm candidates', async () => {
    await prisma.brand.update({ where: { id: w.brandA.id }, data: { tier: null } });
    await prisma.campaign.update({ where: { id: w.brandA.campaignId }, data: { status: 'completed' } });
    const p = (await req('POST', '/v1/brand/verification/evaluate', w.brandA.token)).json() as {
      currentTier: string | null;
      pendingCandidate: { id: string; tier: string } | null;
      tiers: { tier: string; eligible: boolean; criteria: { key: string; met: boolean }[] }[];
    };
    expect(p.tiers.map((t) => t.tier)).toEqual(['verified', 'trusted', 'top_brand']);
    expect(p.tiers[1]?.criteria.find((c) => c.key === 'minRatings')?.met).toBe(false);
    expect(p.pendingCandidate?.tier).toBe('verified');
    const ok = await req('POST', `/v1/admin/verification/candidates/${p.pendingCandidate!.id}/approve`, admin1.token, {});
    expect((ok.json() as { status: string }).status).toBe('approved');
    expect((await prisma.brand.findUniqueOrThrow({ where: { id: w.brandA.id } })).tier).toBe('verified');
    await prisma.brand.update({ where: { id: w.brandA.id }, data: { verified: false } });
    const after = (await req('GET', '/v1/brand/verification/progress', w.brandA.token)).json() as { currentTier: string | null };
    expect(after.currentTier).toBeNull();
    const creator = (await req('GET', '/v1/creator/verification/progress', w.creatorA.token)).json() as { tiers: { tier: string }[] };
    expect(creator.tiers.map((t) => t.tier)).toEqual(['rising', 'pro']);
  });
});
