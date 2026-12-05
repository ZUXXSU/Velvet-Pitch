function defineEnum<const T extends readonly [string, ...string[]]>(values: T) {
  const map = Object.fromEntries(values.map((v) => [v, v])) as { readonly [K in T[number]]: K };
  return { values, map };
}

const _UserKind = defineEnum(['creator', 'brand_member', 'admin'] as const);
export const USER_KINDS = _UserKind.values;
export const UserKind = _UserKind.map;
export type UserKind = (typeof USER_KINDS)[number];

const _CreatorTier = defineEnum(['nano', 'micro', 'macro', 'mega', 'celebrity'] as const);
export const CREATOR_TIERS = _CreatorTier.values;
export const CreatorTier = _CreatorTier.map;
export type CreatorTier = (typeof CREATOR_TIERS)[number];

const _CampaignType = defineEnum(['paid', 'barter'] as const);
export const CAMPAIGN_TYPES = _CampaignType.values;
export const CampaignType = _CampaignType.map;
export type CampaignType = (typeof CAMPAIGN_TYPES)[number];

const _ContentType = defineEnum(['reel', 'post', 'video', 'story', 'mixed'] as const);
export const CONTENT_TYPES = _ContentType.values;
export const ContentType = _ContentType.map;
export type ContentType = (typeof CONTENT_TYPES)[number];

const _CampaignStatus = defineEnum(['draft', 'pending_review', 'live', 'paused', 'completed', 'cancelled'] as const);
export const CAMPAIGN_STATUSES = _CampaignStatus.values;
export const CampaignStatus = _CampaignStatus.map;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

const _ApplicationStatus = defineEnum([
  'applied',
  'under_review',
  'shortlisted',
  'rejected',
  'content_submitted',
  'live',
  'completed',
  'withdrawn',
] as const);
export const APPLICATION_STATUSES = _ApplicationStatus.values;
export const ApplicationStatus = _ApplicationStatus.map;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

const _PayoutStatus = defineEnum(['queued', 'processing', 'paid', 'failed', 'reversed', 'on_hold'] as const);
export const PAYOUT_STATUSES = _PayoutStatus.values;
export const PayoutStatus = _PayoutStatus.map;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

const _InvoiceStatus = defineEnum(['draft', 'pending', 'paid', 'void'] as const);
export const INVOICE_STATUSES = _InvoiceStatus.values;
export const InvoiceStatus = _InvoiceStatus.map;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

const _KycDocType = defineEnum(['pan', 'aadhaar', 'bank_account', 'cancelled_cheque', 'gst'] as const);
export const KYC_DOC_TYPES = _KycDocType.values;
export const KycDocType = _KycDocType.map;
export type KycDocType = (typeof KYC_DOC_TYPES)[number];

const _KycStatus = defineEnum(['not_started', 'pending', 'verified', 'rejected', 'skipped'] as const);
export const KYC_STATUSES = _KycStatus.values;
export const KycStatus = _KycStatus.map;
export type KycStatus = (typeof KYC_STATUSES)[number];

const _SocialPlatform = defineEnum(['instagram', 'youtube'] as const);
export const SOCIAL_PLATFORMS = _SocialPlatform.values;
export const SocialPlatform = _SocialPlatform.map;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

const _NotificationType = defineEnum([
  'shortlisted',
  'rejected',
  'payout',
  'credits',
  'new_campaign',
  'reminder',
  'applicant',
  'invoice',
  'report',
  'kyc',
  'system',
  'social',
] as const);
export const NOTIFICATION_TYPES = _NotificationType.values;
export const NotificationType = _NotificationType.map;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

const _BrandRole = defineEnum(['owner', 'campaign_manager', 'analyst', 'finance'] as const);
export const BRAND_ROLES = _BrandRole.values;
export const BrandRole = _BrandRole.map;
export type BrandRole = (typeof BRAND_ROLES)[number];

const _AdminRole = defineEnum([
  'super_admin',
  'brand_onboarding',
  'creator_onboarding',
  'campaign_support',
  'creator_support',
  'creator_approval',
  'execution',
  'finance',
  'compliance',
] as const);
export const ADMIN_ROLES = _AdminRole.values;
export const AdminRole = _AdminRole.map;
export type AdminRole = (typeof ADMIN_ROLES)[number];

const _CreditReason = defineEnum(['monthly_free', 'application_spend', 'refund', 'admin_adjust', 'bonus', 'purchase'] as const);
export const CREDIT_REASONS = _CreditReason.values;
export const CreditReason = _CreditReason.map;
export type CreditReason = (typeof CREDIT_REASONS)[number];

const _OtpChannel = defineEnum(['whatsapp', 'sms', 'email'] as const);
export const OTP_CHANNELS = _OtpChannel.values;
export const OtpChannel = _OtpChannel.map;
export type OtpChannel = (typeof OTP_CHANNELS)[number];

const _ExportFormat = defineEnum(['xlsx', 'csv', 'pdf'] as const);
export const EXPORT_FORMATS = _ExportFormat.values;
export const ExportFormat = _ExportFormat.map;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

const _OtpPurpose = defineEnum(['login', 'signup'] as const);
export const OTP_PURPOSES = _OtpPurpose.values;
export const OtpPurpose = _OtpPurpose.map;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

const _OnboardingStage = defineEnum(['signup', 'profile', 'complete'] as const);
export const ONBOARDING_STAGES = _OnboardingStage.values;
export const OnboardingStage = _OnboardingStage.map;
export type OnboardingStage = (typeof ONBOARDING_STAGES)[number];

const _TrustBand = defineEnum(['excellent', 'good', 'review', 'high_risk', 'unverified'] as const);
export const TRUST_BANDS = _TrustBand.values;
export const TrustBand = _TrustBand.map;
export type TrustBand = (typeof TRUST_BANDS)[number];

const _SocialAccountStatus = defineEnum(['active', 'reauth_required', 'disconnected'] as const);
export const SOCIAL_ACCOUNT_STATUSES = _SocialAccountStatus.values;
export const SocialAccountStatus = _SocialAccountStatus.map;
export type SocialAccountStatus = (typeof SOCIAL_ACCOUNT_STATUSES)[number];

const _JobStatus = defineEnum(['queued', 'running', 'done', 'failed'] as const);
export const JOB_STATUSES = _JobStatus.values;
export const JobStatus = _JobStatus.map;
export type JobStatus = (typeof JOB_STATUSES)[number];

const _UploadPurpose = defineEnum([
  'avatar',
  'brand_logo',
  'campaign_cover',
  'portfolio_cover',
  'kyc_document',
  'content_proof',
  'post_media',
  'story',
  'message_attachment',
  'brand_document',
] as const);
export const UPLOAD_PURPOSES = _UploadPurpose.values;
export const UploadPurpose = _UploadPurpose.map;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

const _DevicePlatform = defineEnum(['android', 'ios', 'web'] as const);
export const DEVICE_PLATFORMS = _DevicePlatform.values;
export const DevicePlatform = _DevicePlatform.map;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

const _ApplicationAction = defineEnum(['approve', 'shortlist', 'reject'] as const);
export const APPLICATION_ACTIONS = _ApplicationAction.values;
export const ApplicationAction = _ApplicationAction.map;
export type ApplicationAction = (typeof APPLICATION_ACTIONS)[number];

const _ExportScope = defineEnum([
  'brand_campaign',
  'brand_applicants',
  'admin_creators',
  'admin_campaigns',
  'admin_payouts',
] as const);
export const EXPORT_SCOPES = _ExportScope.values;
export const ExportScope = _ExportScope.map;
export type ExportScope = (typeof EXPORT_SCOPES)[number];

const _DsrType = defineEnum(['access', 'correction', 'erasure', 'grievance'] as const);
export const DSR_TYPES = _DsrType.values;
export const DsrType = _DsrType.map;
export type DsrType = (typeof DSR_TYPES)[number];

const _DsrStatus = defineEnum(['open', 'in_progress', 'completed', 'rejected'] as const);
export const DSR_STATUSES = _DsrStatus.values;
export const DsrStatus = _DsrStatus.map;
export type DsrStatus = (typeof DSR_STATUSES)[number];

const _ModerationAction = defineEnum(['allow', 'mask', 'strike'] as const);
export const MODERATION_ACTIONS = _ModerationAction.values;
export const ModerationAction = _ModerationAction.map;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

const _ModerationStatus = defineEnum(['pending', 'allowed', 'masked', 'struck'] as const);
export const MODERATION_STATUSES = _ModerationStatus.values;
export const ModerationStatus = _ModerationStatus.map;
export type ModerationStatus = (typeof MODERATION_STATUSES)[number];

const _CampaignRequestStatus = defineEnum(['new', 'in_progress', 'converted', 'rejected'] as const);
export const CAMPAIGN_REQUEST_STATUSES = _CampaignRequestStatus.values;
export const CampaignRequestStatus = _CampaignRequestStatus.map;
export type CampaignRequestStatus = (typeof CAMPAIGN_REQUEST_STATUSES)[number];

const _ReportRange = defineEnum(['7d', '30d', '90d', 'all'] as const);
export const REPORT_RANGES = _ReportRange.values;
export const ReportRange = _ReportRange.map;
export type ReportRange = (typeof REPORT_RANGES)[number];

const _FeeRuleScope = defineEnum(['creator_payout', 'brand_agency', 'gst', 'tds'] as const);
export const FEE_RULE_SCOPES = _FeeRuleScope.values;
export const FeeRuleScope = _FeeRuleScope.map;
export type FeeRuleScope = (typeof FEE_RULE_SCOPES)[number];

export const UPLOAD_RULES: Record<UploadPurpose, { maxBytes: number; mimeTypes: readonly string[]; private: boolean }> = {
  avatar: { maxBytes: 5 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'], private: false },
  brand_logo: { maxBytes: 5 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], private: false },
  campaign_cover: { maxBytes: 10 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], private: false },
  portfolio_cover: { maxBytes: 10 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'], private: false },
  kyc_document: { maxBytes: 5 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'application/pdf'], private: true },
  content_proof: {
    maxBytes: 500 * 1024 * 1024,
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'],
    private: true,
  },
  post_media: { maxBytes: 100 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime'], private: false },
  story: { maxBytes: 50 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'], private: false },
  message_attachment: { maxBytes: 50 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4'], private: true },
  brand_document: { maxBytes: 15 * 1024 * 1024, mimeTypes: ['image/jpeg', 'image/png', 'application/pdf'], private: true },
};

export const APPLICATION_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  applied: ['under_review', 'shortlisted', 'rejected', 'withdrawn'],
  under_review: ['shortlisted', 'rejected', 'withdrawn'],
  shortlisted: ['content_submitted', 'rejected', 'withdrawn'],
  content_submitted: ['live', 'shortlisted', 'rejected'],
  live: ['completed'],
  completed: [],
  rejected: [],
  withdrawn: [],
};

export function canTransitionApplication(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return APPLICATION_TRANSITIONS[from].includes(to);
}

export const CAMPAIGN_TRANSITIONS: Record<CampaignStatus, readonly CampaignStatus[]> = {
  draft: ['pending_review', 'live', 'cancelled'],
  pending_review: ['live', 'draft', 'cancelled'],
  live: ['paused', 'completed', 'cancelled'],
  paused: ['live', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransitionCampaign(from: CampaignStatus, to: CampaignStatus): boolean {
  return CAMPAIGN_TRANSITIONS[from].includes(to);
}

export function trustBandFor(score: number | null | undefined): TrustBand {
  if (score === null || score === undefined) return 'unverified';
  if (score >= 85) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 50) return 'review';
  return 'high_risk';
}

export const TIER_RANGES: Record<CreatorTier, { min: number; max: number | null }> = {
  nano: { min: 1_000, max: 10_000 },
  micro: { min: 10_000, max: 100_000 },
  macro: { min: 100_000, max: 500_000 },
  mega: { min: 500_000, max: 1_000_000 },
  celebrity: { min: 1_000_000, max: null },
};

export function tierForFollowers(followers: number): CreatorTier {
  for (const t of CREATOR_TIERS) {
    const r = TIER_RANGES[t];
    if (followers >= r.min && (r.max === null || followers < r.max)) return t;
  }
  return 'nano';
}
