import type {
  Application,
  BrandSummary,
  Campaign,
  CampaignSummary,
  CreatorPublic,
  CreatorTier,
  PageSummary,
  PortfolioItem,
  PostMetrics,
  TrustBand,
} from '@velvet/shared';
import { TRUST_BANDS, trustBandFor } from '@velvet/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { paise, toDateOnly, toIso } from './marketplace.util.js';

export const BRAND_SUMMARY_SELECT = {
  id: true,
  name: true,
  logoUrl: true,
  coverUrl: true,
  categoryKey: true,
  city: true,
  verified: true,
  rating: true,
  tier: true,
} satisfies Prisma.BrandSelect;

export type BrandSummaryRow = Prisma.BrandGetPayload<{ select: typeof BRAND_SUMMARY_SELECT }>;

export function toBrandSummary(row: BrandSummaryRow): BrandSummary {
  return {
    id: row.id,
    name: row.name,
    logoUrl: row.logoUrl ?? null,
    coverUrl: row.coverUrl ?? null,
    category: row.categoryKey,
    city: row.city ?? null,
    verified: row.verified,
    rating: row.rating ?? null,
    tier: row.tier ?? null,
    avatarFallback: avatarFallback(row.id, row.name),
  };
}

export const PORTFOLIO_SELECT = {
  id: true,
  brandName: true,
  title: true,
  type: true,
  coverUrl: true,
  link: true,
  views: true,
  likes: true,
  position: true,
} satisfies Prisma.PortfolioItemSelect;

export type PortfolioRow = Prisma.PortfolioItemGetPayload<{ select: typeof PORTFOLIO_SELECT }>;

export function toPortfolioItem(row: PortfolioRow): PortfolioItem {
  return {
    id: row.id,
    brandName: row.brandName,
    title: row.title,
    type: row.type,
    coverUrl: row.coverUrl ?? null,
    link: row.link,
    views: row.views ?? null,
    likes: row.likes ?? null,
    position: row.position,
  };
}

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
  languages: { select: { languageCode: true } },
} satisfies Prisma.CreatorSelect;

export type CreatorPublicRow = Prisma.CreatorGetPayload<{ select: typeof CREATOR_PUBLIC_SELECT }>;

function normalizeTrustBand(band: string | null | undefined, score: number | null | undefined): TrustBand {
  if (band && (TRUST_BANDS as readonly string[]).includes(band)) return band as TrustBand;
  return trustBandFor(score ?? null);
}

export function toCreatorPublic(row: CreatorPublicRow, portfolio?: PortfolioRow[] | null): CreatorPublic {
  const out: CreatorPublic = {
    id: row.id,
    name: row.name,
    handle: row.handle,
    avatarUrl: row.avatarUrl ?? null,
    coverUrl: row.coverUrl ?? null,
    category: row.categoryKey,
    tier: row.tier as CreatorTier,
    city: row.city ?? null,
    state: row.state ?? null,
    languages: row.languages.map((l) => l.languageCode),
    followers: Math.max(0, row.followers),
    engagementRate: Math.max(0, Number(row.engagementRate.toFixed(2))),
    avgViews: Math.max(0, row.avgViews),
    trustScore: row.trustScore ?? null,
    trustBand: normalizeTrustBand(row.trustBand, row.trustScore),
    premium: row.premium,
    yearsExperience: Math.max(0, row.yearsExperience),
  };
  if (portfolio) out.portfolio = portfolio.map(toPortfolioItem);
  return out;
}

export const PAGE_SUMMARY_SELECT = {
  id: true,
  slug: true,
  name: true,
  logoUrl: true,
  categoryKey: true,
  verified: true,
  followersCount: true,
  kind: true,
  parentPageId: true,
  status: true,
  accounts: { where: { role: 'owner' }, take: 1, orderBy: { addedAt: 'asc' }, select: { brand: { select: { tier: true } } } },
} satisfies Prisma.BrandPageSelect;

export type PageSummaryRow = Prisma.BrandPageGetPayload<{ select: typeof PAGE_SUMMARY_SELECT }>;

export function avatarFallback(id: string, name: string): { initials: string; hue: number } {
  const words = name.normalize('NFKD').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const initials = (words.length > 1 ? `${words[0]![0]}${words[1]![0]}` : (words[0] ?? '?').slice(0, 2)).toUpperCase();
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { initials, hue: h % 360 };
}

export function toPageSummary(row: PageSummaryRow): PageSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    logoUrl: row.logoUrl ?? null,
    categoryKey: row.categoryKey,
    verified: row.verified,
    followersCount: row.followersCount,
    kind: row.kind,
    parentPageId: row.parentPageId ?? null,
    tier: row.accounts[0]?.brand.tier ?? null,
    avatarFallback: avatarFallback(row.id, row.name),
  };
}

export const CAMPAIGN_INCLUDE = {
  brand: { select: BRAND_SUMMARY_SELECT },
  page: { select: PAGE_SUMMARY_SELECT },
  deliverables: { select: { label: true }, orderBy: { position: 'asc' } },
  criteria: { select: { categoryKey: true, minEngagement: true, minFollowers: true, anyLocation: true } },
  criteriaTiers: { select: { tier: true } },
  criteriaLanguages: { select: { languageCode: true } },
  criteriaLocations: { select: { cityName: true } },
} satisfies Prisma.CampaignInclude;

export type CampaignRow = Prisma.CampaignGetPayload<{ include: typeof CAMPAIGN_INCLUDE }>;

export function toCampaign(row: CampaignRow, hasApplied?: boolean): Campaign {
  const out: Campaign = {
    id: row.id,
    brand: toBrandSummary(row.brand),
    pageId: row.pageId ?? null,
    page: row.page ? toPageSummary(row.page) : null,
    title: row.title,
    coverUrl: row.coverUrl ?? null,
    type: row.type,
    contentType: row.contentType,
    budgetPaise: paise(row.budgetPaise),
    productValuePaise: paise(row.productValuePaise),
    deliverables: row.deliverables.map((d) => d.label),
    slots: row.slots,
    slotsFilled: row.slotsFilled,
    applicantsCount: row.applicantsCount,
    deadline: toDateOnly(row.deadline) ?? '',
    guidelines: row.guidelines,
    criteria: {
      category: row.criteria?.categoryKey ?? null,
      tiers: row.criteriaTiers.map((t) => t.tier),
      languages: row.criteriaLanguages.map((l) => l.languageCode),
      locations: row.criteria?.anyLocation ? ['any'] : row.criteriaLocations.map((l) => l.cityName),
      minEngagement: row.criteria?.minEngagement ?? null,
      minFollowers: row.criteria?.minFollowers ?? null,
    },
    status: row.status,
    creditCost: row.creditCost,
    createdAt: row.createdAt.toISOString(),
    publishedAt: toIso(row.publishedAt),
  };
  if (hasApplied !== undefined) out.hasApplied = hasApplied;
  return out;
}

export const CAMPAIGN_SUMMARY_SELECT = {
  id: true,
  title: true,
  coverUrl: true,
  type: true,
  deadline: true,
  brand: { select: BRAND_SUMMARY_SELECT },
} satisfies Prisma.CampaignSelect;

export type CampaignSummaryRow = Prisma.CampaignGetPayload<{ select: typeof CAMPAIGN_SUMMARY_SELECT }>;

export function toCampaignSummary(row: CampaignSummaryRow): CampaignSummary {
  return {
    id: row.id,
    title: row.title,
    coverUrl: row.coverUrl ?? null,
    type: row.type,
    brand: toBrandSummary(row.brand),
    deadline: toDateOnly(row.deadline) ?? '',
  };
}

export const APPLICATION_EVENTS_SELECT = {
  select: { event: true, at: true, actorType: true },
  orderBy: { at: 'asc' },
} satisfies Prisma.ApplicationEventFindManyArgs;

export const CREATOR_APPLICATION_INCLUDE = {
  campaign: { select: CAMPAIGN_SUMMARY_SELECT },
  events: APPLICATION_EVENTS_SELECT,
  payout: { select: { netPaise: true, status: true, expectedAt: true, paidAt: true, utr: true } },
} satisfies Prisma.ApplicationInclude;

export type CreatorApplicationRow = Prisma.ApplicationGetPayload<{ include: typeof CREATOR_APPLICATION_INCLUDE }>;

export const BRAND_APPLICATION_SELECT = {
  id: true,
  status: true,
  appliedAt: true,
  note: true,
  creditCost: true,
  reason: true,
  liveLink: true,
  campaignId: true,
  creatorId: true,
  campaign: { select: CAMPAIGN_SUMMARY_SELECT },
  creator: { select: CREATOR_PUBLIC_SELECT },
  events: APPLICATION_EVENTS_SELECT,
  payout: { select: { netPaise: true, status: true, expectedAt: true, paidAt: true } },
} satisfies Prisma.ApplicationSelect;

export type BrandApplicationRow = Prisma.ApplicationGetPayload<{ select: typeof BRAND_APPLICATION_SELECT }>;

function timelineOf(events: Array<{ event: string; at: Date; actorType: string | null }>): Application['timeline'] {
  return events.map((e) => ({ event: e.event, at: e.at.toISOString(), actor: e.actorType ?? null }));
}

export function toCreatorApplication(row: CreatorApplicationRow, metrics?: PostMetrics | null): Application {
  return {
    id: row.id,
    campaign: toCampaignSummary(row.campaign),
    status: row.status,
    appliedAt: row.appliedAt.toISOString(),
    note: row.note ?? null,
    creditCost: row.creditCost,
    reason: row.reason ?? null,
    liveLink: row.liveLink ?? null,
    metrics: metrics ?? null,
    timeline: timelineOf(row.events),
    payout: row.payout
      ? {
          amountPaise: paise(row.payout.netPaise) ?? 0,
          status: row.payout.status,
          expectedAt: toDateOnly(row.payout.expectedAt),
          paidAt: toIso(row.payout.paidAt),
          utr: row.payout.utr ?? null,
        }
      : null,
  };
}

export function toBrandApplication(row: BrandApplicationRow, metrics?: PostMetrics | null): Application {
  return {
    id: row.id,
    campaign: toCampaignSummary(row.campaign),
    creator: toCreatorPublic(row.creator),
    status: row.status,
    appliedAt: row.appliedAt.toISOString(),
    note: row.note ?? null,
    creditCost: row.creditCost,
    reason: row.reason ?? null,
    liveLink: row.liveLink ?? null,
    metrics: metrics ?? null,
    timeline: timelineOf(row.events),
    payout: row.payout
      ? {
          amountPaise: paise(row.payout.netPaise) ?? 0,
          status: row.payout.status,
          expectedAt: toDateOnly(row.payout.expectedAt),
          paidAt: toIso(row.payout.paidAt),
          utr: null,
        }
      : null,
  };
}
