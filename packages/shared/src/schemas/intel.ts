import { z } from 'zod';
import { REPORT_RANGES, TRUST_BANDS } from '../enums.js';
import { isoDateSchema, isoDateTimeSchema, paiseSchema, uuidSchema } from './common.js';

export const postMetricsDailyPointSchema = z.object({
  date: isoDateSchema,
  views: z.number().int().nonnegative(),
});
export type PostMetricsDailyPoint = z.infer<typeof postMetricsDailyPointSchema>;

export const postMetricsSchema = z.object({
  views: z.number().int().nonnegative(),
  likes: z.number().int().nonnegative(),
  comments: z.number().int().nonnegative(),
  shares: z.number().int().nonnegative().nullish(),
  saves: z.number().int().nonnegative().nullish(),
  reach: z.number().int().nonnegative().nullish(),
  engagementRate: z.number().nonnegative(),
  capturedAt: isoDateTimeSchema,
  daily: z.array(postMetricsDailyPointSchema).nullish(),
});
export type PostMetrics = z.infer<typeof postMetricsSchema>;

export const trackedPostSchema = z.object({
  id: uuidSchema,
  applicationId: uuidSchema.nullish(),
  creatorId: uuidSchema,
  creatorName: z.string(),
  creatorHandle: z.string(),
  creatorAvatarUrl: z.string().nullish(),
  creatorCoverUrl: z.string().nullish(),
  creatorCategory: z.string().nullish(),
  platform: z.enum(['instagram', 'youtube']),
  url: z.string(),
  status: z.enum(['pending', 'tracking', 'completed', 'failed', 'unmatched']),
  postedAt: isoDateTimeSchema.nullish(),
  metrics: postMetricsSchema.nullish(),
});
export type TrackedPost = z.infer<typeof trackedPostSchema>;

export const trustComponentSchema = z.object({
  key: z.string(),
  label: z.string(),
  score: z.number(),
  weight: z.number(),
  peerMedian: z.number().nullish(),
  value: z.number().nullish(),
  reason: z.string(),
});
export type TrustComponent = z.infer<typeof trustComponentSchema>;

export const trustBreakdownSchema = z.object({
  score: z.number().int().min(0).max(100),
  band: z.enum(TRUST_BANDS),
  confidence: z.number().min(0).max(1),
  components: z.array(trustComponentSchema),
  caps: z.array(z.string()),
  computedAt: isoDateTimeSchema,
  isOverride: z.boolean().nullish(),
  overrideReason: z.string().nullish(),
});
export type TrustBreakdown = z.infer<typeof trustBreakdownSchema>;

export const hashtagsSchema = z.object({
  yourTop: z.array(
    z.object({
      tag: z.string(),
      posts: z.number().int().nonnegative(),
      avgViews: z.number().int().nonnegative(),
      lift: z.number(),
      lowEvidence: z.boolean(),
    }),
  ),
  competitors: z.array(
    z.object({
      tag: z.string(),
      creators: z.number().int().nonnegative(),
      avgViews: z.number().int().nonnegative(),
      lift: z.number(),
    }),
  ),
  trending: z.array(
    z.object({
      tag: z.string(),
      growth: z.number(),
      region: z.string(),
    }),
  ),
});
export type Hashtags = z.infer<typeof hashtagsSchema>;

export const reportsDashboardQuerySchema = z.object({
  range: z.enum(REPORT_RANGES).default('30d'),
});
export type ReportsDashboardQuery = z.infer<typeof reportsDashboardQuerySchema>;

export const brandDashboardSchema = z.object({
  kpis: z.object({
    liveCampaigns: z.number().int().nonnegative(),
    totalApplicants: z.number().int().nonnegative(),
    activeCreators: z.number().int().nonnegative(),
    totalReach: z.number().int().nonnegative(),
    totalEngagement: z.number().int().nonnegative(),
    spendMtdPaise: paiseSchema,
  }),
  weeklyReach: z.array(z.object({ day: z.string(), value: z.number().int().nonnegative() })),
});
export type BrandDashboard = z.infer<typeof brandDashboardSchema>;

export const campaignReportSchema = z.object({
  campaignId: uuidSchema,
  title: z.string(),
  reach: z.number().int().nonnegative(),
  engagement: z.number().int().nonnegative(),
  ctr: z.number().nonnegative(),
  posts: z.number().int().nonnegative(),
  cpePaise: paiseSchema,
});
export type CampaignReport = z.infer<typeof campaignReportSchema>;

export const campaignReportsQuerySchema = z.object({
  range: z.enum(REPORT_RANGES).default('30d'),
  campaignId: uuidSchema.optional(),
});
export type CampaignReportsQuery = z.infer<typeof campaignReportsQuerySchema>;

export const campaignReportListSchema = z.object({ data: z.array(campaignReportSchema) });
export type CampaignReportList = z.infer<typeof campaignReportListSchema>;
