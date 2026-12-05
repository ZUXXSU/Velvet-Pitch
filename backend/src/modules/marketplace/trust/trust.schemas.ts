import { z } from 'zod';
import { pageSlugSchema, pageSocialsSchema } from '../pages/pages.schemas.js';

export const ENFORCEMENT_TARGETS = ['page', 'brand', 'creator', 'user'] as const;
export type EnforcementTarget = (typeof ENFORCEMENT_TARGETS)[number];
export const ENFORCEMENT_ACTIONS = ['suspend', 'terminate', 'reinstate'] as const;
export type EnforcementActionKind = (typeof ENFORCEMENT_ACTIONS)[number];

export const REPORT_TARGETS = ['page', 'campaign', 'creator', 'brand', 'review', 'content', 'post', 'comment'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export const REPORT_REASONS = ['fraud', 'non_payment', 'fake_followers', 'harassment', 'ip', 'spam', 'impersonation', 'contact_leak', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_ACTIONS = ['dismiss', 'warn', 'suspend', 'terminate'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];
export const URGENT_REASONS: readonly ReportReason[] = ['fraud', 'non_payment', 'harassment', 'contact_leak'];

const reason = z.string().trim().min(10).max(1000);
const listPaging = { page: z.coerce.number().int().min(1).optional(), pageSize: z.coerce.number().int().min(1).max(100).optional() };

export const branchRequestBodySchema = z.object({ masterPageId: z.uuid(), message: z.string().trim().max(500).optional() });
export type BranchRequestBody = z.infer<typeof branchRequestBodySchema>;

export const decisionBodySchema = z.object({ reason: z.string().trim().min(3).max(1000).optional() });
export type DecisionBody = z.infer<typeof decisionBodySchema>;

export const reasonBodySchema = z.object({ reason: z.string().trim().min(3).max(1000) });
export type ReasonBody = z.infer<typeof reasonBodySchema>;

export const branchRequestsQuerySchema = z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional(), ...listPaging });
export type BranchRequestsQuery = z.infer<typeof branchRequestsQuerySchema>;

export const adminPagesQuerySchema = z.object({
  kind: z.enum(['master', 'branch', 'independent']).optional(),
  status: z.enum(['active', 'suspended', 'terminated']).optional(),
  q: z.string().trim().min(1).max(80).optional(),
  ...listPaging,
});
export type AdminPagesQuery = z.infer<typeof adminPagesQuerySchema>;

export const masterPageCreateBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: pageSlugSchema.optional(),
  categoryKey: z.string().trim().min(1).max(60),
  bio: z.string().trim().max(1000).optional(),
  website: z.string().trim().url().max(300).optional(),
  socials: pageSocialsSchema.optional(),
});
export type MasterPageCreateBody = z.infer<typeof masterPageCreateBodySchema>;

export const adminPageUpdateBodySchema = masterPageCreateBodySchema.omit({ categoryKey: true }).partial().extend({ verified: z.boolean().optional() });
export type AdminPageUpdateBody = z.infer<typeof adminPageUpdateBodySchema>;

export const enforcementBodySchema = z.object({
  targetType: z.enum(ENFORCEMENT_TARGETS),
  targetId: z.uuid(),
  action: z.enum(ENFORCEMENT_ACTIONS),
  reason,
  appealable: z.boolean().default(true),
});
export type EnforcementBody = z.infer<typeof enforcementBodySchema>;

export const enforcementQuerySchema = z.object({
  status: z.enum(['pending_approval', 'applied', 'cancelled', 'overturned']).optional(),
  targetType: z.enum(ENFORCEMENT_TARGETS).optional(),
  ...listPaging,
});
export type EnforcementQuery = z.infer<typeof enforcementQuerySchema>;

export const appealBodySchema = z.object({ text: z.string().trim().min(20).max(2000) });
export type AppealBody = z.infer<typeof appealBodySchema>;

export const reportBodySchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.uuid(),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(2000).optional(),
  evidenceUrls: z.array(z.string().url().max(500)).max(5).default([]),
});
export type ReportBody = z.infer<typeof reportBodySchema>;

export const adminReportsQuerySchema = z.object({
  status: z.enum(['open', 'resolved']).optional(),
  targetType: z.enum(REPORT_TARGETS).optional(),
  reason: z.enum(REPORT_REASONS).optional(),
  assignee: z.string().max(40).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  ...listPaging,
});
export type AdminReportsQuery = z.infer<typeof adminReportsQuerySchema>;

export const assignBodySchema = z.object({ adminId: z.uuid().optional() });
export type AssignBody = z.infer<typeof assignBodySchema>;

export const resolveReportBodySchema = z.object({ action: z.enum(REPORT_ACTIONS), note: z.string().trim().min(5).max(1000) });
export type ResolveReportBody = z.infer<typeof resolveReportBodySchema>;

const score = z.number().int().min(1).max(5);
const reviewText = z.string().trim().max(1000).optional();
export const creatorReviewBodySchema = z.object({ paymentTimeliness: score, communication: score, briefClarity: score, text: reviewText });
export type CreatorReviewBody = z.infer<typeof creatorReviewBodySchema>;
export const brandReviewBodySchema = z.object({ quality: score, timeliness: score, professionalism: score, text: reviewText });
export type BrandReviewBody = z.infer<typeof brandReviewBodySchema>;
export const replyBodySchema = z.object({ text: z.string().trim().min(1).max(500) });
export type ReplyBody = z.infer<typeof replyBodySchema>;

export const candidatesQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  subjectType: z.enum(['brand', 'creator']).optional(),
  ...listPaging,
});
export type CandidatesQuery = z.infer<typeof candidatesQuerySchema>;

const tierRule = z
  .object({
    kycOrGstVerified: z.boolean(),
    kycVerified: z.boolean(),
    completedCampaigns: z.number().int().min(0),
    minAvgRating: z.number().min(0).max(5),
    minRatings: z.number().int().min(0),
    maxUpheldReports90d: z.number().int().min(0),
    maxDisputeRatePct: z.number().min(0).max(100),
    minAccountAgeDays: z.number().int().min(0),
  })
  .partial();
export type TierRule = z.infer<typeof tierRule>;

export const thresholdsSchema = z.object({
  brand: z.object({ verified: tierRule, trusted: tierRule, top_brand: tierRule }),
  creator: z.object({ rising: tierRule, pro: tierRule }),
});
export type Thresholds = z.infer<typeof thresholdsSchema>;

export const DEFAULT_THRESHOLDS: Thresholds = {
  brand: {
    verified: { kycOrGstVerified: true, completedCampaigns: 1, minAccountAgeDays: 0 },
    trusted: { kycOrGstVerified: true, completedCampaigns: 5, minAvgRating: 4.2, minRatings: 10, maxUpheldReports90d: 0, maxDisputeRatePct: 2, minAccountAgeDays: 60 },
    top_brand: { kycOrGstVerified: true, completedCampaigns: 20, minAvgRating: 4.5, minRatings: 30, maxUpheldReports90d: 0, maxDisputeRatePct: 1, minAccountAgeDays: 180 },
  },
  creator: {
    rising: { kycVerified: true, completedCampaigns: 1, minAccountAgeDays: 0 },
    pro: { kycVerified: true, completedCampaigns: 5, minAvgRating: 4.2, minRatings: 10, maxUpheldReports90d: 0, minAccountAgeDays: 60 },
  },
};

export const BRAND_TIERS = ['verified', 'trusted', 'top_brand'] as const;
export const CREATOR_TIERS = ['rising', 'pro'] as const;
