import { z } from 'zod';
import {
  CAMPAIGN_REQUEST_STATUSES,
  CAMPAIGN_STATUSES,
  CAMPAIGN_TYPES,
  CONTENT_TYPES,
  CREATOR_TIERS,
} from '../enums.js';
import { isoDateSchema, isoDateTimeSchema, paginationQuerySchema, paiseSchema, uuidSchema } from './common.js';

export function queryArray<T extends z.ZodType>(item: T) {
  return z.preprocess((v) => {
    if (v === undefined || v === null || v === '') return undefined;
    const arr = Array.isArray(v) ? v : [v];
    return arr
      .flatMap((x) => (typeof x === 'string' ? x.split(',') : [x]))
      .map((x) => (typeof x === 'string' ? x.trim() : x))
      .filter((x) => x !== '');
  }, z.array(item).optional());
}

export const queryBoolean = z.preprocess((v) => {
  if (v === undefined || v === '') return undefined;
  if (typeof v === 'boolean') return v;
  return ['true', '1', 'yes'].includes(String(v).toLowerCase());
}, z.boolean().optional());

export const avatarFallbackSchema = z.object({ initials: z.string(), hue: z.number().int().min(0).max(359) });
export type AvatarFallback = z.infer<typeof avatarFallbackSchema>;

export const brandSummarySchema = z.object({
  id: uuidSchema,
  name: z.string(),
  logoUrl: z.string().nullish(),
  coverUrl: z.string().nullish(),
  category: z.string(),
  city: z.string().nullish(),
  verified: z.boolean(),
  rating: z.number().nullish(),
  tier: z.string().nullish(),
  avatarFallback: avatarFallbackSchema.optional(),
});
export type BrandSummary = z.infer<typeof brandSummarySchema>;

export const campaignCriteriaSchema = z.object({
  category: z.string().nullish(),
  tiers: z.array(z.enum(CREATOR_TIERS)),
  languages: z.array(z.string()),
  locations: z.array(z.string()),
  minEngagement: z.number().nonnegative().nullish(),
  minFollowers: z.number().int().nonnegative().nullish(),
});
export type CampaignCriteria = z.infer<typeof campaignCriteriaSchema>;

export const pageSummarySchema = z.object({
  id: uuidSchema,
  slug: z.string(),
  name: z.string(),
  logoUrl: z.string().nullish(),
  categoryKey: z.string(),
  verified: z.boolean(),
  followersCount: z.number().int().nonnegative(),
  kind: z.enum(['master', 'branch', 'independent']).optional(),
  parentPageId: uuidSchema.nullish(),
  tier: z.string().nullish(),
  avatarFallback: avatarFallbackSchema.optional(),
});
export type PageSummary = z.infer<typeof pageSummarySchema>;

export const campaignSchema = z.object({
  id: uuidSchema,
  brand: brandSummarySchema,
  pageId: uuidSchema.nullish(),
  page: pageSummarySchema.nullish(),
  title: z.string(),
  coverUrl: z.string().nullish(),
  type: z.enum(CAMPAIGN_TYPES),
  contentType: z.enum(CONTENT_TYPES),
  budgetPaise: paiseSchema.nullish(),
  productValuePaise: paiseSchema.nullish(),
  deliverables: z.array(z.string()),
  slots: z.number().int().nonnegative(),
  slotsFilled: z.number().int().nonnegative(),
  applicantsCount: z.number().int().nonnegative(),
  deadline: isoDateSchema,
  guidelines: z.string(),
  criteria: campaignCriteriaSchema,
  status: z.enum(CAMPAIGN_STATUSES),
  creditCost: z.number().int().nonnegative(),
  createdAt: isoDateTimeSchema,
  publishedAt: isoDateTimeSchema.nullish(),
  hasApplied: z.boolean().nullish(),
});
export type Campaign = z.infer<typeof campaignSchema>;

export const campaignSummarySchema = campaignSchema.pick({
  id: true,
  title: true,
  coverUrl: true,
  type: true,
  brand: true,
  deadline: true,
});
export type CampaignSummary = z.infer<typeof campaignSummarySchema>;

export const campaignsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  type: z.enum(CAMPAIGN_TYPES).optional(),
  category: z.string().max(40).optional(),
  tier: z.enum(CREATOR_TIERS).optional(),
  budgetMin: z.coerce.number().int().nonnegative().optional(),
  budgetMax: z.coerce.number().int().nonnegative().optional(),
});
export type CampaignsQuery = z.infer<typeof campaignsQuerySchema>;

export const applyBodySchema = z.object({
  note: z.string().trim().max(1000).optional(),
});
export type ApplyBody = z.infer<typeof applyBodySchema>;

export const brandCampaignsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(CAMPAIGN_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
});
export type BrandCampaignsQuery = z.infer<typeof brandCampaignsQuerySchema>;

export const campaignCriteriaBodySchema = z.object({
  category: z.string().max(40).optional(),
  tiers: z.array(z.enum(CREATOR_TIERS)).max(5).default([]),
  languages: z.array(z.string().min(2).max(40)).max(20).default([]),
  locations: z.array(z.string().min(2).max(80)).max(50).default([]),
  minEngagement: z.number().min(0).max(100).optional(),
  minFollowers: z.number().int().nonnegative().optional(),
});
export type CampaignCriteriaBody = z.infer<typeof campaignCriteriaBodySchema>;

export const campaignFieldsBodySchema = z.object({
  title: z.string().trim().min(3).max(140),
  type: z.enum(CAMPAIGN_TYPES),
  contentType: z.enum(CONTENT_TYPES),
  budgetPaise: paiseSchema.optional(),
  productValuePaise: paiseSchema.optional(),
  deliverables: z.array(z.string().trim().min(1).max(160)).min(1).max(20),
  slots: z.number().int().min(1).max(1000),
  deadline: isoDateSchema,
  guidelines: z.string().trim().max(5000).default(''),
  coverKey: z.string().min(1).max(512).optional(),
  pageId: uuidSchema.optional(),
  criteria: campaignCriteriaBodySchema,
  creditCost: z.number().int().min(0).max(500).optional(),
});

export function refineCampaignBudget(v: { type?: 'paid' | 'barter'; budgetPaise?: number; productValuePaise?: number }, ctx: z.RefinementCtx) {
  if (v.type === 'paid' && (v.budgetPaise === undefined || v.budgetPaise <= 0)) {
    ctx.addIssue({ code: 'custom', path: ['budgetPaise'], message: 'Paid campaigns need a budget' });
  }
  if (v.type === 'barter' && (v.productValuePaise === undefined || v.productValuePaise <= 0)) {
    ctx.addIssue({ code: 'custom', path: ['productValuePaise'], message: 'Barter campaigns need a product value' });
  }
}

export const campaignCreateBodySchema = campaignFieldsBodySchema.superRefine(refineCampaignBudget);
export type CampaignCreateBody = z.infer<typeof campaignCreateBodySchema>;

export const campaignUpdateBodySchema = campaignFieldsBodySchema
  .extend({ coverKey: z.string().min(1).max(512).nullable().optional(), pageId: uuidSchema.nullable().optional() })
  .partial()
  .superRefine((v, ctx) => {
    if (v.type) refineCampaignBudget(v, ctx);
  });
export type CampaignUpdateBody = z.infer<typeof campaignUpdateBodySchema>;

export const delegationRulesSchema = z.object({
  delegateToVelvet: z.boolean(),
  autoApprove: z.boolean(),
  minEngagement: z.number().min(0).max(100).nullish(),
  minFollowers: z.number().int().nonnegative().nullish(),
  minTrustScore: z.number().int().min(0).max(100).nullish(),
});
export type DelegationRules = z.infer<typeof delegationRulesSchema>;

export const delegationRulesBodySchema = z.object({
  delegateToVelvet: z.boolean(),
  autoApprove: z.boolean(),
  minEngagement: z.number().min(0).max(100).nullable().optional(),
  minFollowers: z.number().int().nonnegative().nullable().optional(),
  minTrustScore: z.number().int().min(0).max(100).nullable().optional(),
});
export type DelegationRulesBody = z.infer<typeof delegationRulesBodySchema>;

export const campaignRequestBodySchema = z.object({
  brief: z.string().trim().min(10).max(5000),
});
export type CampaignRequestBody = z.infer<typeof campaignRequestBodySchema>;

export const campaignRequestSchema = z.object({
  id: uuidSchema,
  brand: brandSummarySchema,
  brief: z.string(),
  status: z.enum(CAMPAIGN_REQUEST_STATUSES),
  campaignId: uuidSchema.nullish(),
  requestedBy: z.object({ id: uuidSchema, name: z.string() }).nullish(),
  handledById: uuidSchema.nullish(),
  note: z.string().nullish(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type CampaignRequest = z.infer<typeof campaignRequestSchema>;
