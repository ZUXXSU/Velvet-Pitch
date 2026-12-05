export const PERIODS = ['monthly', 'quarterly', 'half_yearly', 'yearly'] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_MONTHS: Record<Period, number> = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 };
export const PERIOD_DISCOUNT_PCT: Record<Period, number> = { monthly: 0, quarterly: 5, half_yearly: 10, yearly: 20 };

export const CHANNELS = ['web', 'ios_iap', 'android_play'] as const;
export type Channel = (typeof CHANNELS)[number];

export const ENTITLEMENT_KEYS = [
  'monthlyCredits',
  'boostsIncludedPerMonth',
  'analyticsDepthDays',
  'savedSearches',
  'prioritySupport',
  'verifiedFastTrack',
  'teamSeats',
  'pageCount',
  'branchPages',
  'aiBriefWriter',
  'exportCsv',
  'exportPdf',
  'competitorInsights',
  'profileThemes',
  'adFree',
  'pushBlastsPerMonth',
  'carouselSlotsPerMonth',
] as const;
export type EntitlementKey = (typeof ENTITLEMENT_KEYS)[number];
export type Entitlements = Record<EntitlementKey, number | boolean>;

export const ENTITLEMENT_LABELS: Record<EntitlementKey, string> = {
  monthlyCredits: 'Monthly application credits',
  boostsIncludedPerMonth: 'Boosts included every month',
  analyticsDepthDays: 'Analytics history',
  savedSearches: 'Saved searches',
  prioritySupport: 'Priority support',
  verifiedFastTrack: 'Verified fast-track',
  teamSeats: 'Team seats',
  pageCount: 'Brand pages',
  branchPages: 'Branch pages',
  aiBriefWriter: 'AI brief writer',
  exportCsv: 'CSV export',
  exportPdf: 'PDF export',
  competitorInsights: 'Competitor insights',
  profileThemes: 'Profile themes',
  adFree: 'Ad-free',
  pushBlastsPerMonth: 'Push blasts every month',
  carouselSlotsPerMonth: 'Homepage carousel slots every month',
};

const base: Entitlements = {
  monthlyCredits: 100,
  boostsIncludedPerMonth: 0,
  analyticsDepthDays: 30,
  savedSearches: 1,
  prioritySupport: false,
  verifiedFastTrack: false,
  teamSeats: 1,
  pageCount: 1,
  branchPages: false,
  aiBriefWriter: false,
  exportCsv: false,
  exportPdf: false,
  competitorInsights: false,
  profileThemes: false,
  adFree: false,
  pushBlastsPerMonth: 0,
  carouselSlotsPerMonth: 0,
};

export interface DefaultPlan {
  key: string;
  audience: 'creator' | 'brand';
  name: string;
  rank: number;
  trialDays: number;
  monthlyPaise: number;
  contactSales?: boolean;
  entitlements: Entitlements;
}

export const DEFAULT_PLANS: DefaultPlan[] = [
  { key: 'creator_free', audience: 'creator', name: 'Free', rank: 0, trialDays: 0, monthlyPaise: 0, entitlements: { ...base } },
  {
    key: 'creator_plus',
    audience: 'creator',
    name: 'Plus',
    rank: 1,
    trialDays: 7,
    monthlyPaise: 19900,
    entitlements: { ...base, monthlyCredits: 250, boostsIncludedPerMonth: 1, analyticsDepthDays: 90, savedSearches: 5, exportPdf: true, profileThemes: true, adFree: true },
  },
  {
    key: 'creator_pro',
    audience: 'creator',
    name: 'Pro',
    rank: 2,
    trialDays: 14,
    monthlyPaise: 49900,
    entitlements: { ...base, monthlyCredits: 600, boostsIncludedPerMonth: 3, analyticsDepthDays: 365, savedSearches: 20, prioritySupport: true, verifiedFastTrack: true, aiBriefWriter: true, exportCsv: true, exportPdf: true, competitorInsights: true, profileThemes: true, adFree: true },
  },
  { key: 'brand_starter', audience: 'brand', name: 'Starter', rank: 0, trialDays: 0, monthlyPaise: 0, entitlements: { ...base, monthlyCredits: 0, teamSeats: 2, pageCount: 3, savedSearches: 2 } },
  {
    key: 'brand_growth',
    audience: 'brand',
    name: 'Growth',
    rank: 1,
    trialDays: 7,
    monthlyPaise: 299900,
    entitlements: { ...base, monthlyCredits: 0, boostsIncludedPerMonth: 2, analyticsDepthDays: 90, savedSearches: 10, teamSeats: 5, pageCount: 5, branchPages: true, aiBriefWriter: true, exportCsv: true, exportPdf: true, adFree: true, pushBlastsPerMonth: 1 },
  },
  {
    key: 'brand_scale',
    audience: 'brand',
    name: 'Scale',
    rank: 2,
    trialDays: 14,
    monthlyPaise: 899900,
    entitlements: { ...base, monthlyCredits: 0, boostsIncludedPerMonth: 6, analyticsDepthDays: 365, savedSearches: 50, prioritySupport: true, verifiedFastTrack: true, teamSeats: 15, pageCount: 20, branchPages: true, aiBriefWriter: true, exportCsv: true, exportPdf: true, competitorInsights: true, adFree: true, pushBlastsPerMonth: 4, carouselSlotsPerMonth: 1 },
  },
  {
    key: 'brand_enterprise',
    audience: 'brand',
    name: 'Enterprise',
    rank: 3,
    trialDays: 0,
    monthlyPaise: 2499900,
    contactSales: true,
    entitlements: { ...base, monthlyCredits: 0, boostsIncludedPerMonth: 20, analyticsDepthDays: -1, savedSearches: -1, prioritySupport: true, verifiedFastTrack: true, teamSeats: -1, pageCount: -1, branchPages: true, aiBriefWriter: true, exportCsv: true, exportPdf: true, competitorInsights: true, profileThemes: true, adFree: true, pushBlastsPerMonth: 12, carouselSlotsPerMonth: 4 },
  },
];

export function periodPrice(monthlyPaise: number, period: Period): { pricePaise: number; listPricePaise: number } {
  const list = monthlyPaise * PERIOD_MONTHS[period];
  return { listPricePaise: list, pricePaise: Math.round((list * (100 - PERIOD_DISCOUNT_PCT[period])) / 100 / 100) * 100 };
}

export const DEFAULT_CREDIT_PACKS = [
  { key: 'credits_10', name: '10 Credits', credits: 10, gemsPrice: 50, pricePaise: 4900, sort: 1 },
  { key: 'credits_25', name: '25 Credits', credits: 25, gemsPrice: 110, pricePaise: 9900, sort: 2 },
  { key: 'credits_60', name: '60 Credits', credits: 60, gemsPrice: 240, pricePaise: 19900, sort: 3 },
  { key: 'credits_150', name: '150 Credits', credits: 150, gemsPrice: 550, pricePaise: 44900, sort: 4 },
] as const;

export const DEFAULT_PACKS = [
  { key: 'gems_100', name: 'Handful of Gems', gems: 100, bonusPct: 0, pricePaise: 9900, audience: 'all', sort: 1 },
  { key: 'gems_550', name: 'Pouch of Gems', gems: 500, bonusPct: 10, pricePaise: 44900, audience: 'all', sort: 2 },
  { key: 'gems_1200', name: 'Chest of Gems', gems: 1000, bonusPct: 20, pricePaise: 84900, audience: 'all', sort: 3 },
  { key: 'gems_3000', name: 'Vault of Gems', gems: 2400, bonusPct: 25, pricePaise: 199900, audience: 'brand', sort: 4 },
  { key: 'bundle_launch', name: 'Launch Bundle', gems: 600, bonusPct: 0, pricePaise: 69900, audience: 'brand', sort: 5, extras: { boosts: [{ kind: 'campaign_boost', days: 7 }, { kind: 'urgent_tag', days: 7 }] } },
  { key: 'bundle_creator_glow', name: 'Glow-up Bundle', gems: 300, bonusPct: 0, pricePaise: 29900, audience: 'creator', sort: 6, extras: { boosts: [{ kind: 'creator_spotlight', days: 7 }] } },
] as const;

export const BOOST_KINDS = ['campaign_boost', 'page_boost', 'creator_spotlight', 'featured_badge', 'urgent_tag', 'push_blast', 'carousel_slot'] as const;
export type BoostKind = (typeof BOOST_KINDS)[number];
export const BOOST_DURATIONS = [1, 3, 7, 14, 30] as const;

export const BOOST_TARGET: Record<BoostKind, 'campaign' | 'page' | 'creator'> = {
  campaign_boost: 'campaign',
  page_boost: 'page',
  creator_spotlight: 'creator',
  featured_badge: 'campaign',
  urgent_tag: 'campaign',
  push_blast: 'campaign',
  carousel_slot: 'campaign',
};

export const DEFAULT_BOOST_PRODUCTS: { kind: BoostKind; name: string; durations: number[]; pricing: 'fixed' | 'auction'; gemsPerDay: number; minBidGemsPerDay?: number; slotsPerSegment: number }[] = [
  { kind: 'campaign_boost', name: 'Campaign boost', durations: [1, 3, 7, 14, 30], pricing: 'auction', gemsPerDay: 40, minBidGemsPerDay: 25, slotsPerSegment: 3 },
  { kind: 'page_boost', name: 'Page boost', durations: [1, 3, 7, 14, 30], pricing: 'fixed', gemsPerDay: 30, slotsPerSegment: 5 },
  { kind: 'creator_spotlight', name: 'Creator spotlight', durations: [1, 3, 7, 14, 30], pricing: 'fixed', gemsPerDay: 15, slotsPerSegment: 6 },
  { kind: 'featured_badge', name: 'Featured badge', durations: [3, 7, 14, 30], pricing: 'fixed', gemsPerDay: 10, slotsPerSegment: 50 },
  { kind: 'urgent_tag', name: 'Urgent hiring tag', durations: [1, 3, 7], pricing: 'fixed', gemsPerDay: 8, slotsPerSegment: 100 },
  { kind: 'push_blast', name: 'Push blast to matching creators', durations: [], pricing: 'fixed', gemsPerDay: 150, slotsPerSegment: 1 },
  { kind: 'carousel_slot', name: 'Homepage carousel slot', durations: [1, 3, 7], pricing: 'auction', gemsPerDay: 120, minBidGemsPerDay: 80, slotsPerSegment: 5 },
];

export const SPONSORED_POSITIONS = [2, 9, 16, 23, 30, 37, 44];
export const FREQUENCY_CAP = 3;

export const STREAK_DAILY_GEMS = 2;
export const STREAK_MILESTONES: Record<number, number> = { 3: 10, 7: 30, 14: 60, 30: 150 };

export interface AchievementDef {
  key: string;
  audience: 'creator' | 'brand';
  title: string;
  description: string;
  target: number;
  rewardGems: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: 'complete_profile', audience: 'creator', title: 'Complete your profile', description: 'Add a bio, category, city and languages.', target: 1, rewardGems: 20 },
  { key: 'connect_instagram', audience: 'creator', title: 'Connect Instagram', description: 'Link your Instagram account for verified stats.', target: 1, rewardGems: 20 },
  { key: 'first_application', audience: 'creator', title: 'First pitch', description: 'Apply to your first campaign.', target: 1, rewardGems: 10 },
  { key: 'first_completed', audience: 'creator', title: 'First collab done', description: 'Complete your first campaign.', target: 1, rewardGems: 40 },
  { key: 'five_completed', audience: 'creator', title: 'High five', description: 'Complete five campaigns.', target: 5, rewardGems: 100 },
  { key: 'kyc_verified', audience: 'creator', title: 'Get paid faster', description: 'Finish KYC verification.', target: 1, rewardGems: 30 },
  { key: 'first_review', audience: 'creator', title: 'Leave a rating', description: 'Rate a brand after a completed campaign.', target: 1, rewardGems: 10 },
  { key: 'complete_profile', audience: 'brand', title: 'Complete your brand profile', description: 'Add logo, website and about.', target: 1, rewardGems: 20 },
  { key: 'first_campaign', audience: 'brand', title: 'First campaign', description: 'Publish your first campaign.', target: 1, rewardGems: 40 },
  { key: 'first_hire', audience: 'brand', title: 'First hire', description: 'Shortlist or approve your first creator.', target: 1, rewardGems: 20 },
  { key: 'first_review', audience: 'brand', title: 'Rate a creator', description: 'Rate a creator after a completed campaign.', target: 1, rewardGems: 10 },
  { key: 'create_page', audience: 'brand', title: 'Your public page', description: 'Create or customise a brand page.', target: 1, rewardGems: 15 },
];

export const GST_RATE_BPS = 1800;
export const PROMO_EXPIRY_DAYS = 90;
export const GRACE_DAYS = 7;
export const DUNNING_DAYS = [1, 3, 6];
export const REFERRER_GEMS = 100;
export const REFEREE_GEMS = 50;
