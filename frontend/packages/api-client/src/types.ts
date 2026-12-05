export type UserKind = 'creator' | 'brand_member' | 'admin';
export type CreatorTier = 'nano' | 'micro' | 'macro' | 'mega' | 'celebrity';
export type CampaignType = 'paid' | 'barter';
export type ContentType = 'reel' | 'post' | 'video' | 'story' | 'mixed';
export type CampaignStatus = 'draft' | 'pending_review' | 'live' | 'paused' | 'completed' | 'cancelled';
export type ApplicationStatus =
  | 'applied'
  | 'under_review'
  | 'shortlisted'
  | 'rejected'
  | 'content_submitted'
  | 'live'
  | 'completed'
  | 'withdrawn';
export type PayoutStatus = 'queued' | 'processing' | 'paid' | 'failed' | 'reversed' | 'on_hold';
export type InvoiceStatus = 'draft' | 'pending' | 'paid' | 'void';
export type KycDocType = 'pan' | 'aadhaar' | 'bank_account' | 'cancelled_cheque' | 'gst';
export type KycStatus = 'not_started' | 'pending' | 'verified' | 'rejected' | 'skipped';
export type SocialPlatform = 'instagram' | 'youtube';
export type NotificationType =
  | 'shortlisted'
  | 'rejected'
  | 'payout'
  | 'credits'
  | 'new_campaign'
  | 'reminder'
  | 'applicant'
  | 'invoice'
  | 'report'
  | 'kyc'
  | 'system'
  | 'social';
export type BrandRole = 'owner' | 'campaign_manager' | 'analyst' | 'finance';
export type AdminRoleKey =
  | 'super_admin'
  | 'brand_onboarding'
  | 'creator_onboarding'
  | 'campaign_support'
  | 'creator_support'
  | 'creator_approval'
  | 'execution'
  | 'finance'
  | 'compliance';
export type CreditReason = 'monthly_free' | 'application_spend' | 'refund' | 'admin_adjust' | 'bonus';
export type OtpChannel = 'whatsapp' | 'sms' | 'email';
export type ExportFormat = 'xlsx' | 'csv' | 'pdf';
export type TrustBand = 'excellent' | 'good' | 'review' | 'high_risk' | 'unverified';
export type ReportRange = '7d' | '30d' | '90d' | 'all';
export type ApplicationDecision = 'approve' | 'shortlist' | 'reject';
export type PaymentProvider = 'razorpay' | 'cashfree';
export type IntegrationCapability =
  | 'brand_checkout'
  | 'payment_links'
  | 'virtual_accounts'
  | 'refunds'
  | 'payouts'
  | 'bank_verification'
  | 'kyc_pan'
  | 'kyc_gstin'
  | 'kyc_digilocker';
export type UploadPurpose = 'avatar' | 'brand_logo' | 'campaign_cover' | 'portfolio_cover' | 'kyc_document' | 'content_proof' | 'post_media' | 'story' | 'message_attachment' | 'brand_document';
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

export interface ListMeta {
  page: number;
  pageSize: number;
  total: number;
}
export interface ListResponse<T> {
  data: T[];
  meta: ListMeta;
}
export interface PageQuery {
  page?: number;
  pageSize?: number;
  sort?: string;
}
export interface JobRef {
  jobId: string;
}
export interface Job {
  id: string;
  status: JobStatus;
  resultUrl?: string;
  error?: string;
}

export interface Me {
  id: string;
  kind: UserKind;
  name: string;
  avatarUrl?: string;
  creatorId?: string;
  brandId?: string;
  brandRole?: BrandRole;
  adminRoles: string[];
  permissions: string[];
  onboardingStage?: 'signup' | 'profile' | 'complete';
}
export interface AuthTokens {
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  user: Me;
  isNewUser: boolean;
}
export interface MfaRequired {
  mfaRequired: true;
  mfaToken: string;
}
export type LoginResult = AuthTokens | MfaRequired;
export interface OtpSent {
  otpId: string;
  maskedTarget: string;
  channel: OtpChannel;
  resendAfterSec: number;
  expiresInSec: number;
}

export interface Lookups {
  categories: { key: string; label: string; emoji: string }[];
  tiers: { key: CreatorTier; label: string; minFollowers: number; maxFollowers?: number }[];
  languages: { code: string; label: string }[];
  cities: { id: string; name: string; state: string; tier: number }[];
}

export interface PresignRequest {
  purpose: UploadPurpose;
  contentType: string;
  sizeBytes: number;
  fileName?: string;
}
export interface PresignResponse {
  uploadUrl: string;
  method: 'PUT' | 'POST';
  headers: Record<string, string>;
  key: string;
  expiresAt: string;
}

export interface BrandSummary {
  id: string;
  name: string;
  logoUrl?: string;
  coverUrl?: string;
  category: string;
  city?: string;
  verified: boolean;
  rating?: number;
}
export interface CampaignCriteria {
  category?: string;
  tiers: CreatorTier[];
  languages: string[];
  locations: string[];
  minEngagement?: number;
  minFollowers?: number;
}
export interface Campaign {
  id: string;
  brand: BrandSummary;
  title: string;
  coverUrl?: string;
  type: CampaignType;
  contentType: ContentType;
  budgetPaise?: number;
  productValuePaise?: number;
  deliverables: string[];
  slots: number;
  slotsFilled: number;
  applicantsCount: number;
  deadline: string;
  guidelines: string;
  criteria: CampaignCriteria;
  status: CampaignStatus;
  creditCost: number;
  createdAt: string;
  publishedAt?: string;
  hasApplied?: boolean;
  pageId?: string | null;
  page?: PageSummary | null;
}
export type CampaignSummary = Pick<Campaign, 'id' | 'title' | 'coverUrl' | 'type' | 'brand' | 'deadline'>;

export interface CampaignInput {
  title: string;
  type: CampaignType;
  contentType: ContentType;
  coverKey?: string;
  budgetPaise?: number;
  productValuePaise?: number;
  deliverables: string[];
  slots: number;
  deadline: string;
  guidelines: string;
  criteria: CampaignCriteria;
  creditCost?: number;
  pageId?: string | null;
}

export interface PortfolioItem {
  id: string;
  brandName: string;
  title: string;
  type: ContentType;
  coverUrl?: string;
  link: string;
  views?: number;
  likes?: number;
  position: number;
}
export interface CreatorPublic {
  id: string;
  name: string;
  handle: string;
  avatarUrl?: string;
  coverUrl?: string;
  category: string;
  tier: CreatorTier;
  city?: string;
  state?: string;
  languages: string[];
  followers: number;
  engagementRate: number;
  avgViews: number;
  trustScore?: number | null;
  trustBand: TrustBand;
  premium: boolean;
  yearsExperience: number;
  portfolio?: PortfolioItem[];
}
export interface SocialAccount {
  platform: SocialPlatform;
  username: string;
  connected: boolean;
  status: 'active' | 'reauth_required' | 'disconnected';
  followers?: number;
  lastSyncedAt?: string;
}
export type CreatorProfile = CreatorPublic & {
  bio?: string;
  ratePaise?: number;
  email: string;
  whatsapp: string;
  socials: SocialAccount[];
  kycStatus: KycStatus;
};
export type CreatorAdmin = CreatorProfile & {
  contactRevealed: boolean;
  flags: string[];
  collabs: number;
  createdAt: string;
};

export interface PostMetrics {
  views: number;
  likes: number;
  comments: number;
  shares?: number;
  saves?: number;
  reach?: number;
  engagementRate: number;
  capturedAt: string;
  daily?: { date: string; views: number }[];
}
export interface ApplicationPayout {
  amountPaise: number;
  status: PayoutStatus;
  expectedAt?: string;
  paidAt?: string;
  utr?: string;
}
export interface Application {
  id: string;
  campaign: CampaignSummary;
  creator?: CreatorPublic;
  status: ApplicationStatus;
  appliedAt: string;
  note?: string;
  creditCost: number;
  reason?: string;
  liveLink?: string;
  metrics?: PostMetrics;
  timeline: { event: string; at: string; actor?: string }[];
  payout?: ApplicationPayout;
}
export type TrackedPostStatus = 'pending' | 'tracking' | 'completed' | 'failed' | 'unmatched';
export interface CampaignPost {
  id: string;
  applicationId?: string;
  creatorId: string;
  creatorName: string;
  creatorHandle: string;
  creatorAvatarUrl?: string | null;
  creatorCoverUrl?: string | null;
  creatorCategory?: string | null;
  platform: SocialPlatform;
  url: string;
  status: TrackedPostStatus;
  postedAt?: string;
  metrics?: PostMetrics;
}

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  deepLink?: string;
  read: boolean;
  at: string;
}
export interface NotificationList extends ListResponse<Notification> {
  unread: number;
}

export interface Payout {
  id: string;
  campaignId: string;
  campaignTitle: string;
  grossPaise: number;
  commissionPaise: number;
  tdsPaise: number;
  netPaise: number;
  status: PayoutStatus;
  expectedAt?: string;
  paidAt?: string;
  utr?: string;
}
export interface Invoice {
  id: string;
  number: string;
  brandName: string;
  campaignId?: string;
  issuedAt: string;
  amountPaise: number;
  gstPaise: number;
  totalPaise: number;
  status: InvoiceStatus;
  pdfUrl?: string;
  kind?: string;
  dueAt?: string;
  amountDuePaise?: number;
  cgstPaise?: number;
  sgstPaise?: number;
  igstPaise?: number;
  creditAppliedPaise?: number;
  paidAt?: string;
}
export interface BillingSummary {
  outstandingPaise: number;
  overduePaise: number;
  openInvoices: number;
  paidThisMonthPaise: number;
  paidLifetimePaise: number;
  creditBalancePaise: number;
  unallocatedPaise: number;
  lastPayment?: { amountPaise: number; paidAt: string; provider: string };
  virtualAccount?: { provider: string; accountNumber?: string; ifsc?: string; vpa?: string; beneficiaryName?: string };
}
export interface CheckoutOrder {
  provider: PaymentProvider;
  orderId: string;
  amountPaise: number;
  currency: string;
  invoiceId: string;
  invoiceNumber: string;
  mode: 'test' | 'live';
  razorpay?: {
    keyId: string;
    orderId: string;
    name: string;
    description: string;
    prefill: { name?: string; email?: string; contact?: string };
  };
  cashfree?: { paymentSessionId: string; mode: 'sandbox' | 'production' };
}
export interface PaymentVerifyInput {
  provider: PaymentProvider;
  orderId: string;
  paymentId?: string;
  signature?: string;
}
export interface PaymentVerifyResult {
  status: 'paid' | 'processing' | 'failed';
  provider: PaymentProvider;
  orderId: string;
  invoiceId?: string;
}
export interface PaymentsConfig {
  brandCheckout: {
    enabled: boolean;
    provider: PaymentProvider;
    keyId?: string;
    mode: 'test' | 'live';
    scriptUrl: string;
    cashfreeMode?: 'sandbox' | 'production';
  };
}

export type BrandStatus = 'pending' | 'active' | 'suspended' | 'deleted';
export interface BrandProfile extends BrandSummary {
  legalName?: string;
  gstin?: string;
  state?: string;
  website?: string;
  about?: string;
  handles: string[];
  status: BrandStatus;
  billingEmail?: string;
  campaignsCount: number;
  createdAt: string;
}
export interface BrandProfileUpdate {
  name?: string;
  legalName?: string | null;
  category?: string;
  city?: string | null;
  state?: string | null;
  website?: string | null;
  about?: string | null;
  handles?: string[];
  logoKey?: string | null;
  coverKey?: string | null;
  billingEmail?: string | null;
}
export interface BrandDashboard {
  kpis: {
    liveCampaigns: number;
    totalApplicants: number;
    activeCreators: number;
    totalReach: number;
    totalEngagement: number;
    spendMtdPaise: number;
  };
  weeklyReach: { day: string; value: number }[];
}
export interface CampaignReport {
  campaignId: string;
  title: string;
  reach: number;
  engagement: number;
  ctr: number;
  posts: number;
  cpePaise: number;
}
export interface TeamMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: BrandRole;
  avatarUrl?: string;
  lastActiveAt?: string;
}
export interface TeamInvite {
  id: string;
  email: string;
  role: BrandRole;
  sentAt: string;
  expiresAt: string;
}
export interface Team {
  members: TeamMember[];
  invites: TeamInvite[];
}
export interface DelegationRules {
  delegateToVelvet: boolean;
  autoApprove: boolean;
  minEngagement?: number | null;
  minFollowers?: number | null;
  minTrustScore?: number | null;
}
export interface BrandSettings {
  notifications: {
    email: boolean;
    push: boolean;
    newApplicants: boolean;
    weeklyReport: boolean;
    invoices: boolean;
  };
  defaultDelegation: {
    delegateToVelvet: boolean;
    autoApprove: boolean;
  };
  timezone: string;
  twoStepApprovals: boolean;
}
export interface BrandSettingsUpdate {
  notifications?: Partial<BrandSettings['notifications']>;
  defaultDelegation?: Partial<BrandSettings['defaultDelegation']>;
  timezone?: string;
  twoStepApprovals?: boolean;
}
export interface BlockedCreator {
  creatorId: string;
  name: string;
  handle: string;
  avatarUrl?: string;
  reason?: string;
  blockedAt: string;
}
export interface BulkDecisionResult {
  updated: string[];
  failed: { id: string; code: string; message: string }[];
}
export type BrandCampaignRequestStatus = 'new' | 'in_progress' | 'converted' | 'rejected';
export interface BrandCampaignRequest {
  id: string;
  brand: BrandSummary;
  brief: string;
  status: BrandCampaignRequestStatus;
  campaignId?: string | null;
  requestedBy?: { id: string; name: string } | null;
  handledById?: string | null;
  note?: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface InviteAcceptInput {
  token: string;
  name?: string;
  password?: string;
  phone?: string;
}
export interface InviteAcceptResult {
  brandId: string;
  brandName: string;
  role: BrandRole;
  userId: string;
  nextStep: 'sign_in' | 'set_password' | 'refresh_session';
  setPasswordToken?: string;
  setPasswordExpiresAt?: string;
}
export type ExportScope = 'brand_campaign' | 'brand_applicants' | 'admin_creators' | 'admin_campaigns' | 'admin_payouts';
export interface ExportRequest {
  scope: ExportScope;
  format: ExportFormat;
  range?: ReportRange;
  fields?: string[];
  filters?: Record<string, string | number | boolean | string[]>;
  reasonCode?: string;
}

export interface TrustBreakdown {
  score: number;
  band: TrustBand;
  confidence: number;
  components: { key: string; label: string; score: number; weight: number; peerMedian: number; value: number; reason: string }[];
  caps: string[];
  computedAt: string;
}
export interface KycOverview {
  overallStatus: KycStatus;
  docs: { type: KycDocType; status: KycStatus; last4?: string; hasFile?: boolean; rejectReason?: string; updatedAt?: string }[];
  payoutAccount?: { holderName: string; accountLast4: string; ifsc: string; verified: boolean };
}

export interface AdminOverview {
  counts: Record<string, number>;
  kpis: Record<string, number>;
  queues: { key: string; label: string; count: number }[];
  series: { date: string; value: number }[];
  payoutsDuePaise: number;
  generatedAt: string;
}
export interface AdminReportsOverview {
  creators: { total: number; kycVerified: number; premium: number; newLast30d: number };
  brands: { total: number; verified: number; newLast30d: number };
  campaigns: { live: number; pendingReview: number; completedLast30d: number };
  applications: { last30d: number; live: number; awaitingDecision: number };
  socials: { instagramConnected: number; youtubeConnected: number; reauthRequired: number };
  content: { trackedPosts: number; totalViews: number; totalReach: number; totalEngagement: number };
  money: { collectedMtdPaise: number; payoutsPaidMtdPaise: number; payoutsPendingPaise: number };
  trust: { average: number | null; bands: Record<string, number> };
  generatedAt: string;
}
export interface AdminBrand extends BrandProfile {
  createdAt: string;
  members: number;
  liveCampaigns: number;
}
export interface CampaignRequest {
  id: string;
  brand: BrandSummary;
  brief: string;
  status: BrandCampaignRequestStatus;
  campaignId?: string | null;
  note?: string | null;
  createdAt: string;
}
export interface AdminPermission {
  key: string;
  label?: string;
  group?: string;
}
export interface AdminRole {
  id: string;
  key: string;
  name: string;
  description?: string;
  permissions: string[];
  system?: boolean;
  staffCount?: number;
}
export interface AdminStaff {
  id: string;
  userId: string;
  name: string;
  email: string;
  roleIds: string[];
  roles?: { id: string; name: string }[];
  mfaEnabled?: boolean;
  lastActiveAt?: string;
}
export interface AuditEntry {
  id: string;
  actorId: string;
  actorName?: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  ip?: string;
  at: string;
}
export interface ModerationItem {
  id: string;
  source: string;
  entityType: string;
  entityId: string;
  excerpt: string;
  matches: string[];
  status: 'open' | 'resolved';
  createdAt: string;
}
export interface DsrRequest {
  id: string;
  userId: string;
  type: 'access' | 'correction' | 'erasure' | 'grievance';
  details: string;
  status: 'open' | 'in_progress' | 'completed' | 'rejected';
  createdAt: string;
  dueAt?: string;
}
export interface PayoutBatch {
  id: string;
  status: string;
  count: number;
  totalPaise: number;
  createdAt: string;
  releasedAt?: string;
  provider?: PaymentProvider;
}
export interface Discrepancy {
  id: string;
  applicationId: string;
  creatorRatePaise?: number;
  declaredRatePaise?: number;
  status: string;
  createdAt: string;
}
export interface FeeRuleLimits {
  minPaise: number | null;
  maxPaise: number | null;
  active: boolean;
}
export interface FeeRuleVersion {
  version: number;
  effectiveFrom?: string;
}
export interface FeeRulesView {
  agencyPaid: { percentBps: number } & FeeRuleVersion & FeeRuleLimits;
  agencyBarter: {
    mode: 'percent' | 'flat';
    percentBps: number;
    flatPaise: number;
    minProductValuePaise: number;
  } & FeeRuleVersion &
    FeeRuleLimits;
  creatorPayout: { percentBps: number } & FeeRuleVersion & FeeRuleLimits;
  gst: { percentBps: number; sac: string } & FeeRuleVersion;
  tds: { section: string; percentBps: number; inoperativeRateBps: number; thresholdPaise: number } & FeeRuleVersion;
  brandId?: string;
}
type FeeRuleLimitsInput = { minPaise?: number | null; maxPaise?: number | null; active?: boolean };
export interface FeeRulesUpdate {
  agencyPaid?: { percentBps: number } & FeeRuleLimitsInput;
  agencyBarter?: { mode: 'percent' | 'flat'; percentBps?: number; flatPaise?: number; minProductValuePaise?: number } & FeeRuleLimitsInput;
  creatorPayout?: { percentBps: number } & FeeRuleLimitsInput;
  gst?: { percentBps: number; sac?: string };
  tds?: { section: string; percentBps: number; inoperativeRateBps: number; thresholdPaise: number };
  brandId?: string;
}
export interface KycQueueItem {
  creatorId: string;
  creatorName: string;
  overallStatus: KycStatus;
  submittedAt?: string;
}
export interface IntegrationSetting {
  capability: IntegrationCapability;
  enabled: boolean;
  primaryProvider: PaymentProvider;
  fallbackProvider?: PaymentProvider | null;
  mode: 'test' | 'live';
  providers: { key: PaymentProvider; configured: boolean; healthy: boolean; lastCheckedAt?: string }[];
}
export interface IntegrationUpdate {
  enabled: boolean;
  primaryProvider: PaymentProvider;
  fallbackProvider?: PaymentProvider | null;
  mode: 'test' | 'live';
}
export interface IntegrationTestResult {
  provider: PaymentProvider;
  healthy: boolean;
  latencyMs?: number;
  message?: string;
  checkedAt: string;
}

export type ConsentLegalBasis = 'consent' | 'contract' | 'legal_obligation' | 'legitimate_use';
export interface PrivacyNotice {
  id: string;
  version: string;
  locale: string;
  title?: string;
  bodyMd: string;
  publishedAt?: string;
  availableLocales: string[];
  purposes: { key: string; label: string; description: string; legalBasis: ConsentLegalBasis; required: boolean }[];
  noticeUrl: string;
  grievanceOfficer: { name: string; email: string; address?: string | null };
}
export interface ConsentState {
  purposeKey: string;
  label: string;
  description: string;
  legalBasis: ConsentLegalBasis;
  required: boolean;
  granted: boolean;
  grantedAt?: string;
  withdrawnAt?: string;
}
export type DsrType = 'access' | 'correction' | 'erasure' | 'grievance';
export type DsrStatus = 'open' | 'in_progress' | 'completed' | 'rejected';
export interface PrivacyRequest {
  id: string;
  type: DsrType;
  status: DsrStatus;
  details: string;
  dueAt: string;
  slaDueAt?: string;
  overdue: boolean;
  slaBreached: boolean;
  acknowledgedAt?: string;
  exportJobId?: string;
  legalHold?: boolean;
  resolution?: string;
  handledById?: string;
  createdAt: string;
  completedAt?: string;
  jobId?: string;
}

export interface PageSocials {
  instagram?: string;
  youtube?: string;
  x?: string;
  linkedin?: string;
  facebook?: string;
}
export type PageKind = 'master' | 'branch' | 'independent';
export type PageStatus = 'active' | 'suspended' | 'terminated';
export type BrandTier = 'verified' | 'trusted' | 'top_brand';
export type CreatorBadgeTier = 'rising' | 'pro';
export interface RatingSummary {
  average: number | null;
  count: number;
}
export interface PageSummary {
  id: string;
  slug: string;
  name: string;
  logoUrl?: string;
  categoryKey: string;
  verified: boolean;
  followersCount: number;
  kind?: PageKind;
  parentPageId?: string | null;
  tier?: BrandTier | null;
  rating?: RatingSummary;
  avatarFallback?: { initials: string; seed?: number; hue?: number };
}
export interface BrandPage extends PageSummary {
  coverUrl?: string;
  bio?: string;
  website?: string;
  socials: PageSocials;
  campaignsCount: number;
  following: boolean;
  brands: { id: string; name: string; logoUrl?: string; verified: boolean }[];
  createdAt: string;
  parent?: PageSummary;
  branchesCount?: number;
  status?: PageStatus;
}
export type PageRole = 'owner' | 'editor' | 'analyst';
export interface BrandPageAccount {
  brandId: string;
  name: string;
  logoUrl?: string;
  role: PageRole;
  addedAt: string;
}
export interface BrandPageManaged extends BrandPage {
  myRole: PageRole;
  accounts: BrandPageAccount[];
}
export interface BrandPageInput {
  name: string;
  slug?: string;
  categoryKey: string;
  bio?: string;
  website?: string;
  socials?: PageSocials;
  logoKey?: string | null;
  coverKey?: string | null;
}
export interface FeedItem {
  id: string;
  title: string;
  coverUrl?: string;
  type: CampaignType;
  contentType: ContentType;
  budgetPaise?: number;
  productValuePaise?: number;
  deliverables: string[];
  slots: number;
  slotsFilled: number;
  applicantsCount: number;
  deadline: string;
  categoryKey?: string;
  publishedAt: string;
  creditCost: number;
  page: PageSummary | null;
  brand: { id: string; name: string; logoUrl?: string; verified: boolean };
  saved: boolean;
  hasApplied: boolean;
  sponsored?: boolean;
  boostId?: string;
  label?: string;
  urgent?: boolean;
  featured?: boolean;
}
export interface CursorList<T> {
  data: T[];
  meta: { nextCursor: string | null; limit: number };
}
export interface FeedQuery {
  limit?: number;
  q?: string;
  category?: string;
  type?: CampaignType;
}
export type SearchType = 'pages' | 'campaigns' | 'all' | 'creators';
export interface SearchResults {
  pages: PageSummary[];
  campaigns: FeedItem[];
  creators?: CreatorSearchHit[];
}
export interface SessionPageRef {
  id: string;
  slug: string;
  name: string;
  logoUrl?: string;
  verified: boolean;
  role: PageRole;
}
export interface SessionBrandMembership {
  brandId: string;
  name: string;
  logoUrl?: string;
  role: BrandRole;
  status: string;
  active: boolean;
  pages: SessionPageRef[];
}
export interface Session {
  user: { id: string; kind: string; name: string; avatarUrl?: string; email?: string; phone?: string };
  roles: ('creator' | 'brand' | 'admin')[];
  primaryRole: 'creator' | 'brand' | 'admin';
  creator?: { id: string; name: string; handle?: string; avatarUrl?: string; onboardingStage: string; tier?: CreatorTier };
  brandMemberships: SessionBrandMembership[];
  onboardingStage?: string;
  permissions: string[];
}

export interface CreatorDashboard {
  lifetimeCampaigns: number;
  totalRevenuePaise: number;
  timeSavedHours: number;
  trustScore: number;
  monthlyEarnings: { month: string; valuePaise: number }[];
  activity: { text: string; at: string }[];
}
export interface CreatorPayouts {
  summary: { lifetimeEarningsPaise: number; pendingPaise: number; thisMonthPaise: number; avgCycleDays: number };
  upcoming: Payout[];
  history: Payout[];
}
export interface CreatorCredits {
  balance: number;
  monthlyFree: number;
  usedThisMonth: number;
  resetsOn: string;
  history: { id: string; delta: number; reason: string; label: string; at: string }[];
}
export interface CreatorHashtags {
  yourTop: { tag: string; posts: number; avgViews: number; lift: number; lowEvidence: boolean }[];
  competitors: { tag: string; creators: number; avgViews: number; lift: number }[];
  trending: { tag: string; growth: number; region: string }[];
}
export interface CreatorSettings {
  notifications: {
    push: boolean;
    email: boolean;
    whatsapp: boolean;
    newCampaigns: boolean;
    applicationUpdates: boolean;
    payouts: boolean;
    reminders: boolean;
  };
  language: 'en' | 'hi';
}
export type CreatorSettingsUpdate = Partial<Omit<CreatorSettings, 'notifications'>> & { notifications?: Partial<CreatorSettings['notifications']> };
export interface CreatorProfileUpdate {
  name?: string;
  bio?: string | null;
  category?: string;
  city?: string;
  state?: string;
  languages?: string[];
  ratePaise?: number | null;
  yearsExperience?: number;
  avatarKey?: string;
}
export interface CreatorCampaignQuery extends PageQuery {
  q?: string;
  type?: CampaignType;
  category?: string;
}
export interface ApplyResult {
  application: Application;
  creditsCharged: number;
  balanceAfter: number;
}
export interface PortfolioItemInput {
  brandName: string;
  title: string;
  type: ContentType;
  link: string;
  coverKey?: string;
  views?: number;
  likes?: number;
}
export interface RateCardInput {
  brandName: string;
  deliverables: { label: string; ratePaise?: number }[];
  ratePaise: number;
  validDays?: number;
  notes?: string;
}

export type BranchRequestStatus = 'pending' | 'approved' | 'rejected';
export interface BranchRequest {
  id: string;
  page: PageSummary;
  master: PageSummary;
  requestedByBrand: { id: string; name: string };
  message?: string;
  status: BranchRequestStatus;
  decidedBy?: { kind: 'admin' | 'master_owner'; id: string };
  reason?: string;
  createdAt: string;
  decidedAt?: string;
}
export interface BrandPageAdmin extends BrandPage {
  status: PageStatus;
  accounts: { brandId: string; name: string; role: PageRole }[];
  reportsOpen: number;
}
export type EnforcementTarget = 'page' | 'brand' | 'creator' | 'user';
export type EnforcementActionKind = 'suspend' | 'terminate' | 'reinstate';
export type EnforcementStatus = 'pending_approval' | 'applied' | 'cancelled' | 'overturned';
export interface EnforcementAction {
  id: string;
  targetType: EnforcementTarget;
  targetId: string;
  targetName: string;
  action: EnforcementActionKind;
  reason: string;
  status: EnforcementStatus;
  requiresSecondApproval: boolean;
  createdBy: { id: string; name: string };
  approvedBy?: { id: string; name: string };
  appealable: boolean;
  appeal?: { text: string; status: 'open' | 'upheld' | 'overturned'; decidedReason?: string; createdAt: string; decidedAt?: string };
  cascade?: { campaignsPaused: number; applicationsNotified: number; creditsRefunded: number };
  createdAt: string;
  appliedAt?: string;
}
export type ReportTarget = 'page' | 'campaign' | 'creator' | 'brand' | 'review' | 'content' | 'post' | 'comment';
export type ReportReason = 'fraud' | 'non_payment' | 'fake_followers' | 'harassment' | 'ip' | 'spam' | 'impersonation' | 'contact_leak' | 'other';
export interface ReportInput {
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  details?: string;
  evidenceUrls?: string[];
}
export interface MyReport {
  id: string;
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  status: 'open' | 'resolved';
  outcome?: string;
  createdAt: string;
  resolvedAt?: string;
}
export type ReportResolution = 'dismiss' | 'warn' | 'suspend' | 'terminate';
export interface ReportAdmin {
  id: string;
  targetType: ReportTarget;
  targetId: string;
  targetName: string;
  reason: ReportReason;
  details?: string;
  evidenceUrls: string[];
  reporter: { id: string; name: string; credibility: number };
  credible: boolean;
  priority: 'normal' | 'high';
  status: 'open' | 'resolved';
  outcome?: string;
  assignee?: { id: string; name: string };
  dueAt: string;
  overdue: boolean;
  sameTargetOpen: number;
  createdAt: string;
  resolvedAt?: string;
}
export type ReviewDirection = 'creator_to_brand' | 'brand_to_creator';
export interface Review {
  id: string;
  direction: ReviewDirection;
  applicationId: string;
  campaign: { id: string; title: string };
  scores: Record<string, number>;
  overall: number;
  text?: string;
  reply?: { text: string; at: string };
  revealed: boolean;
  revealedAt?: string;
  flagged?: 'reciprocal';
  reviewer: { name: string; avatarUrl?: string };
  createdAt: string;
}
export interface ReviewState {
  eligible: boolean;
  mine?: Review;
  theirs?: Review | { submitted: true };
}
export interface CreatorReviewInput {
  paymentTimeliness: number;
  communication: number;
  briefClarity: number;
  text?: string;
}
export interface BrandReviewInput {
  quality: number;
  timeliness: number;
  professionalism: number;
  text?: string;
}
export interface VerificationCriterion {
  key: string;
  label: string;
  required: number | boolean;
  actual: number | boolean | null;
  met: boolean;
}
export interface VerificationTierProgress {
  tier: string;
  eligible: boolean;
  criteria: VerificationCriterion[];
}
export interface VerificationProgress {
  subjectType: 'brand' | 'creator';
  subjectId: string;
  currentTier: string | null;
  nextTier: string | null;
  pendingCandidate?: { id: string; tier: string; createdAt: string };
  tiers: VerificationTierProgress[];
}
export interface VerificationCandidate {
  id: string;
  subjectType: 'brand' | 'creator';
  subjectId: string;
  subjectName: string;
  tier: string;
  status: 'pending' | 'approved' | 'rejected';
  snapshot: VerificationTierProgress;
  decidedBy?: unknown;
  reason?: string;
  createdAt: string;
  decidedAt?: string;
}

export type BillingPeriod = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';
export type PlanAudience = 'creator' | 'brand' | 'all';
export interface GemPack {
  id: string;
  key: string;
  name: string;
  gems: number;
  bonusPct: number;
  bonusGems: number;
  pricePaise: number;
  listPricePaise: number;
  sale?: { label: string; endsAt: string } | null;
  audience: PlanAudience;
  extras?: { boosts?: { kind: BoostKind; days: number }[] } | null;
}
export type Entitlements = Record<string, number | boolean>;
export interface PlanPrice {
  id: string;
  period: BillingPeriod;
  pricePaise: number;
  listPricePaise: number;
  discountPct: number;
}
export interface Plan {
  id: string;
  key: string;
  audience: PlanAudience;
  name: string;
  rank: number;
  trialDays: number;
  entitlements: Entitlements;
  prices: PlanPrice[];
}
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'grace' | 'paused' | 'canceled' | 'expired';
export interface Subscription {
  id: string;
  plan: { key: string; name: string };
  period: BillingPeriod;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialEndsAt?: string;
  cancelAtPeriodEnd: boolean;
  pausedUntil?: string;
  graceEndsAt?: string;
  channel: string;
  renewsAt?: string;
  pendingChange?: { planKey: string; period: BillingPeriod; at?: string } | null;
}
export type BoostKind = 'campaign_boost' | 'page_boost' | 'creator_spotlight' | 'featured_badge' | 'urgent_tag' | 'push_blast' | 'carousel_slot';
export interface BoostProduct {
  kind: BoostKind;
  name: string;
  durations: number[];
  pricing: 'fixed' | 'auction';
  gemsPerDay: number;
  minBidGemsPerDay?: number;
  slotsPerSegment: number;
  active: boolean;
}
export interface Offer {
  id: string;
  key: string;
  kind: 'limited_time' | 'win_back' | 'abandoned_checkout' | 'first_purchase';
  title: string;
  body: string;
  couponCode?: string;
  packId?: string;
  planKey?: string;
  endsAt: string;
}
export interface StoreCatalog {
  channel: string;
  packs: GemPack[];
  plans: Plan[];
  boosts: BoostProduct[];
  offers: Offer[];
  creditPacks?: CreditPack[];
}
export interface Wallet {
  subjectType: 'user' | 'brand';
  subjectId: string;
  gems: { paid: number; promo: number; total: number };
  expiring: { amount: number; expiresAt: string }[];
  credits?: CreatorCredits | CreditBalance;
}
export interface LedgerRow {
  id: string;
  kind: string;
  delta: number;
  bucket: 'paid' | 'promo';
  balanceAfter: number;
  label: string;
  reference?: string;
  createdAt: string;
}
export type StoreItemType = 'gem_pack' | 'subscription' | 'bundle' | 'credit_pack';
export interface CreditPack {
  id: string;
  key: string;
  name: string;
  credits: number;
  gemsPrice: number;
  pricePaise: number;
  appleProductId?: string;
  googleProductId?: string;
  active: boolean;
  sort: number;
}
export interface CreditBalance {
  free: number;
  bought: number;
  total: number;
  monthlyFree: number;
  usedThisMonth: number;
  resetsOn: string;
}
export interface CreditTopup {
  pack: CreditPack;
  gemsSpent: number;
  creditsAdded: number;
  credits: CreditBalance;
  gems: { paid: number; promo: number; total: number };
}
export interface StoreCheckout {
  orderId: string;
  provider: 'razorpay' | 'cashfree';
  providerOrderId: string;
  amountPaise: number;
  currency: 'INR';
  breakdown: { listPaise: number; discountPaise: number; couponPaise: number; gstPaise: number; totalPaise: number };
  razorpay?: { keyId: string; orderId: string; name?: string; description?: string; prefill?: Record<string, string> };
  cashfree?: { paymentSessionId: string; mode: 'sandbox' | 'production' };
}
export interface StoreOrder {
  id: string;
  itemType: string;
  itemId: string;
  itemName: string;
  channel: string;
  provider: string;
  status: 'created' | 'paid' | 'failed' | 'refunded' | 'abandoned';
  amountPaise: number;
  discountPaise: number;
  gstPaise: number;
  totalPaise: number;
  couponCode?: string;
  invoiceId?: string;
  createdAt: string;
  paidAt?: string;
}
export interface EntitlementsView {
  subjectType: 'user' | 'brand';
  subjectId: string;
  plan: { key: string; name: string; rank: number };
  subscription?: Subscription | null;
  entitlements: Entitlements;
  usage: { pageCount: number; teamSeats: number; boostsUsedThisMonth: number; pushBlastsUsedThisMonth: number; savedSearches: number };
}
export interface Paywall {
  feature: string;
  label: string;
  locked: true;
  currentPlan: string;
  requiredPlan: { key: string; name: string; cheapestPricePaise: number; period: BillingPeriod };
  plans: { key: string; name: string; value: number | boolean }[];
  cta: 'upgrade' | 'contact_sales';
}
export type BoostStatus = 'queued' | 'scheduled' | 'active' | 'ended' | 'canceled';
export interface Boost {
  id: string;
  kind: BoostKind;
  target: { type: 'campaign' | 'page' | 'creator'; id: string; name: string };
  status: BoostStatus;
  segment: { category?: string; city?: string };
  pricing: 'fixed' | 'auction';
  bidGemsPerDay?: number;
  gemsPaid: number;
  gemsRefunded: number;
  source: 'gems' | 'plan';
  startsAt: string;
  endsAt: string;
  impressions: number;
  clicks: number;
  conversions: number;
}
export interface BoostInput {
  kind: BoostKind;
  targetId: string;
  days?: number;
  category?: string;
  city?: string;
  pricing?: 'fixed' | 'auction';
  bidGemsPerDay?: number;
  source: 'gems' | 'plan';
  startsAt?: string;
}
export interface BoostAnalytics {
  boost: Boost;
  totals: { impressions: number; clicks: number; conversions: number; ctr: number; cvr: number; gemsSpent: number; costPerClickGems: number };
  daily: { date: string; impressions: number; clicks: number; conversions: number }[];
}
export interface ReferralInfo {
  code: string;
  link: string;
  invited: number;
  rewarded: number;
  pendingRewards: number;
}
export interface StreakState {
  current: number;
  longest: number;
  todayReward: number;
  nextMilestone: { days: number; gems: number } | number | null;
}
export interface Achievement {
  key: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardGems: number;
  completedAt?: string;
  claimedAt?: string;
}
export interface LeaderboardRow {
  rank: number;
  creator: { id: string; name: string; handle: string; avatarUrl?: string; tier: CreatorTier; badgeTier?: string | null };
  score: number;
  completed: number;
  avgRating: number | null;
}
export interface Coupon {
  id?: string;
  code: string;
  kind: 'percent' | 'flat';
  value: number;
  appliesTo: ('gem_pack' | 'subscription' | 'bundle' | 'boost')[];
  planKeys?: string[];
  firstPurchaseOnly: boolean;
  maxUses?: number;
  perUserLimit: number;
  startsAt?: string;
  endsAt?: string;
  active: boolean;
}
export interface RevenueReport {
  mrrPaise: number;
  arrPaise: number;
  activeSubscriptions: number;
  trialing: number;
  churnRatePct: number;
  arpuPaise: number;
  ltvPaise: number;
  revenue: { totalPaise: number; subscriptionsPaise: number; gemsPaise: number; refundsPaise: number };
  gemLiability: { paidOutstanding: number; promoOutstanding: number; valuePaise: number };
  byPlan: { planKey: string; active: number; mrrPaise: number }[];
  daily: { date: string; revenuePaise: number; newSubs: number; churned: number }[];
}
export interface PublicCreatorProfile {
  id: string;
  handle: string;
  name: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  bio?: string | null;
  category: string;
  city?: string | null;
  tier: CreatorTier;
  verified: boolean;
  badges: string[];
  stats: { followers: number; engagementRate: number; avgViews: number };
  socials: { platform: SocialPlatform; handle: string; url?: string | null; followers?: number | null }[];
  rating: { avg: number | null; count: number };
  portfolio: PortfolioItem[];
  recentCollabs: { campaignTitle: string; brandName: string; brandPageSlug: string | null; completedAt: string }[];
  viewer?: { isSelf: boolean };
}
export interface ShareLink {
  url: string;
  title: string;
  image: string | null;
}
export interface CreatorSearchHit {
  id: string;
  handle: string;
  name: string;
  avatarUrl?: string | null;
  category?: string;
  tier?: CreatorTier;
  city?: string | null;
  verified?: boolean;
  followers?: number;
}
export type AnalyticsRange = '7d' | '30d' | '90d' | 'all';
export interface PageAnalytics {
  range: AnalyticsRange;
  followers: { total: number; series: { date: string; followers: number; gained: number }[] };
  views: { total: number; series: { date: string; views: number }[] };
  campaigns: {
    id: string;
    title: string;
    status: CampaignStatus;
    brandId: string;
    publishedAt?: string | null;
    applicantsCount: number;
    slots: number;
    slotsFilled: number;
    posts: number;
    views: number;
    reach: number;
    engagement: number;
    engagementRate: number;
  }[];
}
export interface CreatorInvoiceDraft {
  brandName: string;
  campaignId?: string;
  items: { description: string; amountPaise: number }[];
  applyGst: boolean;
}

export interface NetworkActor {
  kind: 'creator' | 'page';
  id: string;
  handle?: string;
  slug?: string;
  name: string;
  avatarUrl: string | null;
  verified: boolean;
  category?: string;
  city?: string | null;
}

export interface CreatorNetwork {
  followersCount: number;
  followingCount: number;
  following: boolean;
  isSelf: boolean;
  canFollow: boolean;
}

export type StoryAuthorKind = 'creator' | 'page';

export interface StoryLink {
  type: 'campaign' | 'page';
  id: string;
  label: string;
  slug?: string;
}

export interface Story {
  id: string;
  author: NetworkActor;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  durationMs: number;
  caption: string | null;
  link: StoryLink | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
  seen: boolean;
  viewsCount?: number;
}

export interface StoryRing {
  author: NetworkActor;
  stories: Story[];
  hasUnseen: boolean;
  latestAt: string;
}

export interface Highlight {
  id: string;
  title: string;
  coverUrl: string | null;
  stories: Story[];
}

export interface StoryInput {
  mediaKey: string;
  mediaType: 'image' | 'video';
  durationMs?: number;
  caption?: string;
  link?: { type: 'campaign' | 'page'; id: string };
  pageId?: string;
}

export type TrendingKind = 'all' | 'creators' | 'brands' | 'hashtags';
export type TrendingCreator = NetworkActor & { rank: number; score: number; followers: number; newFollowers: number };
export type TrendingBrand = NetworkActor & { rank: number; score: number; followersCount: number; newFollowers: number };
export interface TrendingHashtag {
  tag: string;
  rank: number;
  posts: number;
}
export interface TrendingResult {
  weekStart: string;
  creators: TrendingCreator[];
  brands: TrendingBrand[];
  hashtags: TrendingHashtag[];
}
export interface CityLeaderboard {
  city: string;
  data: TrendingCreator[];
}
export interface NetworkSuggestions {
  creators: NetworkActor[];
  pages: NetworkActor[];
}
