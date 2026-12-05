import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CryptoService } from '../../src/infra/crypto/crypto.service.js';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { SessionService } from '../../src/modules/core/auth/session.service.js';
import { NotificationService } from '../../src/modules/core/notifications/notification.service.js';
import { CatalogBootstrapService } from '../../src/modules/money/commerce/catalog-bootstrap.service.js';
import { PushCenterService, categoryOf, quietDelayMs } from '../../src/modules/growthpush/push-center.service.js';
import { startHarness, type Harness } from './harness.js';
import { CANARY, auth, buildWorld, type World } from './fixtures.js';

const PERMS = ['billing.read', 'fee_rule.manage'];

async function makeAdmin(h: Harness): Promise<string> {
  const prisma = h.get(PrismaService);
  const crypto = h.get(CryptoService);
  for (const key of PERMS) {
    const [resource, action] = key.split('.') as [string, string];
    await prisma.permission.upsert({ where: { key }, create: { key, resource, action, label: key, description: key }, update: {} });
  }
  const roleKey = `e2e_gp_${randomUUID().slice(0, 8)}`;
  const role = await prisma.role.create({ data: { scope: 'admin', key: roleKey, name: roleKey, permissions: { create: PERMS.map((permissionKey) => ({ permissionKey })) } } });
  const email = `gp-${randomUUID().slice(0, 8)}@velvet-staff.test`;
  const user = await prisma.user.create({ data: { kind: 'admin', name: 'Growth Admin', email, emailHash: crypto.blindIndexEmail(email), mfaEnabled: true } });
  await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
  return (await h.get(SessionService).issue(user.id, ['pwd', 'otp'], { clientType: 'web' }, { mfa: true })).accessToken;
}

describe('push, sponsored placements and seasonal growth', () => {
  let h: Harness;
  let w: World;
  let admin: string;
  let prisma: PrismaService;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
    prisma = h.get(PrismaService);
    await h.get(CatalogBootstrapService).ensure();
    admin = await makeAdmin(h);
  });

  afterAll(async () => {
    await h?.stop();
  });

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, token?: string, payload?: unknown) =>
    h.inject({ method, url, headers: token ? auth(token) : {}, ...(payload !== undefined ? { payload: payload as object } : {}) });

  it('maps categories and quiet hours', () => {
    expect(categoryOf('shortlisted')).toBe('applications');
    expect(categoryOf('social', { kind: 'message' })).toBe('messages');
    expect(categoryOf('new_campaign', { category: 'marketing' })).toBe('marketing');
    expect(categoryOf('system')).toBe('system');
    const at = new Date('2026-11-28T18:00:00Z');
    expect(quietDelayMs('22:00', '08:00', 'Asia/Kolkata', at)).toBe((8 * 60 + 30) * 60_000);
    expect(quietDelayMs('09:00', '17:00', 'Asia/Kolkata', at)).toBe(0);
  });

  it('registers devices, stores preferences and delivers via the log provider', async () => {
    expect((await call('GET', '/v1/push/config')).json()).toMatchObject({ mode: 'log' });
    const token = `apns-${randomUUID().replace(/-/g, '')}`;
    const dev = await call('POST', '/v1/push/devices', w.creatorA.token, { provider: 'apns', platform: 'ios', token });
    expect(dev.statusCode).toBe(201);
    expect(dev.body).not.toContain(token);
    expect((await call('POST', '/v1/push/devices', w.creatorA.token, { provider: 'webpush', platform: 'web' })).statusCode).toBe(400);
    const prefs = await call('PUT', '/v1/push/preferences', w.creatorA.token, { categories: { marketing: false }, quietHours: { enabled: false } });
    expect(prefs.json()).toMatchObject({ enabled: true, categories: { marketing: false, applications: true } });
    const test = (await call('POST', '/v1/push/test', w.creatorA.token)).json() as { deliveries: { status: string }[] };
    expect(test.deliveries[0]?.status).toBe('logged');
    const center = h.get(PushCenterService);
    const r1 = await center.dispatch(w.creatorA.userId, { title: 'Blast', body: 'x', data: { type: 'new_campaign', category: 'marketing' } });
    expect(r1.sent).toBe(0);
    const r2 = await center.dispatch(w.creatorA.userId, { title: 'Shortlisted', body: 'x', data: { type: 'shortlisted' } });
    expect(r2.sent).toBe(1);
    await h.get(NotificationService).notify(w.creatorA.userId, { type: 'payout', title: 'Payout sent', body: 'x' });
    const list = (await call('GET', '/v1/push/deliveries?limit=10', w.creatorA.token)).json() as { data: { status: string; category: string }[] };
    expect(list.data.some((d) => d.status === 'suppressed' && d.category === 'marketing')).toBe(true);
    const devices = (await call('GET', '/v1/push/devices', w.creatorA.token)).json() as { data: { id: string }[] };
    expect((await call('DELETE', `/v1/push/devices/${devices.data[0]!.id}`, w.creatorB.token)).statusCode).toBe(404);
    expect((await call('GET', '/v1/admin/push/overview', admin)).statusCode).toBe(200);
  });

  it('enforces sponsored inventory, serves search slots and reports results', async () => {
    await call('PUT', '/v1/admin/sponsored/inventory/campaign_boost', admin, { slotsPerDay: 1000, impressionsPerSlotPerDay: 5000, perViewerDailyCap: 3, active: true });
    await prisma.campaign.update({ where: { id: w.brandA.campaignId }, data: { status: 'live' } });
    await call('POST', '/v1/admin/store/gems/grant', admin, { subjectType: 'brand', subjectId: w.brandA.id, amount: 5000, reason: 'e2e', promo: true });
    const b = await call('POST', '/v1/boosts', w.brandA.token, { kind: 'campaign_boost', targetId: w.brandA.campaignId, days: 1, pricing: 'fixed', source: 'gems' });
    expect(b.statusCode).toBe(201);
    const boostId = (b.json() as { id: string }).id;
    const title = (await prisma.campaign.findUniqueOrThrow({ where: { id: w.brandA.campaignId }, select: { title: true } })).title;
    const s = (await call('GET', `/v1/sponsored/search?q=${encodeURIComponent(title)}&limit=5`, w.creatorA.token)).json() as { campaigns: { boostId: string; label: string }[] };
    const hit = s.campaigns.find((c) => c.boostId === boostId);
    expect(hit?.label).toBe('Sponsored');
    expect(JSON.stringify(s)).not.toContain(CANARY.email);
    expect((await call('POST', `/v1/sponsored/${boostId}/events`, w.creatorA.token, { type: 'click', placement: 'search' })).json()).toEqual({ recorded: true });
    const res = (await call('GET', '/v1/sponsored/results?range=7d', w.brandA.token)).json() as { totals: { clicks: number }; byPlacement: { placement: string; clicks: number }[] };
    expect(res.totals.clicks).toBeGreaterThanOrEqual(1);
    expect(res.byPlacement.find((p) => p.placement === 'search')!.clicks).toBeGreaterThanOrEqual(1);
    const inv = (await call('GET', '/v1/sponsored/inventory?kind=campaign_boost&days=3', w.brandA.token)).json() as { days: { booked: number }[] };
    await call('PUT', '/v1/admin/sponsored/inventory/campaign_boost', admin, { slotsPerDay: inv.days[0]!.booked, impressionsPerSlotPerDay: 5000, perViewerDailyCap: 3, active: true });
    const sold = await call('POST', '/v1/boosts', w.brandA.token, { kind: 'campaign_boost', targetId: w.brandA.campaignId, days: 1, pricing: 'fixed', source: 'gems' });
    expect(sold.statusCode).toBe(409);
    expect((sold.json() as { error: { code: string } }).error.code).toBe('SOLD_OUT');
    await call('PUT', '/v1/admin/sponsored/inventory/campaign_boost', admin, { slotsPerDay: 12, impressionsPerSlotPerDay: 5000, perViewerDailyCap: 3, active: true });
    expect((await call('GET', '/v1/sponsored/results', w.creatorA.token)).statusCode).toBe(200);
  });

  it('schedules festive campaigns and runs the referral leaderboard', async () => {
    const key = `e2e-fest-${randomUUID().slice(0, 6)}`;
    const now = Date.now();
    const bad = await call('POST', '/v1/admin/festive', admin, { key, name: 'X', theme: 'diwali', startsAt: new Date(now).toISOString(), endsAt: new Date(now - 1000).toISOString(), banner: { title: 't', body: 'b' }, accent: '#F59E0B', accentSecondary: '#DC2626' });
    expect(bad.statusCode).toBe(400);
    const f = await call('POST', '/v1/admin/festive', admin, { key, name: 'E2E Diwali', theme: 'diwali', priority: 999, startsAt: new Date(now - 60_000).toISOString(), endsAt: new Date(now + 3_600_000).toISOString(), banner: { title: 'Shubh Deepavali', body: 'b' }, accent: '#F59E0B', accentSecondary: '#DC2626' });
    expect(f.statusCode).toBe(201);
    const active = (await call('GET', '/v1/festive/active')).json() as { campaign: { key: string; endsInSeconds: number } };
    expect(active.campaign.key).toBe(key);
    expect(active.campaign.endsInSeconds).toBeGreaterThan(0);
    expect((await call('PATCH', `/v1/admin/festive/${(f.json() as { id: string }).id}`, admin, { active: false })).statusCode).toBe(200);
    expect((await call('POST', '/v1/admin/festive', w.brandA.token, {})).statusCode).toBe(403);

    const month = `${1000 + Math.floor(Math.random() * 999)}-02`;
    const at = new Date(`${month}-10T10:00:00Z`);
    const referee = await prisma.user.create({ data: { kind: 'creator', name: 'Referee' } });
    await prisma.referral.create({ data: { referrerId: w.creatorB.userId, refereeId: referee.id, status: 'rewarded', rewardedAt: at, createdAt: at } });
    expect((await call('PUT', `/v1/admin/referral-prizes/${month}`, admin, { prizes: [{ rank: 1, gems: 77 }] })).statusCode).toBe(200);
    const board = (await call('GET', `/v1/referrals/leaderboard?month=${month}`, w.creatorB.token)).json() as { entries: { user: { id: string }; prizeGems: number }[]; me: { rank: number } };
    expect(board.entries[0]?.user.id).toBe(w.creatorB.userId);
    expect(board.me.rank).toBe(1);
    expect(JSON.stringify(board)).not.toContain(CANARY.email);
    const a1 = (await call('POST', `/v1/admin/referral-prizes/${month}/award`, admin)).json() as { awarded: number };
    const a2 = (await call('POST', `/v1/admin/referral-prizes/${month}/award`, admin)).json() as { awarded: number };
    expect(a1.awarded).toBe(1);
    expect(a2.awarded).toBe(0);
  });
});
