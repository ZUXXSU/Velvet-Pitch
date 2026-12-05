import type { BrandRole } from '@velvet/shared';

export const DEFAULT_MONTHLY_FREE_CREDITS = 100;
export const IST_OFFSET_MS = 330 * 60 * 1000;

export const CREDIT_COST_MIN = 25;
export const CREDIT_COST_MAX = 50;
export const CREDIT_COST_TIERS: ReadonlyArray<{ maxPerSlotPaise: number; cost: number }> = [
  { maxPerSlotPaise: 5_000_00, cost: 25 },
  { maxPerSlotPaise: 15_000_00, cost: 30 },
  { maxPerSlotPaise: 30_000_00, cost: 35 },
  { maxPerSlotPaise: 60_000_00, cost: 40 },
  { maxPerSlotPaise: 1_00_000_00, cost: 45 },
];

export const BRAND_DECIDER_ROLES: readonly BrandRole[] = ['owner', 'campaign_manager'];
export const BRAND_CAMPAIGN_EDITOR_ROLES: readonly BrandRole[] = ['owner', 'campaign_manager'];
export const BRAND_READ_ROLES: readonly BrandRole[] = ['owner', 'campaign_manager', 'analyst'];
export const BRAND_PROFILE_EDITOR_ROLES: readonly BrandRole[] = ['owner'];
export const BRAND_ANY_ROLE: readonly BrandRole[] = ['owner', 'campaign_manager', 'analyst', 'finance'];

export const INVITE_TTL_DAYS = 7;
export const INVITE_MAX_RESENDS = 5;

export const EXECUTION_PERMISSION = 'application.execute';
export const CAMPAIGN_REQUEST_PERMISSION = 'campaign_request.manage';
export const STAFF_NOTIFY_LIMIT = 50;

export const WITHDRAW_REFUNDABLE_STATUSES = ['applied'] as const;
export const SUBMITTABLE_STATUSES = ['shortlisted', 'content_submitted'] as const;
export const LIVE_EDITABLE_FIELDS = ['guidelines', 'deadline', 'slots', 'coverKey', 'deliverables', 'pageId'] as const;
export const EDITABLE_STATUSES = ['draft', 'pending_review', 'paused'] as const;

export const MODERATION_ENTITY = {
  application: 'application',
  submission: 'submission',
  campaign: 'campaign',
  campaignDeliverable: 'campaign_deliverable',
  campaignRequest: 'campaign_request',
  creatorBio: 'creator_bio',
  portfolio: 'portfolio',
  brandProfile: 'brand_profile',
} as const;
export type ModerationEntityType = (typeof MODERATION_ENTITY)[keyof typeof MODERATION_ENTITY];

export const STRIKE_RESTRICT_THRESHOLD = 3;
export const STRIKE_SUSPEND_THRESHOLD = 5;
export const STRIKE_TTL_DAYS = 180;
