import { z } from 'zod';
import { BOOST_KINDS, CHANNELS, ENTITLEMENT_KEYS, PERIODS } from './commerce.constants.js';

const paging = { page: z.coerce.number().int().min(1).optional(), pageSize: z.coerce.number().int().min(1).max(100).optional() };
export const cursorSchema = z.object({ cursor: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(50).default(20) });
export const channelQuerySchema = z.object({ channel: z.enum(CHANNELS).default('web') });

export const itemSchema = z.object({ type: z.enum(['gem_pack', 'subscription', 'bundle', 'credit_pack']), id: z.string().min(1).max(80), period: z.enum(PERIODS).optional() });
export const checkoutBodySchema = z.object({ item: itemSchema, couponCode: z.string().trim().min(2).max(40).optional(), channel: z.enum(CHANNELS).default('web') });
export const verifyBodySchema = z.object({ orderId: z.uuid(), provider: z.string().max(20), paymentId: z.string().max(200).optional(), signature: z.string().max(500).optional() });
export const couponValidateBodySchema = z.object({ code: z.string().trim().min(2).max(40), item: itemSchema });

export const subscriptionCheckoutBodySchema = z.object({ planKey: z.string().min(2).max(60), period: z.enum(PERIODS), couponCode: z.string().trim().min(2).max(40).optional() });
export const subscriptionChangeBodySchema = z.object({ planKey: z.string().min(2).max(60), period: z.enum(PERIODS) });
export const reasonOptionalSchema = z.object({ reason: z.string().trim().max(500).optional() });
export const pauseBodySchema = z.object({ cycles: z.number().int().min(1).max(3) });
export const featureParamSchema = z.enum(ENTITLEMENT_KEYS);

export const boostBodySchema = z.object({
  kind: z.enum(BOOST_KINDS),
  targetId: z.uuid(),
  days: z.number().int().min(1).max(30).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  pricing: z.enum(['fixed', 'auction']).optional(),
  bidGemsPerDay: z.number().int().min(1).max(100000).optional(),
  source: z.enum(['gems', 'plan']).default('gems'),
  startsAt: z.iso.datetime().optional(),
});
export const boostEventBodySchema = z.object({ type: z.enum(['click', 'conversion']) });
export const boostListQuerySchema = z.object({ status: z.enum(['queued', 'scheduled', 'active', 'ended', 'canceled']).optional() });
export const limitQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) });

export const redeemBodySchema = z.object({ code: z.string().trim().min(4).max(20) });
export const leaderboardQuerySchema = z.object({ category: z.string().trim().max(60).optional(), period: z.enum(['30d', '90d', 'all']).default('30d'), limit: z.coerce.number().int().min(1).max(100).default(20) });

export const appleVerifyBodySchema = z.object({ signedTransaction: z.string().max(20000).optional(), receiptData: z.string().max(200000).optional(), transactionId: z.string().max(64).optional(), productId: z.string().min(1).max(200) });
export const googleVerifyBodySchema = z.object({ productId: z.string().min(1).max(200), purchaseToken: z.string().min(10).max(4000), kind: z.enum(['product', 'subscription']) });

export const aiBriefBodySchema = z.object({ goal: z.enum(['awareness', 'sales', 'app_installs', 'launch', 'ugc']), product: z.string().trim().min(2).max(120), audience: z.string().trim().min(2).max(200), tone: z.enum(['fun', 'premium', 'informative', 'emotional']).default('fun'), deliverables: z.array(z.string().trim().min(2).max(160)).max(10).optional(), budgetPaise: z.number().int().min(0).optional() });
export const insightsQuerySchema = z.object({ category: z.string().trim().max(60).optional() });

export const planCreateSchema = z.object({ key: z.string().regex(/^[a-z0-9_]{3,60}$/), audience: z.enum(['creator', 'brand']), name: z.string().min(2).max(60), rank: z.number().int().min(0).max(20), trialDays: z.number().int().min(0).max(60).default(0), entitlements: z.record(z.string(), z.union([z.number(), z.boolean()])), contactSales: z.boolean().optional() });
export const planUpdateSchema = planCreateSchema.omit({ key: true, audience: true }).partial().extend({ active: z.boolean().optional() });
export const pricesSchema = z.array(z.object({ period: z.enum(PERIODS), pricePaise: z.number().int().min(0), listPricePaise: z.number().int().min(0).optional(), appleProductId: z.string().max(200).nullable().optional(), googleProductId: z.string().max(200).nullable().optional(), active: z.boolean().optional() })).min(1).max(4);
export const packSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{3,60}$/),
  name: z.string().min(2).max(60),
  gems: z.number().int().min(1),
  bonusPct: z.number().int().min(0).max(200).default(0),
  pricePaise: z.number().int().min(100),
  salePricePaise: z.number().int().min(100).nullable().optional(),
  saleLabel: z.string().max(40).nullable().optional(),
  saleEndsAt: z.iso.datetime().nullable().optional(),
  audience: z.enum(['creator', 'brand', 'all']).default('all'),
  extras: z.object({ boosts: z.array(z.object({ kind: z.enum(BOOST_KINDS), days: z.number().int().min(1).max(30) })).max(5) }).nullable().optional(),
  appleProductId: z.string().max(200).nullable().optional(),
  googleProductId: z.string().max(200).nullable().optional(),
  active: z.boolean().optional(),
  sort: z.number().int().optional(),
});
export const packUpdateSchema = packSchema.omit({ key: true }).partial();
export const creditPackSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{3,60}$/),
  name: z.string().min(2).max(60),
  credits: z.number().int().min(1).max(100000),
  gemsPrice: z.number().int().min(1),
  pricePaise: z.number().int().min(100),
  appleProductId: z.string().max(200).nullable().optional(),
  googleProductId: z.string().max(200).nullable().optional(),
  active: z.boolean().optional(),
  sort: z.number().int().optional(),
});
export const creditPackUpdateSchema = creditPackSchema.omit({ key: true }).partial();
export const creditTopupBodySchema = z.object({ packKey: z.string().trim().min(1).max(60), payWith: z.literal('gems') });
export const couponSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{3,40}$/),
  kind: z.enum(['percent', 'flat']),
  value: z.number().int().min(1),
  appliesTo: z.array(z.enum(['gem_pack', 'subscription', 'bundle', 'boost', 'credit_pack'])).default([]),
  planKeys: z.array(z.string()).default([]),
  firstPurchaseOnly: z.boolean().default(false),
  maxUses: z.number().int().min(1).nullable().optional(),
  perUserLimit: z.number().int().min(1).default(1),
  startsAt: z.iso.datetime().nullable().optional(),
  endsAt: z.iso.datetime().nullable().optional(),
  active: z.boolean().optional(),
});
export const couponUpdateSchema = couponSchema.omit({ code: true }).partial();
export const offerSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{3,60}$/),
  kind: z.enum(['limited_time', 'win_back', 'abandoned_checkout', 'first_purchase']),
  title: z.string().min(2).max(80),
  body: z.string().min(2).max(300),
  audience: z.enum(['creator', 'brand', 'all']).default('all'),
  couponCode: z.string().max(40).nullable().optional(),
  packKey: z.string().max(60).nullable().optional(),
  planKey: z.string().max(60).nullable().optional(),
  startsAt: z.iso.datetime().nullable().optional(),
  endsAt: z.iso.datetime().nullable().optional(),
  active: z.boolean().optional(),
});
export const offerUpdateSchema = offerSchema.omit({ key: true }).partial();
export const boostProductSchema = z.object({ name: z.string().max(60).optional(), durations: z.array(z.number().int().min(1).max(30)).max(6).optional(), pricing: z.enum(['fixed', 'auction']).optional(), gemsPerDay: z.number().int().min(1).optional(), minBidGemsPerDay: z.number().int().min(1).nullable().optional(), slotsPerSegment: z.number().int().min(1).max(100).optional(), active: z.boolean().optional() });
export const adminOrdersQuerySchema = z.object({ status: z.string().max(20).optional(), channel: z.enum(CHANNELS).optional(), q: z.string().max(80).optional(), ...paging });
export const adminSubsQuerySchema = z.object({ status: z.string().max(20).optional(), planKey: z.string().max(60).optional(), ...paging });
export const refundBodySchema = z.object({ reason: z.string().trim().min(5).max(500), amountPaise: z.number().int().min(1).optional(), force: z.boolean().optional() });
export const grantBodySchema = z.object({ subjectType: z.enum(['user', 'brand']), subjectId: z.uuid(), amount: z.number().int().min(1).max(1_000_000), reason: z.string().trim().min(3).max(200), promo: z.boolean().default(true) });
export const revenueQuerySchema = z.object({ range: z.enum(['30d', '90d', '12m']).default('30d') });
