import { z } from 'zod';
import {
  CONTENT_TYPES,
  CREATOR_TIERS,
  CREDIT_REASONS,
  KYC_STATUSES,
  SOCIAL_ACCOUNT_STATUSES,
  SOCIAL_PLATFORMS,
  TRUST_BANDS,
} from '../enums.js';
import {
  emailSchema,
  indianMobileSchema,
  isoDateSchema,
  isoDateTimeSchema,
  paginationQuerySchema,
  paiseSchema,
  urlSchema,
  uuidSchema,
} from './common.js';

export const portfolioItemSchema = z.object({
  id: uuidSchema,
  brandName: z.string(),
  title: z.string(),
  type: z.enum(CONTENT_TYPES),
  coverUrl: z.string().nullish(),
  link: z.string(),
  views: z.number().int().nonnegative().nullish(),
  likes: z.number().int().nonnegative().nullish(),
  position: z.number().int().nonnegative(),
});
export type PortfolioItem = z.infer<typeof portfolioItemSchema>;

export const portfolioItemCreateBodySchema = z.object({
  brandName: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(160),
  type: z.enum(CONTENT_TYPES),
  link: urlSchema,
  coverKey: z.string().min(1).max(512).optional(),
  views: z.number().int().nonnegative().optional(),
  likes: z.number().int().nonnegative().optional(),
  position: z.number().int().nonnegative().optional(),
});
export type PortfolioItemCreateBody = z.infer<typeof portfolioItemCreateBodySchema>;

export const portfolioItemUpdateBodySchema = portfolioItemCreateBodySchema.partial().extend({
  coverKey: z.string().min(1).max(512).nullable().optional(),
});
export type PortfolioItemUpdateBody = z.infer<typeof portfolioItemUpdateBodySchema>;

export const portfolioTemplateSchema = z.object({
  id: uuidSchema,
  key: z.string(),
  name: z.string(),
  previewUrl: z.string().nullish(),
  accent: z.string(),
  layout: z.string(),
  font: z.string(),
});
export type PortfolioTemplate = z.infer<typeof portfolioTemplateSchema>;

export const portfolioExportBodySchema = z.object({
  templateId: z.string().min(1).max(40),
  itemIds: z.array(uuidSchema).max(60).default([]),
});
export type PortfolioExportBody = z.infer<typeof portfolioExportBodySchema>;

export const socialAccountSchema = z.object({
  platform: z.enum(SOCIAL_PLATFORMS),
  username: z.string(),
  connected: z.boolean(),
  status: z.enum(SOCIAL_ACCOUNT_STATUSES),
  followers: z.number().int().nonnegative().nullish(),
  lastSyncedAt: isoDateTimeSchema.nullish(),
});
export type SocialAccount = z.infer<typeof socialAccountSchema>;

export const socialPlatformParamSchema = z.object({ platform: z.enum(SOCIAL_PLATFORMS) });
export type SocialPlatformParam = z.infer<typeof socialPlatformParamSchema>;

export const socialConnectResultSchema = z.object({ authUrl: z.string() });
export type SocialConnectResult = z.infer<typeof socialConnectResultSchema>;

export const socialCallbackQuerySchema = z.object({
  code: z.string().optional(),
  state: z.string().min(8),
  error: z.string().optional(),
  error_description: z.string().optional(),
});
export type SocialCallbackQuery = z.infer<typeof socialCallbackQuerySchema>;

export const creatorPublicSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  handle: z.string(),
  avatarUrl: z.string().nullish(),
  coverUrl: z.string().nullish(),
  category: z.string(),
  tier: z.enum(CREATOR_TIERS),
  city: z.string().nullish(),
  state: z.string().nullish(),
  languages: z.array(z.string()),
  followers: z.number().int().nonnegative(),
  engagementRate: z.number().nonnegative(),
  avgViews: z.number().int().nonnegative(),
  trustScore: z.number().int().min(0).max(100).nullish(),
  trustBand: z.enum(TRUST_BANDS),
  premium: z.boolean(),
  yearsExperience: z.number().int().nonnegative(),
  portfolio: z.array(portfolioItemSchema).nullish(),
});
export type CreatorPublic = z.infer<typeof creatorPublicSchema>;

export const creatorProfileSchema = creatorPublicSchema.extend({
  bio: z.string().nullish(),
  ratePaise: paiseSchema.nullish(),
  email: z.string(),
  whatsapp: z.string(),
  socials: z.array(socialAccountSchema),
  kycStatus: z.enum(KYC_STATUSES),
});
export type CreatorProfile = z.infer<typeof creatorProfileSchema>;

export const creatorAdminSchema = creatorProfileSchema.extend({
  contactRevealed: z.boolean(),
  flags: z.array(z.string()),
  collabs: z.number().int().nonnegative(),
  createdAt: isoDateTimeSchema,
  cityTier: z.number().int().nullish(),
  status: z.string().nullish(),
  strikes: z.number().int().nonnegative().nullish(),
});
export type CreatorAdmin = z.infer<typeof creatorAdminSchema>;

export const creatorProfileUpdateBodySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    bio: z.string().trim().max(600).nullable(),
    category: z.string().min(1).max(40),
    city: z.string().trim().max(80),
    state: z.string().trim().max(80),
    languages: z.array(z.string().min(2).max(40)).min(1).max(10),
    ratePaise: paiseSchema.nullable(),
    yearsExperience: z.number().int().min(0).max(60),
    avatarKey: z.string().min(1).max(512),
    coverKey: z.string().min(1).max(512),
    email: emailSchema,
    whatsapp: indianMobileSchema,
  })
  .partial();
export type CreatorProfileUpdateBody = z.infer<typeof creatorProfileUpdateBodySchema>;

export const creditHistoryEntrySchema = z.object({
  id: uuidSchema,
  delta: z.number().int(),
  reason: z.enum(CREDIT_REASONS),
  label: z.string(),
  at: isoDateTimeSchema,
});
export type CreditHistoryEntry = z.infer<typeof creditHistoryEntrySchema>;

export const creditsSchema = z.object({
  balance: z.number().int(),
  monthlyFree: z.number().int().nonnegative(),
  usedThisMonth: z.number().int().nonnegative(),
  resetsOn: isoDateSchema,
  history: z.array(creditHistoryEntrySchema),
});
export type Credits = z.infer<typeof creditsSchema>;

export const creatorDashboardSchema = z.object({
  lifetimeCampaigns: z.number().int().nonnegative(),
  totalRevenuePaise: paiseSchema,
  timeSavedHours: z.number().nonnegative(),
  trustScore: z.number().int().min(0).max(100).nullish(),
  monthlyEarnings: z.array(z.object({ month: z.string(), valuePaise: paiseSchema })),
  activity: z.array(z.object({ text: z.string(), at: isoDateTimeSchema })),
});
export type CreatorDashboard = z.infer<typeof creatorDashboardSchema>;

export const rateCardBodySchema = z.object({
  brandName: z.string().trim().min(1).max(120),
  deliverables: z.array(z.string().trim().min(1).max(160)).min(1).max(20),
  ratePaise: paiseSchema.refine((v) => v > 0, 'Rate must be greater than zero'),
  validUntil: isoDateSchema.optional(),
  notes: z.string().trim().max(1000).optional(),
});
export type RateCardBody = z.infer<typeof rateCardBodySchema>;

export const creatorSettingsSchema = z.object({
  notifications: z.object({
    push: z.boolean(),
    email: z.boolean(),
    whatsapp: z.boolean(),
    newCampaigns: z.boolean(),
    applicationUpdates: z.boolean(),
    payouts: z.boolean(),
    reminders: z.boolean(),
  }),
  language: z.enum(['en', 'hi']),
  profileVisible: z.boolean(),
  preferredCategories: z.array(z.string()).max(12),
});
export type CreatorSettings = z.infer<typeof creatorSettingsSchema>;

export const creatorSettingsUpdateBodySchema = creatorSettingsSchema
  .extend({ notifications: creatorSettingsSchema.shape.notifications.partial() })
  .partial();
export type CreatorSettingsUpdateBody = z.infer<typeof creatorSettingsUpdateBodySchema>;

export const blockBrandBodySchema = z.object({
  brandId: uuidSchema,
  reason: z.string().trim().max(500).optional(),
});
export type BlockBrandBody = z.infer<typeof blockBrandBodySchema>;

export const blockedBrandSchema = z.object({
  brandId: uuidSchema,
  name: z.string(),
  logoUrl: z.string().nullish(),
  blockedAt: isoDateTimeSchema,
});
export type BlockedBrand = z.infer<typeof blockedBrandSchema>;

export const creatorPayoutsQuerySchema = paginationQuerySchema;
export type CreatorPayoutsQuery = z.infer<typeof creatorPayoutsQuerySchema>;
