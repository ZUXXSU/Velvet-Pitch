import type { ApplicationStatus, BrandRole, CampaignStatus, ContentType, CreatorTier, ReportRange } from '@velvet/api-client';

export const tierOptions: { value: CreatorTier; label: string; hint: string }[] = [
  { value: 'nano', label: 'Nano', hint: '1K–10K' },
  { value: 'micro', label: 'Micro', hint: '10K–100K' },
  { value: 'macro', label: 'Macro', hint: '100K–500K' },
  { value: 'mega', label: 'Mega', hint: '500K–1M' },
  { value: 'celebrity', label: 'Celebrity', hint: '1M+' },
];

export const contentTypeOptions: { value: ContentType; label: string }[] = [
  { value: 'reel', label: 'Reel' },
  { value: 'post', label: 'Post' },
  { value: 'video', label: 'Video' },
  { value: 'story', label: 'Story' },
  { value: 'mixed', label: 'Mixed' },
];

export const campaignTabs: { value: CampaignStatus; label: string }[] = [
  { value: 'live', label: 'Live' },
  { value: 'draft', label: 'Draft' },
  { value: 'completed', label: 'Completed' },
  { value: 'paused', label: 'Paused' },
];

export const applicationStatusOptions: { value: ApplicationStatus; label: string }[] = [
  { value: 'applied', label: 'Applied' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'content_submitted', label: 'Content submitted' },
  { value: 'live', label: 'Live' },
  { value: 'completed', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' },
];

export const rangeOptions: { value: ReportRange; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'all', label: 'All time' },
];

export const brandRoleOptions: { value: BrandRole; label: string; description: string }[] = [
  { value: 'owner', label: 'Owner', description: 'Full access incl. billing and team' },
  { value: 'campaign_manager', label: 'Campaign manager', description: 'Create campaigns, review applicants' },
  { value: 'analyst', label: 'Analyst', description: 'Read-only reports and exports' },
  { value: 'finance', label: 'Finance', description: 'Invoices and payments' },
];

export function roleLabel(role: BrandRole): string {
  return brandRoleOptions.find((r) => r.value === role)?.label ?? role;
}

export function tierLabel(tier: CreatorTier): string {
  return tierOptions.find((t) => t.value === tier)?.label ?? tier;
}

export const agencyFeeText = {
  paid: 'Fixed budget in ₹ per creator. Velvet Pitch takes a 12–14% agency fee.',
  barter: 'Product or service exchange. 8–15% agency fee on the declared product value.',
} as const;
