import { z } from 'zod';
import { APPLICATION_ACTIONS, APPLICATION_STATUSES, PAYOUT_STATUSES } from '../enums.js';
import { campaignSummarySchema } from './campaign.js';
import { isoDateSchema, isoDateTimeSchema, paginationQuerySchema, paiseSchema, urlSchema, uuidSchema } from './common.js';
import { creatorPublicSchema } from './creator.js';
import { postMetricsSchema } from './intel.js';

export const applicationTimelineEntrySchema = z.object({
  event: z.string(),
  at: isoDateTimeSchema,
  actor: z.string().nullish(),
});
export type ApplicationTimelineEntry = z.infer<typeof applicationTimelineEntrySchema>;

export const applicationPayoutSchema = z.object({
  amountPaise: paiseSchema,
  status: z.enum(PAYOUT_STATUSES),
  expectedAt: isoDateSchema.nullish(),
  paidAt: isoDateTimeSchema.nullish(),
  utr: z.string().nullish(),
});
export type ApplicationPayout = z.infer<typeof applicationPayoutSchema>;

export const applicationSchema = z.object({
  id: uuidSchema,
  campaign: campaignSummarySchema,
  creator: creatorPublicSchema.nullish(),
  status: z.enum(APPLICATION_STATUSES),
  appliedAt: isoDateTimeSchema,
  note: z.string().nullish(),
  creditCost: z.number().int().nonnegative(),
  reason: z.string().nullish(),
  liveLink: z.string().nullish(),
  metrics: postMetricsSchema.nullish(),
  timeline: z.array(applicationTimelineEntrySchema),
  payout: applicationPayoutSchema.nullish(),
});
export type Application = z.infer<typeof applicationSchema>;

export const applyResultSchema = z.object({
  application: applicationSchema,
  creditsCharged: z.number().int().nonnegative(),
  balanceAfter: z.number().int(),
});
export type ApplyResult = z.infer<typeof applyResultSchema>;

export const creatorApplicationsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(APPLICATION_STATUSES).optional(),
});
export type CreatorApplicationsQuery = z.infer<typeof creatorApplicationsQuerySchema>;

export const submissionBodySchema = z.object({
  url: urlSchema,
  caption: z.string().trim().max(2200).optional(),
  proofKey: z.string().min(1).max(512).optional(),
});
export type SubmissionBody = z.infer<typeof submissionBodySchema>;

export const submissionSchema = z.object({
  id: uuidSchema,
  url: z.string(),
  caption: z.string().nullish(),
  status: z.enum(['pending', 'accepted', 'rejected']),
  createdAt: isoDateTimeSchema,
  reviewNote: z.string().nullish(),
});
export type Submission = z.infer<typeof submissionSchema>;

export const brandApplicationsQuerySchema = paginationQuerySchema.extend({
  campaignId: uuidSchema.optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
});
export type BrandApplicationsQuery = z.infer<typeof brandApplicationsQuerySchema>;

export const applicationDecisionBodySchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});
export type ApplicationDecisionBody = z.infer<typeof applicationDecisionBodySchema>;

export const applicationsBulkBodySchema = z.object({
  ids: z.array(uuidSchema).min(1).max(100),
  action: z.enum(APPLICATION_ACTIONS),
  reason: z.string().trim().max(1000).optional(),
});
export type ApplicationsBulkBody = z.infer<typeof applicationsBulkBodySchema>;

export const applicationsBulkResultSchema = z.object({
  updated: z.array(uuidSchema),
  failed: z.array(z.object({ id: uuidSchema, code: z.string(), message: z.string() })),
});
export type ApplicationsBulkResult = z.infer<typeof applicationsBulkResultSchema>;

export const applicationStageBodySchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  note: z.string().trim().max(1000).optional(),
  liveLink: urlSchema.optional(),
});
export type ApplicationStageBody = z.infer<typeof applicationStageBodySchema>;
