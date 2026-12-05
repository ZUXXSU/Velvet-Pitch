import { z } from 'zod';
import {
  APPLICATION_STATUSES,
  CAMPAIGN_STATUSES,
  CAMPAIGN_TYPES,
  CONTENT_TYPES,
  CREATOR_TIERS,
  KYC_STATUSES,
  PERMISSION_KEYS,
} from '@velvet/shared';

const uuid = z.string().uuid();
const paise = z.number().int().nonnegative().max(1_000_000_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
const storageKey = z
  .string()
  .min(3)
  .max(512)
  .regex(/^[A-Za-z0-9/_.\-]+$/, 'Invalid storage key')
  .refine((k) => !k.includes('..'), 'Invalid storage key');

const listOf = <T extends z.ZodType>(item: T) =>
  z.preprocess((v) => {
    if (v === undefined || v === null || v === '') return undefined;
    const arr = Array.isArray(v) ? v : String(v).split(',');
    const out = arr.map((s) => String(s).trim()).filter(Boolean);
    return out.length ? out : undefined;
  }, z.array(item).max(50).optional());

const boolish = z.preprocess((v) => {
  if (v === 'true' || v === '1' || v === true) return true;
  if (v === 'false' || v === '0' || v === false) return false;
  return undefined;
}, z.boolean().optional());

const num = z.coerce.number().finite();

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().trim().max(64).optional(),
});
export type PageQuery = z.infer<typeof pageQuerySchema>;


export const CREATOR_SORT_FIELDS = ['createdAt', 'followers', 'engagementRate', 'avgViews', 'trustScore', 'ratePaise', 'name', 'collabs'] as const;

export const adminCreatorQuerySchema = pageQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  tier: listOf(z.enum(CREATOR_TIERS)),
  'tier[]': listOf(z.enum(CREATOR_TIERS)),
  language: listOf(z.string().trim().min(2).max(10)),
  'language[]': listOf(z.string().trim().min(2).max(10)),
  state: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  cityTier: listOf(z.coerce.number().int().min(1).max(3)),
  'cityTier[]': listOf(z.coerce.number().int().min(1).max(3)),
  category: listOf(z.string().trim().min(2).max(40)),
  'category[]': listOf(z.string().trim().min(2).max(40)),
  minEngagement: num.min(0).max(100).optional(),
  maxEngagement: num.min(0).max(100).optional(),
  minAvgViews: z.coerce.number().int().nonnegative().optional(),
  maxAvgViews: z.coerce.number().int().nonnegative().optional(),
  rateMin: z.coerce.number().int().nonnegative().optional(),
  rateMax: z.coerce.number().int().nonnegative().optional(),
  minTrust: z.coerce.number().int().min(0).max(100).optional(),
  premium: boolish,
  kycStatus: z.enum(KYC_STATUSES).optional(),
});
export type AdminCreatorQuery = z.infer<typeof adminCreatorQuerySchema>;

export const adminCreatorPatchSchema = z
  .object({
    premium: z.boolean().optional(),
    tierOverride: z.enum(CREATOR_TIERS).nullable().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
    flags: z.array(z.string().trim().min(2).max(40)).max(20).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type AdminCreatorPatch = z.infer<typeof adminCreatorPatchSchema>;

export const REVEAL_REASON_CODES = [
  'execution_coordination',
  'payout_support',
  'kyc_support',
  'dispute_resolution',
  'creator_request',
  'legal_request',
  'fraud_investigation',
] as const;

export const revealContactSchema = z
  .object({ reasonCode: z.enum(REVEAL_REASON_CODES), note: z.string().trim().max(500).optional() })
  .strict();
export type RevealContactInput = z.infer<typeof revealContactSchema>;


export const adminBrandQuerySchema = pageQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  verified: boolish,
  status: z.enum(['pending', 'active', 'suspended', 'deleted']).optional(),
  category: z.string().trim().max(40).optional(),
});
export type AdminBrandQuery = z.infer<typeof adminBrandQuerySchema>;

const gstin = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Invalid GSTIN');

export const adminBrandCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    legalName: z.string().trim().max(200).optional(),
    gstin: gstin.optional(),
    category: z.string().trim().min(2).max(40),
    city: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    website: z.string().trim().url().max(300).optional(),
    about: z.string().trim().max(2000).optional(),
    logoKey: storageKey.optional(),
    billingEmail: z.string().trim().toLowerCase().email().max(254).optional(),
    owner: z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        email: z.string().trim().toLowerCase().email().max(254),
      })
      .strict(),
    verified: z.boolean().optional(),
  })
  .strict();
export type AdminBrandCreate = z.infer<typeof adminBrandCreateSchema>;

export const adminBrandPatchSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    legalName: z.string().trim().max(200).nullable().optional(),
    gstin: gstin.nullable().optional(),
    category: z.string().trim().min(2).max(40).optional(),
    city: z.string().trim().max(80).nullable().optional(),
    state: z.string().trim().max(80).nullable().optional(),
    website: z.string().trim().url().max(300).nullable().optional(),
    about: z.string().trim().max(2000).nullable().optional(),
    billingEmail: z.string().trim().toLowerCase().email().max(254).nullable().optional(),
    status: z.enum(['pending', 'active', 'suspended']).optional(),
    handles: z.array(z.string().trim().min(2).max(60)).max(10).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type AdminBrandPatch = z.infer<typeof adminBrandPatchSchema>;


export const adminCampaignQuerySchema = pageQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  brandId: uuid.optional(),
  status: z.enum(CAMPAIGN_STATUSES).optional(),
  type: z.enum(CAMPAIGN_TYPES).optional(),
  managed: boolish,
});
export type AdminCampaignQuery = z.infer<typeof adminCampaignQuerySchema>;

const criteriaSchema = z
  .object({
    category: z.string().trim().max(40).nullable().optional(),
    tiers: z.array(z.enum(CREATOR_TIERS)).max(5).default([]),
    languages: z.array(z.string().trim().min(2).max(10)).max(20).default([]),
    locations: z.array(z.string().trim().min(2).max(80)).max(50).default([]),
    minEngagement: z.number().min(0).max(100).nullable().optional(),
    minFollowers: z.number().int().nonnegative().nullable().optional(),
  })
  .strict();

const campaignBase = {
  title: z.string().trim().min(3).max(140),
  coverKey: storageKey.nullable().optional(),
  type: z.enum(CAMPAIGN_TYPES),
  contentType: z.enum(CONTENT_TYPES),
  budgetPaise: paise.nullable().optional(),
  productValuePaise: paise.nullable().optional(),
  deliverables: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
  slots: z.number().int().min(1).max(10_000),
  deadline: isoDate,
  guidelines: z.string().trim().max(10_000).default(''),
  criteria: criteriaSchema.default({ tiers: [], languages: [], locations: [] }),
  creditCost: z.number().int().min(0).max(1000).optional(),
  delegateToVelvet: z.boolean().optional(),
};

export const adminCampaignCreateSchema = z
  .object({ brandId: uuid, ...campaignBase, publish: z.boolean().default(false), campaignRequestId: uuid.optional() })
  .strict();
export type AdminCampaignCreate = z.infer<typeof adminCampaignCreateSchema>;

export const adminCampaignPatchSchema = z
  .object({
    title: campaignBase.title.optional(),
    coverKey: campaignBase.coverKey,
    type: campaignBase.type.optional(),
    contentType: campaignBase.contentType.optional(),
    budgetPaise: campaignBase.budgetPaise,
    productValuePaise: campaignBase.productValuePaise,
    deliverables: campaignBase.deliverables.optional(),
    slots: campaignBase.slots.optional(),
    deadline: isoDate.optional(),
    guidelines: z.string().trim().max(10_000).optional(),
    criteria: criteriaSchema.optional(),
    creditCost: campaignBase.creditCost,
    delegateToVelvet: z.boolean().optional(),
    status: z.enum(CAMPAIGN_STATUSES).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type AdminCampaignPatch = z.infer<typeof adminCampaignPatchSchema>;

export const CAMPAIGN_REQUEST_STATUSES = ['new', 'in_progress', 'converted', 'rejected'] as const;
export type CampaignRequestApiStatus = (typeof CAMPAIGN_REQUEST_STATUSES)[number];
const LEGACY_REQUEST_STATUS: Record<string, CampaignRequestApiStatus> = { open: 'new', done: 'converted' };
const campaignRequestStatus = z.preprocess((v) => (typeof v === 'string' && v in LEGACY_REQUEST_STATUS ? LEGACY_REQUEST_STATUS[v] : v), z.enum(CAMPAIGN_REQUEST_STATUSES));

export const campaignRequestQuerySchema = pageQuerySchema.extend({
  status: campaignRequestStatus.optional(),
  brandId: uuid.optional(),
});
export type CampaignRequestQuery = z.infer<typeof campaignRequestQuerySchema>;

export const campaignRequestPatchSchema = z
  .object({
    status: campaignRequestStatus,
    campaignId: uuid.nullable().optional(),
    note: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine((v) => v.status !== 'converted' || !!v.campaignId, { message: 'campaignId is required when status is converted', path: ['campaignId'] });
export type CampaignRequestPatch = z.infer<typeof campaignRequestPatchSchema>;


export const approvalsQuerySchema = pageQuerySchema.extend({
  campaignId: uuid.optional(),
  brandId: uuid.optional(),
  status: z.enum(['applied', 'under_review']).optional(),
});
export type ApprovalsQuery = z.infer<typeof approvalsQuerySchema>;

export const decideSchema = z.object({ reason: z.string().trim().max(500).optional() }).strict();
export type DecideInput = z.infer<typeof decideSchema>;

export const EXECUTION_STAGES = ['shortlisted', 'content_submitted', 'live', 'completed'] as const;
export type ExecutionStage = (typeof EXECUTION_STAGES)[number];

export const executionQuerySchema = z.object({
  stage: z.enum(EXECUTION_STAGES).optional(),
  campaignId: uuid.optional(),
  brandId: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});
export type ExecutionQuery = z.infer<typeof executionQuerySchema>;

export const stagePatchSchema = z
  .object({
    status: z.enum(['content_submitted', 'live', 'completed', 'shortlisted']),
    note: z.string().trim().max(1000).optional(),
    liveLink: z.string().trim().url().max(500).optional(),
  })
  .strict();
export type StagePatch = z.infer<typeof stagePatchSchema>;

export const ALL_APPLICATION_STATUSES = APPLICATION_STATUSES;


const permissionKey = z.enum(PERMISSION_KEYS);

export const roleCreateSchema = z
  .object({
    key: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9_]{2,47}$/, 'Use lower_snake_case (3–48 chars)')
      .optional(),
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(300).optional(),
    permissions: z.array(permissionKey).max(PERMISSION_KEYS.length).default([]),
  })
  .strict();
export type RoleCreate = z.infer<typeof roleCreateSchema>;

export const rolePatchSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(300).nullable().optional(),
    permissions: z.array(permissionKey).max(PERMISSION_KEYS.length).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type RolePatch = z.infer<typeof rolePatchSchema>;

export const staffQuerySchema = pageQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  roleId: uuid.optional(),
  includeDisabled: boolish,
});
export type StaffQuery = z.infer<typeof staffQuerySchema>;

export const staffInviteSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    name: z.string().trim().min(2).max(80).optional(),
    roleIds: z.array(uuid).min(1).max(20),
    title: z.string().trim().max(80).optional(),
    department: z.string().trim().max(80).optional(),
  })
  .strict();
export type StaffInvite = z.infer<typeof staffInviteSchema>;

export const staffPatchSchema = z
  .object({
    roleIds: z.array(uuid).max(20).optional(),
    disabled: z.boolean().optional(),
    title: z.string().trim().max(80).nullable().optional(),
    department: z.string().trim().max(80).nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type StaffPatch = z.infer<typeof staffPatchSchema>;


export const auditQuerySchema = pageQuerySchema.extend({
  entityType: z.string().trim().max(64).optional(),
  entityId: z.string().trim().max(64).optional(),
  actorId: uuid.optional(),
  action: z.string().trim().max(96).optional(),
  from: z.string().datetime({ offset: true }).or(isoDate).optional(),
  to: z.string().datetime({ offset: true }).or(isoDate).optional(),
});
export type AuditQuery = z.infer<typeof auditQuerySchema>;

export const auditVerifyQuerySchema = z.object({
  fromId: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100_000).default(10_000),
});
export type AuditVerifyQuery = z.infer<typeof auditVerifyQuerySchema>;


export const moderationQuerySchema = pageQuerySchema.extend({
  status: z.enum(['pending', 'allowed', 'masked', 'struck']).default('pending'),
  entityType: z.string().trim().max(40).optional(),
  userId: uuid.optional(),
});
export type ModerationQuery = z.infer<typeof moderationQuerySchema>;

export const moderationResolveSchema = z
  .object({ action: z.enum(['allow', 'mask', 'strike']), note: z.string().trim().max(500).optional() })
  .strict();
export type ModerationResolve = z.infer<typeof moderationResolveSchema>;
