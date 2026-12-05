import type { Prisma, PrismaClient } from '../../src/generated/prisma/client.js';
import { DEFAULT_BOOST_PRODUCTS, DEFAULT_PACKS, DEFAULT_PLANS, PERIOD_MONTHS, PERIODS, periodPrice, type Period } from '../../src/modules/money/commerce/commerce.constants.js';
import { uid } from './demo.lib.js';

const DAY = 86_400_000;

type Db = PrismaClient;

async function account(db: Db, ownerType: string, ownerId: string | null, kind: string): Promise<string> {
  const found = await db.ledgerAccount.findFirst({ where: { ownerType, ownerId, kind }, select: { id: true } });
  if (found) return found.id;
  return (await db.ledgerAccount.create({ data: { ownerType, ownerId, kind }, select: { id: true } })).id;
}

async function post(db: Db, key: string, kind: string, label: string, subject: { type: string; id: string } | null, legs: [string, string | null, string, number][], at: Date, reference?: string) {
  if (await db.ledgerTransaction.findUnique({ where: { idempotencyKey: key }, select: { id: true } })) return false;
  const id = uid('seed_ledger_tx', key);
  await db.ledgerTransaction.create({ data: { id, kind, label, idempotencyKey: key, reference: reference ?? null, subjectType: subject?.type ?? null, subjectId: subject?.id ?? null, createdAt: at } });
  for (const [i, [ownerType, ownerId, accKind, amount]] of legs.entries()) {
    await db.ledgerEntry.create({ data: { id: uid('seed_ledger_entry', `${key}:${i}`), transactionId: id, accountId: await account(db, ownerType, ownerId, accKind), amount, createdAt: at } });
  }
  return true;
}

export async function ensureCatalog(db: Db): Promise<void> {
  for (const p of DEFAULT_PLANS) {
    const plan = await db.plan.upsert({
      where: { key: p.key },
      create: { key: p.key, audience: p.audience, name: p.name, rank: p.rank, trialDays: p.trialDays, entitlements: p.entitlements as unknown as Prisma.InputJsonValue, contactSales: p.contactSales ?? false },
      update: {},
    });
    if (!p.monthlyPaise) continue;
    for (const period of PERIODS) {
      await db.planPrice.upsert({
        where: { planId_period: { planId: plan.id, period } },
        create: { planId: plan.id, period, ...periodPrice(p.monthlyPaise, period), appleProductId: `com.velvetpitch.app.${p.key}.${period}`, googleProductId: `${p.key}_${period}` },
        update: {},
      });
    }
  }
  for (const pack of DEFAULT_PACKS) {
    await db.gemPack.upsert({
      where: { key: pack.key },
      create: { key: pack.key, name: pack.name, gems: pack.gems, bonusPct: pack.bonusPct, pricePaise: pack.pricePaise, audience: pack.audience, sort: pack.sort, extras: 'extras' in pack ? (pack.extras as unknown as Prisma.InputJsonValue) : undefined, appleProductId: `com.velvetpitch.app.${pack.key}`, googleProductId: pack.key },
      update: {},
    });
  }
  for (const b of DEFAULT_BOOST_PRODUCTS) await db.boostProduct.upsert({ where: { kind: b.kind }, create: { ...b, minBidGemsPerDay: b.minBidGemsPerDay ?? null }, update: {} });
}

export async function seedCommerce(db: Db, opts: { anchor: Date }): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const bump = (k: string, n = 1) => (counts[k] = (counts[k] ?? 0) + n);
  await ensureCatalog(db);
  const now = opts.anchor;
  await db.gemPack.update({ where: { key: 'gems_1200' }, data: { salePricePaise: 69900, saleLabel: 'Festive Sale', saleEndsAt: new Date(now.getTime() + 10 * DAY) } });
  const coupons = [
    { code: 'WELCOME20', kind: 'percent', value: 20, appliesTo: ['gem_pack', 'bundle'], firstPurchaseOnly: true, perUserLimit: 1, maxUses: 5000 },
    { code: 'DIWALI500', kind: 'flat', value: 50000, appliesTo: ['subscription'], planKeys: ['brand_growth', 'brand_scale'], perUserLimit: 1, maxUses: 300, endsAt: new Date(now.getTime() + 14 * DAY) },
    { code: 'PROYEAR15', kind: 'percent', value: 15, appliesTo: ['subscription'], planKeys: ['creator_pro'], perUserLimit: 1 },
    { code: 'COMEBACK30', kind: 'percent', value: 30, appliesTo: ['subscription', 'gem_pack'], perUserLimit: 1, maxUses: 1000 },
  ];
  for (const c of coupons) {
    await db.coupon.upsert({ where: { code: c.code }, create: { planKeys: [], ...c }, update: {} });
    bump('coupons');
  }
  const offers = [
    { key: 'festive_gems', kind: 'limited_time', title: 'Festive Sale on Gems', body: 'Chest of Gems at ₹699 (was ₹849). Ends soon.', packKey: 'gems_1200', endsAt: new Date(now.getTime() + 10 * DAY) },
    { key: 'first_purchase_20', kind: 'first_purchase', title: '20% off your first Gems', body: 'Use WELCOME20 on any pack or bundle.', couponCode: 'WELCOME20' },
    { key: 'win_back_30', kind: 'win_back', title: 'We miss you', body: 'Come back with 30% off any plan or pack.', couponCode: 'COMEBACK30' },
    { key: 'abandoned_10', kind: 'abandoned_checkout', title: 'Still thinking it over?', body: 'Finish your purchase today and get 20% off.', couponCode: 'WELCOME20' },
  ];
  for (const o of offers) {
    await db.offer.upsert({ where: { key: o.key }, create: o, update: {} });
    bump('offers');
  }
  const brands = await db.brand.findMany({ where: { isTest: false, deletedAt: null, status: 'active' }, orderBy: { name: 'asc' }, select: { id: true, name: true, tier: true, members: { where: { role: 'owner', removedAt: null }, take: 1, select: { userId: true } } } });
  const creators = await db.creator.findMany({ where: { isTest: false, status: 'active' }, orderBy: { createdAt: 'asc' }, take: 30, select: { id: true, userId: true, name: true, categoryKey: true } });
  const brandPlans: Record<string, { plan: string; period: Period }> = {
    'Kaya Cosmetics': { plan: 'brand_scale', period: 'yearly' },
    'Nomad Threads': { plan: 'brand_growth', period: 'quarterly' },
    'Boltride EV': { plan: 'brand_growth', period: 'monthly' },
    PulseFit: { plan: 'brand_growth', period: 'half_yearly' },
    'Zephyr Tech': { plan: 'brand_scale', period: 'monthly' },
  };
  const priceOf = async (planKey: string, period: Period) => (await db.planPrice.findFirst({ where: { plan: { key: planKey }, period }, select: { id: true, pricePaise: true } }))!;
  const subjects: { type: 'brand' | 'user'; id: string; userId: string; name: string; plan?: string; period?: Period; status: string; ageDays: number }[] = [];
  for (const b of brands) {
    const userId = b.members[0]?.userId;
    if (!userId) continue;
    const p = brandPlans[b.name];
    subjects.push({ type: 'brand', id: b.id, userId, name: b.name, plan: p?.plan, period: p?.period, status: p ? 'active' : 'none', ageDays: 20 + (b.name.length % 9) * 7 });
  }
  for (const [i, c] of creators.entries()) {
    const plan = i % 5 === 0 ? 'creator_pro' : i % 3 === 0 ? 'creator_plus' : undefined;
    const status = plan ? (i % 7 === 0 ? 'trialing' : i === 9 ? 'expired' : 'active') : 'none';
    subjects.push({ type: 'user', id: c.userId, userId: c.userId, name: c.name, plan, period: plan ? (i % 2 ? 'yearly' : 'monthly') : undefined, status, ageDays: 5 + ((i * 11) % 80) });
  }
  for (const s of subjects) {
    if (!s.plan || !s.period) continue;
    const price = await priceOf(s.plan, s.period);
    const start = new Date(now.getTime() - s.ageDays * DAY);
    const subId = uid('seed_subscription', `${s.type}:${s.id}`);
    const trial = s.status === 'trialing';
    const end = trial ? new Date(start.getTime() + 14 * DAY + s.ageDays * DAY) : new Date(start.getTime() + PERIOD_MONTHS[s.period] * 30 * DAY);
    await db.subscription.upsert({
      where: { id: subId },
      create: {
        id: subId,
        subjectType: s.type,
        subjectId: s.id,
        planKey: s.plan,
        period: s.period,
        status: s.status,
        channel: s.type === 'user' && s.ageDays % 2 ? 'android_play' : 'web',
        currentPeriodStart: start,
        currentPeriodEnd: s.status === 'expired' ? new Date(now.getTime() - 20 * DAY) : end,
        trialEndsAt: trial ? end : null,
        endedAt: s.status === 'expired' ? new Date(now.getTime() - 20 * DAY) : null,
        pricePaise: trial ? 0 : price.pricePaise,
        createdAt: start,
      },
      update: {},
    });
    bump('subscriptions');
    if (!trial) {
      const orderId = uid('seed_store_order', `sub:${subId}`);
      const gst = Math.round(price.pricePaise - price.pricePaise / 1.18);
      await db.storeOrder.upsert({
        where: { id: orderId },
        create: { id: orderId, subjectType: s.type, subjectId: s.id, userId: s.userId, itemType: 'subscription', itemId: price.id, itemName: `${s.plan.split('_')[1]} plan (${s.period})`, period: s.period, channel: 'web', provider: 'razorpay', providerOrderId: `order_seed${orderId.slice(0, 8)}`, status: 'paid', listPaise: price.pricePaise, gstPaise: gst, totalPaise: price.pricePaise, createdAt: start, paidAt: start },
        update: {},
      });
      bump('orders');
    }
  }
  const packs = await db.gemPack.findMany({ where: { active: true }, select: { id: true, key: true, name: true, gems: true, bonusPct: true, pricePaise: true, audience: true } });
  for (const [i, s] of subjects.entries()) {
    if (i % 2 && s.type === 'user') continue;
    const pack = packs.filter((p) => p.audience === 'all' || p.audience === (s.type === 'brand' ? 'brand' : 'creator'))[i % 3]!;
    const at = new Date(now.getTime() - ((i * 5) % 60) * DAY);
    const orderId = uid('seed_store_order', `pack:${s.type}:${s.id}`);
    const exists = await db.storeOrder.findUnique({ where: { id: orderId }, select: { id: true } });
    if (!exists) {
      await db.storeOrder.create({ data: { id: orderId, subjectType: s.type, subjectId: s.id, userId: s.userId, itemType: 'gem_pack', itemId: pack.id, itemName: pack.name, channel: i % 4 === 0 ? 'ios_iap' : 'web', provider: i % 4 === 0 ? 'apple' : 'razorpay', status: 'paid', listPaise: pack.pricePaise, gstPaise: Math.round(pack.pricePaise - pack.pricePaise / 1.18), totalPaise: pack.pricePaise, gemsCredited: pack.gems, createdAt: at, paidAt: at } });
      bump('orders');
    }
    const subj = { type: s.type, id: s.id };
    if (await post(db, `seed:pack:${orderId}`, 'purchase', pack.name, subj, [['system', null, 'gems_issued_paid', -pack.gems], [s.type, s.id, 'gems_paid', pack.gems]], at, orderId)) bump('ledger_tx');
    const bonus = Math.floor((pack.gems * pack.bonusPct) / 100);
    if (bonus && (await post(db, `seed:bonus:${orderId}`, 'promo_pack_bonus', `${pack.name} bonus`, subj, [['system', null, 'gems_issued_promo', -bonus], [s.type, s.id, 'gems_promo', bonus]], at))) {
      await db.gemLot.create({ data: { subjectType: s.type, subjectId: s.id, source: 'pack_bonus', amount: bonus, remaining: bonus, expiresAt: new Date(at.getTime() + 90 * DAY) } });
      bump('ledger_tx');
    }
    const streak = 2 + (i % 5) * 2;
    if (await post(db, `seed:streak:${s.type}:${s.id}`, 'promo_streak', `Day ${streak} streak`, subj, [['system', null, 'gems_issued_promo', -streak], [s.type, s.id, 'gems_promo', streak]], new Date(now.getTime() - DAY))) {
      await db.gemLot.create({ data: { subjectType: s.type, subjectId: s.id, source: 'streak', amount: streak, remaining: streak, expiresAt: new Date(now.getTime() + 29 * DAY) } });
      await db.streak.upsert({ where: { userId: s.userId }, create: { userId: s.userId, current: streak / 2, longest: streak, lastDay: new Date(new Date(now.getTime() - DAY).toISOString().slice(0, 10)) }, update: {} });
      bump('ledger_tx');
    }
  }
  const demoCreators = await db.user.findMany({ where: { kind: 'creator', status: 'active' }, select: { id: true } });
  for (const u of demoCreators) {
    if (await post(db, `seed:welcome_gems:user:${u.id}`, 'promo_welcome', 'Welcome gems', { type: 'user', id: u.id }, [['system', null, 'gems_issued_promo', -200], ['user', u.id, 'gems_promo', 200]], new Date(now.getTime() - DAY))) {
      await db.gemLot.create({ data: { subjectType: 'user', subjectId: u.id, source: 'welcome', amount: 200, remaining: 200, expiresAt: new Date(now.getTime() + 89 * DAY) } });
      bump('ledger_tx');
    }
  }
  const liveCampaigns = await db.campaign.findMany({ where: { status: 'live', isTest: false, brand: { name: { in: Object.keys(brandPlans) } } }, orderBy: { feedScore: 'desc' }, take: 8, select: { id: true, title: true, brandId: true, criteria: { select: { categoryKey: true } }, brand: { select: { city: true } } } });
  const kinds = ['campaign_boost', 'campaign_boost', 'urgent_tag', 'featured_badge', 'campaign_boost', 'carousel_slot', 'urgent_tag', 'campaign_boost'];
  for (const [i, c] of liveCampaigns.entries()) {
    const kind = kinds[i]!;
    const product = DEFAULT_BOOST_PRODUCTS.find((p) => p.kind === kind)!;
    const days = kind === 'urgent_tag' ? 3 : 7;
    const perDay = product.pricing === 'auction' ? (product.minBidGemsPerDay ?? product.gemsPerDay) + i * 5 : product.gemsPerDay;
    const gems = perDay * days;
    const id = uid('seed_boost', `${kind}:${c.id}`);
    const start = new Date(now.getTime() - (1 + (i % 3)) * DAY);
    const owner = subjects.find((s) => s.type === 'brand' && s.id === c.brandId);
    if (!owner) continue;
    const exists = await db.boost.findUnique({ where: { id }, select: { id: true } });
    if (!exists) {
      await db.boost.create({ data: { id, kind, targetType: 'campaign', targetId: c.id, targetName: c.title, subjectType: 'brand', subjectId: c.brandId, createdById: owner.userId, category: c.criteria?.categoryKey ?? null, city: null, pricing: product.pricing, bidGemsPerDay: product.pricing === 'auction' ? perDay : null, gemsPaid: gems, source: 'gems', status: 'active', startsAt: start, endsAt: new Date(start.getTime() + days * DAY) } });
      await post(db, `boost:${id}`, 'spend', `${product.name}: ${c.title}`, { type: 'brand', id: c.brandId }, [['system', null, 'boost_escrow', gems], ['brand', c.brandId, 'gems_paid', -gems]], start, id);
      let imp = 0;
      let clk = 0;
      let conv = 0;
      for (let d = 0; d <= Math.floor((now.getTime() - start.getTime()) / DAY); d++) {
        const date = new Date(new Date(start.getTime() + d * DAY).toISOString().slice(0, 10));
        const im = 300 + ((i * 97 + d * 53) % 400);
        const cl = Math.round(im * (0.03 + (i % 4) * 0.01));
        const cv = Math.round(cl * 0.18);
        imp += im;
        clk += cl;
        conv += cv;
        await db.boostDaily.upsert({ where: { boostId_date: { boostId: id, date } }, create: { boostId: id, date, impressions: im, clicks: cl, conversions: cv }, update: {} });
      }
      await db.boost.update({ where: { id }, data: { impressions: imp, clicks: clk, conversions: conv } });
      bump('boosts');
    }
  }
  const owners = subjects.filter((s) => s.type === 'user').slice(0, 6);
  for (const [i, s] of owners.entries()) {
    await db.referralCode.upsert({ where: { userId: s.userId }, create: { userId: s.userId, code: `VP${uid('seed_ref', s.userId).replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6)}` }, update: {} });
    const referee = subjects.filter((x) => x.type === 'user')[i + 8];
    if (referee) {
      await db.referral.upsert({ where: { refereeId: referee.userId }, create: { referrerId: s.userId, refereeId: referee.userId, status: i % 2 ? 'pending' : 'rewarded', rewardedAt: i % 2 ? null : new Date(now.getTime() - 3 * DAY) }, update: {} });
      bump('referrals');
    }
  }
  const abandonedFor = subjects.find((s) => s.type === 'user' && s.status === 'none');
  if (abandonedFor) {
    const pack = packs.find((p) => p.key === 'gems_550')!;
    await db.storeOrder.upsert({ where: { id: uid('seed_store_order', 'abandoned') }, create: { id: uid('seed_store_order', 'abandoned'), subjectType: 'user', subjectId: abandonedFor.id, userId: abandonedFor.userId, itemType: 'gem_pack', itemId: pack.id, itemName: pack.name, channel: 'web', provider: 'razorpay', status: 'abandoned', listPaise: pack.pricePaise, totalPaise: pack.pricePaise, createdAt: new Date(now.getTime() - 2 * DAY) }, update: {} });
  }
  return counts;
}
