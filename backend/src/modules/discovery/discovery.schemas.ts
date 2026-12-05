import { z } from 'zod';

export const DELIVERABLES = ['reel', 'post', 'story', 'video', 'ugc', 'live'] as const;

export const matchCampaignsBodySchema = z.object({ campaignIds: z.array(z.uuid()).min(1).max(50) });
export type MatchCampaignsBody = z.infer<typeof matchCampaignsBodySchema>;

export const matchFeedQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });
export type MatchFeedQuery = z.infer<typeof matchFeedQuerySchema>;

const filters = z.record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean()])).refine((v) => Object.keys(v).length <= 20, 'Too many filters');

export const savedSearchCreateSchema = z.object({
  kind: z.enum(['campaigns', 'creators']),
  name: z.string().trim().min(1).max(60),
  filters: filters.default({}),
  alerts: z.boolean().default(true),
});
export type SavedSearchCreate = z.infer<typeof savedSearchCreateSchema>;

export const savedSearchUpdateSchema = z.object({ name: z.string().trim().min(1).max(60).optional(), alerts: z.boolean().optional() });
export type SavedSearchUpdate = z.infer<typeof savedSearchUpdateSchema>;

export const rateCardBodySchema = z.object({
  items: z
    .array(
      z
        .object({ deliverable: z.enum(DELIVERABLES), minPaise: z.number().int().min(0).max(1_000_000_000), maxPaise: z.number().int().min(0).max(1_000_000_000).nullable().optional() })
        .refine((v) => v.maxPaise == null || v.maxPaise >= v.minPaise, { message: 'maxPaise must be ≥ minPaise', path: ['maxPaise'] }),
    )
    .max(DELIVERABLES.length),
});
export type RateCardBody = z.infer<typeof rateCardBodySchema>;

export const showcaseToggleSchema = z.object({ hidden: z.boolean() });
export type ShowcaseToggle = z.infer<typeof showcaseToggleSchema>;
