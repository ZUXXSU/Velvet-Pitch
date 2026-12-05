const q = (path: string, id: string) => `${path}?id=${encodeURIComponent(id)}`;

export const routes = {
  home: '/',
  login: '/login/',
  mfa: '/mfa/',
  overview: '/overview/',
  creators: '/creators/',
  creator: (id: string) => q('/creators/view/', id),
  brands: '/brands/',
  newBrand: '/brands/new/',
  brand: (id: string) => q('/brands/view/', id),
  campaigns: '/campaigns/',
  newCampaign: (brandId?: string, requestId?: string) => {
    const p = new URLSearchParams();
    if (brandId) p.set('brandId', brandId);
    if (requestId) p.set('requestId', requestId);
    const s = p.toString();
    return `/campaigns/new/${s ? `?${s}` : ''}`;
  },
  campaign: (id: string) => q('/campaigns/view/', id),
  campaignRequests: '/campaign-requests/',
  approvals: '/approvals/',
  execution: '/execution/',
  kyc: '/kyc/',
  kycView: (creatorId: string) => q('/kyc/view/', creatorId),
  payouts: '/payouts/',
  payoutBatches: '/payouts/batches/',
  discrepancies: '/payouts/discrepancies/',
  feeRules: '/fee-rules/',
  integrations: '/integrations/',
  roles: '/roles/',
  staff: '/staff/',
  moderation: '/moderation/',
  audit: '/audit/',
  auditFor: (entityType: string, entityId: string) =>
    `/audit/?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}`,
  dsr: '/privacy/dsr/',
  incidents: '/privacy/incidents/',
  reports: '/reports/',
  trustReports: '/trust/reports/',
  trustReviews: '/trust/reviews/',
  enforcement: '/trust/enforcement/',
  masterPages: '/trust/pages/',
  branchRequests: '/trust/branches/',
  verification: '/trust/verification/',
  trustAudience: '/trust/audience/',
  trustEscrow: '/trust/escrow/',
  trustVerifications: '/trust/verifications/',
  revenue: '/monetization/revenue/',
  plans: '/monetization/plans/',
  gemPacks: '/monetization/packs/',
  coupons: '/monetization/coupons/',
  boostInventory: '/monetization/boosts/',
  storeOrders: '/monetization/orders/',
  growthPush: '/growth/push/',
  growthSponsored: '/growth/sponsored/',
  growthFestive: '/growth/festive/',
  growthReferrals: '/growth/referrals/',
  settings: '/settings/',
} as const;

export const loginPathWithBase = '/admin/login/';
