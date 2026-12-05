import { z } from 'zod';
import {
  ADMIN_ROLES,
  APPLICATION_STATUSES,
  CAMPAIGN_REQUEST_STATUSES,
  CAMPAIGN_STATUSES,
  CREATOR_TIERS,
  KYC_STATUSES,
  MODERATION_ACTIONS,
  MODERATION_STATUSES,
} from '../enums.js';
import { campaignFieldsBodySchema, queryArray, queryBoolean, refineCampaignBudget } from './campaign.js';
import {
  emailSchema,
  gstinSchema,
  indianMobileSchema,
  isoDateTimeSchema,
  paginationQuerySchema,
  paiseSchema,
  passwordSchema,
  uuidSchema,
} from './common.js';

export const ADMIN_CREATOR_SORT_FIELDS = [
  'name',
  'followers',
  'engagementRate',
  'avgViews',
  'trustScore',
  'ratePaise',
  'createdAt',
  'yearsExperience',
] as const;

export const adminCreatorsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  tier: queryArray(z.enum(CREATOR_TIERS)),
  language: queryArray(z.string().min(2).max(40)),
  state: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  cityTier: queryArray(z.coerce.number().int().min(1).max(3)),
  category: queryArray(z.string().min(1).max(40)),
  minEngagement: z.coerce.number().min(0).max(100).optional(),
  maxEngagement: z.coerce.number().min(0).max(100).optional(),
  minAvgViews: z.coerce.number().int().nonnegative().optional(),
  maxAvgViews: z.coerce.number().int().nonnegative().optional(),
  rateMin: z.coerce.number().int().nonnegative().optional(),
  rateMax: z.coerce.number().int().nonnegative().optional(),
  minTrust: z.coerce.number().int().min(0).max(100).optional(),
  premium: queryBoolean,
  kycStatus: z.enum(KYC_STATUSES).optional(),
});
export type AdminCreatorsQuery = z.infer<typeof adminCreatorsQuerySchema>;

export const adminCreatorUpdateBodySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    bio: z.string().trim().max(600).nullable(),
    category: z.string().min(1).max(40),
    tier: z.enum(CREATOR_TIERS),
    city: z.string().trim().max(80).nullable(),
    state: z.string().trim().max(80).nullable(),
    cityTier: z.number().int().min(1).max(3).nullable(),
    languages: z.array(z.string().min(2).max(40)).max(10),
    premium: z.boolean(),
    ratePaise: paiseSchema.nullable(),
    yearsExperience: z.number().int().min(0).max(60),
    flags: z.array(z.string().min(1).max(40)).max(20),
    status: z.enum(['pending', 'active', 'suspended']),
  })
  .partial();
export type AdminCreatorUpdateBody = z.infer<typeof adminCreatorUpdateBodySchema>;

export const REVEAL_REASON_CODES = ['support_request', 'execution', 'payout_issue', 'legal', 'fraud_investigation'] as const;
export type RevealReasonCode = (typeof REVEAL_REASON_CODES)[number];

export const revealContactBodySchema = z.object({
  reasonCode: z.enum(REVEAL_REASON_CODES),
  note: z.string().trim().max(500).optional(),
});
export type RevealContactBody = z.infer<typeof revealContactBodySchema>;

export const revealContactResultSchema = z.object({
  email: z.string(),
  whatsapp: z.string(),
  phone: z.string().nullish(),
  expiresAt: isoDateTimeSchema,
});
export type RevealContactResult = z.infer<typeof revealContactResultSchema>;

export const trustOverrideBodySchema = z.object({
  score: z.number().int().min(0).max(100),
  reason: z.string().trim().min(5).max(1000),
});
export type TrustOverrideBody = z.infer<typeof trustOverrideBodySchema>;

export const adminBrandsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  verified: queryBoolean,
  status: z.enum(['pending', 'active', 'suspended']).optional(),
  category: z.string().max(40).optional(),
});
export type AdminBrandsQuery = z.infer<typeof adminBrandsQuerySchema>;

export const adminBrandCreateBodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  legalName: z.string().trim().min(2).max(200).optional(),
  gstin: gstinSchema.optional(),
  category: z.string().min(1).max(40),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  website: z.url().optional(),
  owner: z.object({
    name: z.string().trim().min(2).max(80),
    email: emailSchema,
    phone: indianMobileSchema.optional(),
  }),
  verified: z.boolean().default(false),
});
export type AdminBrandCreateBody = z.infer<typeof adminBrandCreateBodySchema>;

export const adminBrandUpdateBodySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    legalName: z.string().trim().min(2).max(200).nullable(),
    gstin: gstinSchema.nullable(),
    category: z.string().min(1).max(40),
    city: z.string().trim().max(80).nullable(),
    state: z.string().trim().max(80).nullable(),
    website: z.url().nullable(),
    about: z.string().trim().max(2000).nullable(),
    status: z.enum(['pending', 'active', 'suspended']),
    rating: z.number().min(0).max(5).nullable(),
  })
  .partial();
export type AdminBrandUpdateBody = z.infer<typeof adminBrandUpdateBodySchema>;

export const adminCampaignsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(CAMPAIGN_STATUSES).optional(),
  brandId: uuidSchema.optional(),
  delegated: queryBoolean,
});
export type AdminCampaignsQuery = z.infer<typeof adminCampaignsQuerySchema>;

export const adminCampaignCreateBodySchema = campaignFieldsBodySchema
  .extend({ brandId: uuidSchema, publish: z.boolean().default(false) })
  .superRefine(refineCampaignBudget);
export type AdminCampaignCreateBody = z.infer<typeof adminCampaignCreateBodySchema>;

export const adminCampaignUpdateBodySchema = campaignFieldsBodySchema
  .extend({
    coverKey: z.string().min(1).max(512).nullable().optional(),
    status: z.enum(CAMPAIGN_STATUSES),
  })
  .partial()
  .superRefine((v, ctx) => {
    if (v.type) refineCampaignBudget(v, ctx);
  });
export type AdminCampaignUpdateBody = z.infer<typeof adminCampaignUpdateBodySchema>;

export const adminCampaignRequestsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(CAMPAIGN_REQUEST_STATUSES).optional(),
});
export type AdminCampaignRequestsQuery = z.infer<typeof adminCampaignRequestsQuerySchema>;

export const campaignRequestUpdateBodySchema = z
  .object({
    status: z.enum(CAMPAIGN_REQUEST_STATUSES),
    campaignId: uuidSchema.optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.status !== 'converted' || Boolean(v.campaignId), {
    path: ['campaignId'],
    message: 'campaignId is required when status is converted',
  });
export type CampaignRequestUpdateBody = z.infer<typeof campaignRequestUpdateBodySchema>;

export const adminApprovalsQuerySchema = paginationQuerySchema.extend({
  campaignId: uuidSchema.optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
});
export type AdminApprovalsQuery = z.infer<typeof adminApprovalsQuerySchema>;

export const adminExecutionQuerySchema = paginationQuerySchema.extend({
  stage: z.enum(APPLICATION_STATUSES).optional(),
  campaignId: uuidSchema.optional(),
});
export type AdminExecutionQuery = z.infer<typeof adminExecutionQuerySchema>;

export const permissionSchema = z.object({
  key: z.string(),
  resource: z.string(),
  action: z.string(),
  label: z.string(),
  description: z.string(),
  scopes: z.array(z.enum(['admin', 'brand'])),
  sensitive: z.boolean(),
});
export type PermissionDto = z.infer<typeof permissionSchema>;

export const rolePermissionGrantSchema = z.object({
  key: z.string().min(3).max(60),
  conditions: z.record(z.string(), z.unknown()).nullish(),
  fields: z.array(z.string()).nullish(),
});
export type RolePermissionGrant = z.infer<typeof rolePermissionGrantSchema>;

export const roleSchema = z.object({
  id: uuidSchema,
  key: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  scope: z.enum(['admin', 'brand']),
  isSystem: z.boolean(),
  permissions: z.array(rolePermissionGrantSchema),
  version: z.number().int(),
  memberCount: z.number().int().nonnegative().nullish(),
});
export type Role = z.infer<typeof roleSchema>;

export const roleCreateBodySchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{2,40}$/, 'Use lower_snake_case'),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional(),
  permissions: z.array(rolePermissionGrantSchema).max(100),
});
export type RoleCreateBody = z.infer<typeof roleCreateBodySchema>;

export const roleUpdateBodySchema = roleCreateBodySchema.omit({ key: true }).partial();
export type RoleUpdateBody = z.infer<typeof roleUpdateBodySchema>;

export const staffSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  email: z.string(),
  avatarUrl: z.string().nullish(),
  title: z.string().nullish(),
  roles: z.array(z.object({ id: uuidSchema, key: z.string(), name: z.string() })),
  mfaEnabled: z.boolean(),
  status: z.enum(['active', 'pending', 'suspended', 'deleted']),
  lastLoginAt: isoDateTimeSchema.nullish(),
  createdAt: isoDateTimeSchema,
});
export type Staff = z.infer<typeof staffSchema>;

export const staffCreateBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  roleIds: z.array(uuidSchema).min(1).max(20),
  title: z.string().trim().max(80).optional(),
  password: passwordSchema.optional(),
});
export type StaffCreateBody = z.infer<typeof staffCreateBodySchema>;

export const staffUpdateBodySchema = z.object({
  roleIds: z.array(uuidSchema).max(20),
  title: z.string().trim().max(80).optional(),
  disabled: z.boolean().optional(),
});
export type StaffUpdateBody = z.infer<typeof staffUpdateBodySchema>;

export const adminRoleKeySchema = z.enum(ADMIN_ROLES);

export const auditQuerySchema = paginationQuerySchema.extend({
  entityType: z.string().max(60).optional(),
  entityId: z.string().max(100).optional(),
  actorId: uuidSchema.optional(),
  action: z.string().max(100).optional(),
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
});
export type AuditQuery = z.infer<typeof auditQuerySchema>;

export const auditEntrySchema = z.object({
  id: z.string(),
  ts: isoDateTimeSchema,
  actorId: uuidSchema.nullish(),
  actorName: z.string().nullish(),
  actorType: z.string(),
  actorRole: z.string().nullish(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullish(),
  orgId: uuidSchema.nullish(),
  reasonCode: z.string().nullish(),
  ip: z.string().nullish(),
  diff: z.record(z.string(), z.unknown()).nullish(),
  hashValid: z.boolean().nullish(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const moderationQuerySchema = paginationQuerySchema.extend({
  status: z.enum(MODERATION_STATUSES).optional(),
  entityType: z.string().max(60).optional(),
});
export type ModerationQuery = z.infer<typeof moderationQuerySchema>;

export const moderationItemSchema = z.object({
  id: uuidSchema,
  entityType: z.string(),
  entityId: z.string(),
  field: z.string(),
  userId: uuidSchema.nullish(),
  userName: z.string().nullish(),
  masked: z.string(),
  detectors: z.array(z.object({ type: z.string(), score: z.number(), obfuscated: z.boolean().nullish() })),
  score: z.number().int(),
  status: z.enum(MODERATION_STATUSES),
  userStrikes: z.number().int().nonnegative().nullish(),
  createdAt: isoDateTimeSchema,
  decidedAt: isoDateTimeSchema.nullish(),
});
export type ModerationItem = z.infer<typeof moderationItemSchema>;

export const moderationResolveBodySchema = z.object({
  action: z.enum(MODERATION_ACTIONS),
  note: z.string().trim().max(1000).optional(),
});
export type ModerationResolveBody = z.infer<typeof moderationResolveBodySchema>;

export const adminOverviewSchema = z.object({
  counts: z.object({
    creators: z.number().int().nonnegative(),
    brands: z.number().int().nonnegative(),
    liveCampaigns: z.number().int().nonnegative(),
    pendingApprovals: z.number().int().nonnegative(),
    pendingKyc: z.number().int().nonnegative(),
    pendingCampaignRequests: z.number().int().nonnegative(),
    openDiscrepancies: z.number().int().nonnegative(),
    moderationQueue: z.number().int().nonnegative(),
    openDsr: z.number().int().nonnegative(),
  }),
  money: z.object({
    payoutsQueuedPaise: paiseSchema,
    payoutsPaidMtdPaise: paiseSchema,
    brandCollectionsMtdPaise: paiseSchema,
  }),
  recentActivity: z.array(z.object({ text: z.string(), at: isoDateTimeSchema, entityType: z.string().nullish(), entityId: z.string().nullish() })),
});
export type AdminOverview = z.infer<typeof adminOverviewSchema>;

export const adminReportsOverviewSchema = z.object({
  range: z.string(),
  signups: z.array(z.object({ date: z.string(), creators: z.number().int(), brands: z.number().int() })),
  applications: z.array(z.object({ date: z.string(), count: z.number().int() })),
  gmvPaise: paiseSchema,
  payoutsPaise: paiseSchema,
  commissionPaise: paiseSchema,
  topCategories: z.array(z.object({ category: z.string(), campaigns: z.number().int(), creators: z.number().int() })),
});
export type AdminReportsOverview = z.infer<typeof adminReportsOverviewSchema>;
