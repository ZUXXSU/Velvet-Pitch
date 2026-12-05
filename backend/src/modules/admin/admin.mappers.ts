
export function paiseToNumber(v: bigint | number | null | undefined): number | undefined {
  if (v === null || v === undefined) return undefined;
  return typeof v === 'bigint' ? Number(v) : v;
}

export function toIsoDate(d: Date | null | undefined): string | undefined {
  return d ? d.toISOString().slice(0, 10) : undefined;
}

export function toIso(d: Date | null | undefined): string | undefined {
  return d ? d.toISOString() : undefined;
}

export function trustBandFor(score: number | null | undefined, stored?: string | null): string {
  if (stored && stored !== 'unverified') return stored;
  if (score === null || score === undefined) return 'unverified';
  if (score >= 80) return 'excellent';
  if (score >= 60) return 'good';
  if (score >= 40) return 'review';
  return 'high_risk';
}

export interface CreatorRow {
  id: string;
  userId: string;
  name: string;
  handle: string;
  bio: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  categoryKey: string;
  tier: string;
  city: string | null;
  state: string | null;
  cityTier: number | null;
  followers: number;
  engagementRate: number;
  avgViews: number;
  trustScore: number | null;
  trustBand: string;
  premium: boolean;
  yearsExperience: number;
  ratePaise: bigint | null;
  kycStatus: string;
  status: string;
  collabs: number;
  flags: string[];
  isMinor: boolean;
  strikes: number;
  createdAt: Date;
  languages?: { languageCode: string }[];
  socialAccounts?: {
    platform: string;
    username: string;
    connected: boolean;
    status: string;
    followers: number | null;
    lastSyncedAt: Date | null;
  }[];
  contact?: { emailMasked: string; phoneMasked: string | null } | null;
}

export interface RevealedContact {
  email: string;
  whatsapp: string | null;
  phone: string | null;
  expiresAt: Date;
}

export function toCreatorAdmin(c: CreatorRow, revealed?: RevealedContact | null, extra?: { tierOverride?: string | null; notes?: string | null }) {
  return {
    id: c.id,
    name: c.name,
    handle: c.handle,
    avatarUrl: c.avatarUrl ?? undefined,
    coverUrl: c.coverUrl ?? undefined,
    category: c.categoryKey,
    tier: c.tier,
    city: c.city ?? '',
    state: c.state ?? undefined,
    cityTier: c.cityTier ?? undefined,
    languages: (c.languages ?? []).map((l) => l.languageCode),
    followers: c.followers,
    engagementRate: c.engagementRate,
    avgViews: c.avgViews,
    trustScore: c.trustScore ?? 0,
    trustBand: trustBandFor(c.trustScore, c.trustBand),
    premium: c.premium,
    yearsExperience: c.yearsExperience,
    bio: c.bio ?? undefined,
    ratePaise: paiseToNumber(c.ratePaise),
    email: revealed ? revealed.email : (c.contact?.emailMasked ?? ''),
    whatsapp: revealed ? (revealed.whatsapp ?? revealed.phone ?? '') : (c.contact?.phoneMasked ?? ''),
    socials: (c.socialAccounts ?? []).map((s) => ({
      platform: s.platform,
      username: s.username,
      connected: s.connected,
      status: s.status,
      followers: s.followers ?? undefined,
      lastSyncedAt: toIso(s.lastSyncedAt),
    })),
    kycStatus: c.kycStatus,
    contactRevealed: !!revealed,
    contactRevealExpiresAt: revealed ? revealed.expiresAt.toISOString() : undefined,
    flags: [...c.flags, ...(c.isMinor ? ['minor'] : []), ...(c.status !== 'active' ? [c.status] : [])],
    strikes: c.strikes,
    collabs: c.collabs,
    status: c.status,
    tierOverride: extra?.tierOverride ?? undefined,
    notes: extra?.notes ?? undefined,
    createdAt: c.createdAt.toISOString(),
  };
}

export interface BrandRow {
  id: string;
  name: string;
  legalName: string | null;
  gstin: string | null;
  categoryKey: string;
  city: string | null;
  state: string | null;
  website: string | null;
  about: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  verified: boolean;
  verifiedAt: Date | null;
  rating: number | null;
  status: string;
  billingEmail: string | null;
  handles: string[];
  createdAt: Date;
}

export function toBrandSummary(b: Pick<BrandRow, 'id' | 'name' | 'logoUrl' | 'coverUrl' | 'categoryKey' | 'city' | 'verified' | 'rating'>) {
  return {
    id: b.id,
    name: b.name,
    logoUrl: b.logoUrl ?? undefined,
    coverUrl: b.coverUrl ?? undefined,
    category: b.categoryKey,
    city: b.city ?? '',
    verified: b.verified,
    rating: b.rating ?? undefined,
  };
}

export function toBrandAdmin(b: BrandRow, counts?: { campaigns?: number; members?: number; liveCampaigns?: number }) {
  return {
    ...toBrandSummary(b),
    legalName: b.legalName ?? undefined,
    gstin: b.gstin ?? undefined,
    state: b.state ?? undefined,
    website: b.website ?? undefined,
    about: b.about ?? undefined,
    status: b.status,
    billingEmail: b.billingEmail ?? undefined,
    handles: b.handles,
    verifiedAt: toIso(b.verifiedAt),
    campaignsCount: counts?.campaigns ?? 0,
    liveCampaignsCount: counts?.liveCampaigns ?? 0,
    membersCount: counts?.members ?? 0,
    createdAt: b.createdAt.toISOString(),
  };
}

export interface CampaignRow {
  id: string;
  title: string;
  coverUrl: string | null;
  type: string;
  contentType: string;
  budgetPaise: bigint | null;
  productValuePaise: bigint | null;
  slots: number;
  slotsFilled: number;
  applicantsCount: number;
  deadline: Date;
  guidelines: string;
  status: string;
  creditCost: number;
  managedByVelvet: boolean;
  createdAt: Date;
  publishedAt: Date | null;
  brand: Parameters<typeof toBrandSummary>[0];
  deliverables?: { label: string; position: number }[];
  criteria?: { categoryKey: string | null; minEngagement: number | null; minFollowers: number | null } | null;
  criteriaTiers?: { tier: string }[];
  criteriaLanguages?: { languageCode: string }[];
  criteriaLocations?: { cityName: string }[];
  delegation?: { delegateToVelvet: boolean; autoApprove: boolean } | null;
}

export function toCampaign(c: CampaignRow) {
  return {
    id: c.id,
    brand: toBrandSummary(c.brand),
    title: c.title,
    coverUrl: c.coverUrl ?? undefined,
    type: c.type,
    contentType: c.contentType,
    budgetPaise: paiseToNumber(c.budgetPaise),
    productValuePaise: paiseToNumber(c.productValuePaise),
    deliverables: [...(c.deliverables ?? [])].sort((a, b) => a.position - b.position).map((d) => d.label),
    slots: c.slots,
    slotsFilled: c.slotsFilled,
    applicantsCount: c.applicantsCount,
    deadline: toIsoDate(c.deadline),
    guidelines: c.guidelines,
    criteria: {
      category: c.criteria?.categoryKey ?? undefined,
      tiers: (c.criteriaTiers ?? []).map((t) => t.tier),
      languages: (c.criteriaLanguages ?? []).map((l) => l.languageCode),
      locations: (c.criteriaLocations ?? []).map((l) => l.cityName),
      minEngagement: c.criteria?.minEngagement ?? undefined,
      minFollowers: c.criteria?.minFollowers ?? undefined,
    },
    status: c.status,
    creditCost: c.creditCost,
    managedByVelvet: c.managedByVelvet,
    delegateToVelvet: c.delegation?.delegateToVelvet ?? false,
    createdAt: c.createdAt.toISOString(),
    publishedAt: toIso(c.publishedAt),
  };
}

export const CAMPAIGN_INCLUDE = {
  brand: { select: { id: true, name: true, logoUrl: true, coverUrl: true, categoryKey: true, city: true, verified: true, rating: true } },
  deliverables: { select: { label: true, position: true } },
  criteria: { select: { categoryKey: true, minEngagement: true, minFollowers: true } },
  criteriaTiers: { select: { tier: true } },
  criteriaLanguages: { select: { languageCode: true } },
  criteriaLocations: { select: { cityName: true } },
  delegation: { select: { delegateToVelvet: true, autoApprove: true } },
} as const;

export const CREATOR_PUBLIC_SELECT = {
  id: true,
  name: true,
  handle: true,
  avatarUrl: true,
  coverUrl: true,
  categoryKey: true,
  tier: true,
  city: true,
  state: true,
  followers: true,
  engagementRate: true,
  avgViews: true,
  trustScore: true,
  trustBand: true,
  premium: true,
  yearsExperience: true,
  userId: true,
  isMinor: true,
  languages: { select: { languageCode: true } },
} as const;

export interface CreatorPublicRow {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  categoryKey: string;
  tier: string;
  city: string | null;
  state: string | null;
  followers: number;
  engagementRate: number;
  avgViews: number;
  trustScore: number | null;
  trustBand: string;
  premium: boolean;
  yearsExperience: number;
  isMinor: boolean;
  languages: { languageCode: string }[];
}

export function toCreatorPublic(c: CreatorPublicRow) {
  return {
    id: c.id,
    name: c.name,
    handle: c.handle,
    avatarUrl: c.avatarUrl ?? undefined,
    coverUrl: c.coverUrl ?? undefined,
    category: c.categoryKey,
    tier: c.tier,
    city: c.city ?? '',
    state: c.state ?? undefined,
    languages: c.languages.map((l) => l.languageCode),
    followers: c.followers,
    engagementRate: c.engagementRate,
    avgViews: c.avgViews,
    trustScore: c.trustScore ?? 0,
    trustBand: trustBandFor(c.trustScore, c.trustBand),
    premium: c.premium,
    yearsExperience: c.yearsExperience,
    minor: c.isMinor,
  };
}

export interface ApplicationRow {
  id: string;
  status: string;
  appliedAt: Date;
  note: string | null;
  creditCost: number;
  reason: string | null;
  liveLink: string | null;
  autoApproved: boolean;
  decidedAt: Date | null;
  completedAt: Date | null;
  updatedAt: Date;
  campaign: {
    id: string;
    title: string;
    coverUrl: string | null;
    type: string;
    deadline: Date;
    brand: Parameters<typeof toBrandSummary>[0];
    delegation?: { delegateToVelvet: boolean } | null;
  };
  creator: CreatorPublicRow;
  events?: { event: string; at: Date; actorType: string | null }[];
  payout?: { netPaise: bigint; status: string; expectedAt: Date | null; paidAt: Date | null; utr: string | null } | null;
  submissions?: { url: string; caption: string | null; status: string; createdAt: Date }[];
}

export function toApplication(a: ApplicationRow) {
  return {
    id: a.id,
    campaign: {
      id: a.campaign.id,
      title: a.campaign.title,
      coverUrl: a.campaign.coverUrl ?? undefined,
      type: a.campaign.type,
      brand: toBrandSummary(a.campaign.brand),
      deadline: toIsoDate(a.campaign.deadline),
    },
    creator: toCreatorPublic(a.creator),
    status: a.status,
    appliedAt: a.appliedAt.toISOString(),
    note: a.note ?? undefined,
    creditCost: a.creditCost,
    reason: a.reason ?? undefined,
    liveLink: a.liveLink ?? undefined,
    autoApproved: a.autoApproved,
    delegatedToVelvet: a.campaign.delegation?.delegateToVelvet ?? false,
    timeline: (a.events ?? []).map((e) => ({ event: e.event, at: e.at.toISOString(), actor: e.actorType ?? undefined })),
    submissions: (a.submissions ?? []).map((s) => ({ url: s.url, caption: s.caption ?? undefined, status: s.status, at: s.createdAt.toISOString() })),
    payout: a.payout
      ? {
          amountPaise: Number(a.payout.netPaise),
          status: a.payout.status,
          expectedAt: toIsoDate(a.payout.expectedAt),
          paidAt: toIso(a.payout.paidAt),
          utr: a.payout.utr ?? undefined,
        }
      : undefined,
    updatedAt: a.updatedAt.toISOString(),
  };
}

export const APPLICATION_INCLUDE = {
  campaign: {
    select: {
      id: true,
      title: true,
      coverUrl: true,
      type: true,
      deadline: true,
      brand: CAMPAIGN_INCLUDE.brand,
      delegation: { select: { delegateToVelvet: true } },
    },
  },
  creator: { select: CREATOR_PUBLIC_SELECT },
  events: { select: { event: true, at: true, actorType: true }, orderBy: { at: 'asc' as const } },
  payout: { select: { netPaise: true, status: true, expectedAt: true, paidAt: true, utr: true } },
  submissions: { select: { url: true, caption: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' as const } },
} as const;

export function parseSort<T extends string>(sort: string | undefined, allowed: readonly T[], fallback: T, fallbackDir: 'asc' | 'desc' = 'desc') {
  if (!sort) return { field: fallback, dir: fallbackDir };
  const desc = sort.startsWith('-');
  const field = (desc ? sort.slice(1) : sort) as T;
  if (!allowed.includes(field)) return { field: fallback, dir: fallbackDir };
  return { field, dir: desc ? ('desc' as const) : ('asc' as const) };
}

export function pageMeta(page: number, pageSize: number, total: number) {
  return { page, pageSize, total };
}
