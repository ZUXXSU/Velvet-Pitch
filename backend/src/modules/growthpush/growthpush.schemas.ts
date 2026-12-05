import { z } from 'zod';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const deviceSchema = z.object({
  provider: z.enum(['apns', 'fcm', 'webpush']),
  platform: z.enum(['ios', 'android', 'web']),
  token: z.string().min(8).max(4096).optional(),
  subscription: z.object({ endpoint: z.url().max(2048), keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(64) }) }).optional(),
  appVersion: z.string().max(40).optional(),
  locale: z.string().max(20).optional(),
});

export const preferencesSchema = z.object({
  enabled: z.boolean().optional(),
  categories: z.object({ applications: z.boolean(), messages: z.boolean(), social: z.boolean(), matches: z.boolean(), money: z.boolean(), marketing: z.boolean() }).partial().optional(),
  quietHours: z.object({ enabled: z.boolean(), start: hhmm, end: hhmm, timezone: z.string().min(1).max(64) }).partial().optional(),
});

export const limitSchema = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });

export const inventoryQuerySchema = z.object({ kind: z.enum(['campaign_boost', 'page_boost']).default('campaign_boost'), days: z.coerce.number().int().min(1).max(30).default(14) });
export const searchQuerySchema = z.object({ q: z.string().max(100).optional(), category: z.string().max(60).optional(), limit: z.coerce.number().int().min(1).max(5).default(2) });
export const eventSchema = z.object({ type: z.enum(['click', 'conversion']), placement: z.enum(['feed', 'search', 'suggested']) });
export const resultsQuerySchema = z.object({ range: z.enum(['7d', '30d', '90d']).default('30d') });
export const inventoryPutSchema = z.object({ slotsPerDay: z.number().int().min(0).max(1000), impressionsPerSlotPerDay: z.number().int().min(1).max(10_000_000), perViewerDailyCap: z.number().int().min(1).max(100), active: z.boolean() });
export const inventoryKindSchema = z.enum(['campaign_boost', 'page_boost']);

const banner = z.object({ title: z.string().min(1).max(120), body: z.string().min(1).max(400), imageUrl: z.url().nullish(), ctaLabel: z.string().max(40).nullish(), ctaLink: z.string().max(500).nullish() });
export const festiveSchema = z.object({
  key: z.string().regex(/^[a-z0-9_-]{2,60}$/),
  name: z.string().min(1).max(120),
  theme: z.enum(['diwali', 'holi', 'eoss', 'custom']),
  audience: z.enum(['creator', 'brand', 'all']).default('all'),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  banner,
  accent: hex,
  accentSecondary: hex,
  emoji: z.string().max(8).nullish(),
  offerKey: z.string().max(80).nullish(),
  priority: z.number().int().min(0).max(1000).optional(),
  active: z.boolean().optional(),
});
export const festiveUpdateSchema = festiveSchema.partial();

export const leaderboardQuerySchema = z.object({ month: month.optional(), limit: z.coerce.number().int().min(1).max(50).default(20) });
export const monthQuerySchema = z.object({ month: month.optional() });
export const monthParamSchema = month;
export const prizesSchema = z.object({ prizes: z.array(z.object({ rank: z.number().int().min(1).max(100), gems: z.number().int().min(0).max(1_000_000) })).max(100) });
