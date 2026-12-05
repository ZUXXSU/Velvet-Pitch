import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CryptoService } from '../../src/infra/crypto/crypto.service.js';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { SessionService } from '../../src/modules/core/auth/session.service.js';
import { CatalogBootstrapService } from '../../src/modules/money/commerce/catalog-bootstrap.service.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

const ADMIN_PERMISSIONS = ['billing.read', 'fee_rule.manage', 'invoice.manage'];

async function makeAdmin(h: Harness): Promise<{ id: string; token: string }> {
  const prisma = h.get(PrismaService);
  const crypto = h.get(CryptoService);
  for (const key of ADMIN_PERMISSIONS) {
    const [resource, action] = key.split('.') as [string, string];
    await prisma.permission.upsert({ where: { key }, create: { key, resource, action, label: key, description: key }, update: {} });
  }
  const roleKey = `e2e_store_${randomUUID().slice(0, 8)}`;
  const role = await prisma.role.create({ data: { scope: 'admin', key: roleKey, name: roleKey, permissions: { create: ADMIN_PERMISSIONS.map((permissionKey) => ({ permissionKey })) } } });
  const email = `store-${randomUUID().slice(0, 8)}@velvet-staff.test`;
  const user = await prisma.user.create({ data: { kind: 'admin', name: 'Store Admin', email, emailHash: crypto.blindIndexEmail(email), mfaEnabled: true } });
  await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
  const tokens = await h.get(SessionService).issue(user.id, ['pwd', 'otp'], { clientType: 'web' }, { mfa: true });
  return { id: user.id, token: tokens.accessToken };
}

describe('gems, plans, boosts and growth', () => {
  let h: Harness;
  let w: World;
  let admin: { id: string; token: string };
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

  const req = (method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, token?: string, payload?: object) =>
    h.inject({ method, url, headers: { ...(token ? auth(token) : {}), ...(payload ? { 'content-type': 'application/json' } : {}) }, payload });

  it('catalog lists plans with yearly cheapest per month, and IAP channels need store billing', async () => {
    const c = (await req('GET', '/v1/store/catalog?channel=web', w.creatorA.token)).json() as { plans: { key: string; prices: { period: string; pricePaise: number }[] }[]; packs: { key: string }[] };
    expect(c.plans.map((p) => p.key)).toEqual(['creator_free', 'creator_plus', 'creator_pro']);
    const pro = c.plans.find((p) => p.key === 'creator_pro')!;
    const perMonth = (period: string, months: number) => pro.prices.find((x) => x.period === period)!.pricePaise / months;
    expect(perMonth('yearly', 12)).toBeLessThan(perMonth('monthly', 1));
    expect(c.packs.some((p) => p.key === 'gems_100')).toBe(true);
    const iap = await req('POST', '/v1/store/checkout', w.creatorA.token, { item: { type: 'gem_pack', id: 'gems_100' }, channel: 'ios_iap' });
    expect((iap.json() as { error: { code: string } }).error.code).toBe('USE_STORE_BILLING');
  });

  it('entitlements and paywall reflect the free plan, and guards return 402 with the paywall', async () => {
    const e = (await req('GET', '/v1/entitlements', w.brandA.token)).json() as { plan: { key: string }; entitlements: { branchPages: boolean } };
    expect(e.plan.key).toBe('brand_starter');
    expect(e.entitlements.branchPages).toBe(false);
    const p = (await req('GET', '/v1/paywall/branchPages', w.brandA.token)).json() as { locked: boolean; requiredPlan: { key: string } };
    expect(p).toMatchObject({ locked: true, requiredPlan: { key: 'brand_growth' } });
    const brief = await req('POST', '/v1/ai/brief', w.brandA.token, { product: 'Glow serum', goal: 'launch', audience: 'Gen Z skincare fans', tone: 'fun' });
    expect(brief.statusCode).toBe(402);
    expect((brief.json() as { error: { code: string; details: { requiredPlan: { key: string } } } }).error.details.requiredPlan.key).toBe('brand_growth');
    const creatorBrief = await req('POST', '/v1/ai/brief', w.creatorA.token, { product: 'Glow serum', goal: 'launch', audience: 'Gen Z skincare fans', tone: 'fun' });
    expect(creatorBrief.statusCode).toBe(403);
  });

  it('trial subscription starts without payment and unlocks entitlements', async () => {
    const res = await req('POST', '/v1/subscription/checkout', w.brandA.token, { planKey: 'brand_growth', period: 'monthly' });
    expect(res.statusCode).toBe(201);
    expect((res.json() as { subscription: { status: string } }).subscription.status).toBe('trialing');
    const brief = await req('POST', '/v1/ai/brief', w.brandA.token, { product: 'Glow serum', goal: 'launch', audience: 'Gen Z skincare fans', tone: 'fun' });
    expect(brief.statusCode).toBe(200);
    const body = brief.json() as { title: string; brief: string; deliverables: string[]; hashtags: string[]; doAndDont: { do: string[]; dont: string[] } };
    expect(body.brief).toContain('Glow serum');
    expect(body.deliverables.length).toBeGreaterThan(0);
    const cancel = (await req('POST', '/v1/subscription/cancel', w.brandA.token, {})).json() as { status: string };
    expect(cancel.status).toBe('canceled');
  });

  it('admin grants gems; ledger stays balanced; boosts spend promo first and refund on cancel', async () => {
    const grant = await req('POST', '/v1/admin/store/gems/grant', admin.token, { subjectType: 'brand', subjectId: w.brandA.id, amount: 500, reason: 'Launch credit', promo: false });
    expect(grant.statusCode).toBe(200);
    await req('POST', '/v1/admin/store/gems/grant', admin.token, { subjectType: 'brand', subjectId: w.brandA.id, amount: 100, reason: 'Promo', promo: true });
    const wallet = (await req('GET', '/v1/wallet', w.brandA.token)).json() as { gems: { paid: number; promo: number; total: number } };
    expect(wallet.gems).toEqual({ paid: 500, promo: 100, total: 600 });
    await prisma.campaign.update({ where: { id: w.brandA.campaignId }, data: { status: 'live' } });
    const b = await req('POST', '/v1/boosts', w.brandA.token, { kind: 'campaign_boost', targetId: w.brandA.campaignId, days: 7, pricing: 'fixed', source: 'gems' });
    expect(b.statusCode).toBe(201);
    const boost = b.json() as { id: string; gemsPaid: number; status: string };
    expect(boost.gemsPaid).toBe(280);
    expect(boost.status).toBe('active');
    const after = (await req('GET', '/v1/wallet', w.brandA.token)).json() as { gems: { paid: number; promo: number } };
    expect(after.gems).toMatchObject({ paid: 320, promo: 0 });
    const feed = (await req('GET', '/v1/feed?limit=20', w.creatorB.token)).json() as { data: { id: string; sponsored?: boolean }[] };
    const sponsored = feed.data.filter((x) => x.sponsored);
    if (feed.data.length >= 3) expect(sponsored.map((x) => x.id)).toContain(w.brandA.campaignId);
    expect((await req('POST', `/v1/boosts/${boost.id}/events`, w.creatorB.token, { type: 'click' })).statusCode).toBe(200);
    const analytics = (await req('GET', `/v1/boosts/${boost.id}/analytics`, w.brandA.token)).json() as { totals: { clicks: number } };
    expect(analytics.totals.clicks).toBe(1);
    const cancelled = (await req('POST', `/v1/boosts/${boost.id}/cancel`, w.brandA.token)).json() as { status: string; gemsRefunded: number };
    expect(cancelled.status).toBe('canceled');
    expect(cancelled.gemsRefunded).toBeGreaterThan(270);
    const sums = await prisma.ledgerEntry.groupBy({ by: ['transactionId'], _sum: { amount: true } });
    expect(sums.every((s) => s._sum.amount === 0)).toBe(true);
    const tooBig = await req('POST', '/v1/boosts', w.brandA.token, { kind: 'campaign_boost', targetId: w.brandA.campaignId, days: 30, pricing: 'fixed', source: 'gems' });
    expect([201, 402]).toContain(tooBig.statusCode);
  });

  it('coupons validate and a 100% coupon completes checkout without a gateway', async () => {
    const code = `FREE${randomUUID().slice(0, 6).toUpperCase()}`;
    expect((await req('POST', '/v1/admin/store/coupons', admin.token, { code, kind: 'percent', value: 100, appliesTo: ['gem_pack'], perUserLimit: 1 })).statusCode).toBe(201);
    const v = (await req('POST', '/v1/store/coupons/validate', w.creatorB.token, { code, item: { type: 'gem_pack', id: 'gems_550' } })).json() as { valid: boolean; discountPaise: number };
    expect(v.valid).toBe(true);
    const co = await req('POST', '/v1/store/checkout', w.creatorB.token, { item: { type: 'gem_pack', id: 'gems_550' }, couponCode: code, channel: 'web' });
    expect(co.statusCode).toBe(201);
    const wallet = (await req('GET', '/v1/wallet', w.creatorB.token)).json() as { gems: { paid: number; promo: number } };
    expect(wallet.gems).toMatchObject({ paid: 500, promo: 50 });
    const again = (await req('POST', '/v1/store/coupons/validate', w.creatorB.token, { code, item: { type: 'gem_pack', id: 'gems_550' } })).json() as { valid: boolean; reason: string };
    expect(again).toMatchObject({ valid: false, reason: 'ALREADY_USED' });
    const orders = (await req('GET', '/v1/store/orders', w.creatorB.token)).json() as { data: { status: string }[] };
    expect(orders.data[0]?.status).toBe('paid');
  });

  it('streak check-in, achievements, referrals and leaderboard', async () => {
    const s1 = (await req('POST', '/v1/streaks/check-in', w.creatorA.token)).json() as { current: number; todayReward: number };
    expect(s1).toMatchObject({ current: 1, todayReward: 2 });
    expect(((await req('POST', '/v1/streaks/check-in', w.creatorA.token)).json() as { alreadyCheckedIn: boolean }).alreadyCheckedIn).toBe(true);
    const ach = (await req('GET', '/v1/achievements', w.creatorA.token)).json() as { key: string; completedAt: string | null }[];
    const first = ach.find((a) => a.key === 'first_application')!;
    expect(first.completedAt).not.toBeNull();
    expect(((await req('POST', '/v1/achievements/first_application/claim', w.creatorA.token)).json() as { rewardGems: number }).rewardGems).toBe(10);
    expect((await req('POST', '/v1/achievements/first_application/claim', w.creatorA.token)).statusCode).toBe(409);
    const ref = (await req('GET', '/v1/referrals/me', w.creatorA.token)).json() as { code: string };
    expect(ref.code).toMatch(/^[A-Z0-9]{8}$/);
    expect((await req('POST', '/v1/referrals/redeem', w.creatorA.token, { code: ref.code })).statusCode).toBe(400);
    const r = await req('POST', '/v1/referrals/redeem', w.creatorB.token, { code: ref.code });
    expect(r.statusCode).toBe(200);
    expect((await prisma.referral.findUniqueOrThrow({ where: { refereeId: w.creatorB.userId } })).status).toBe('rewarded');
    const lb = await req('GET', '/v1/leaderboards/creators?period=all');
    expect(lb.statusCode).toBe(200);
  });

  it('admin revenue dashboard reports liability and MRR', async () => {
    const r = (await req('GET', '/v1/admin/revenue?range=30d', admin.token)).json() as { mrrPaise: number; gemLiability: { paidOutstanding: number; promoOutstanding: number } };
    expect(r.gemLiability.paidOutstanding).toBeGreaterThan(0);
    expect(typeof r.mrrPaise).toBe('number');
    expect((await req('GET', '/v1/admin/revenue', w.brandA.token)).statusCode).toBe(403);
  });
  it('creators top up bought credits with gems, idempotently', async () => {
    await req('POST', '/v1/admin/store/gems/grant', admin.token, { subjectType: 'user', subjectId: w.creatorA.userId, amount: 100, reason: 'Topup test', promo: false });
    const before = (await req('GET', '/v1/wallet', w.creatorA.token)).json() as { credits: { bought: number; total: number }; gems: { total: number } };
    const key = `topup-${randomUUID()}`;
    const send = () => h.inject({ method: 'POST', url: '/v1/credits/topup', headers: { ...auth(w.creatorA.token), 'content-type': 'application/json', 'idempotency-key': key }, payload: { packKey: 'credits_10', payWith: 'gems' } });
    const first = await send();
    expect(first.statusCode).toBe(201);
    const body = first.json() as { gemsSpent: number; creditsAdded: number; credits: { bought: number; total: number }; gems: { total: number } };
    expect(body).toMatchObject({ gemsSpent: 50, creditsAdded: 10, gems: { total: before.gems.total - 50 } });
    expect(body.credits.bought).toBe(before.credits.bought + 10);
    const replay = await send();
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.json()).toEqual(body);
    const brand = (await req('GET', '/v1/store/catalog?channel=web', w.brandA.token)).json() as { creditPacks: unknown[] };
    expect(brand.creditPacks).toEqual([]);
  });
});
