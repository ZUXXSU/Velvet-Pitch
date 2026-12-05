import { http } from '../http';
import type { FeedItem } from '../types';

const id = (v: string) => encodeURIComponent(v);

export type MatchReasonKey = 'category' | 'city' | 'followers' | 'engagement' | 'rating' | 'completion';
export interface MatchReason {
  key: MatchReasonKey;
  label: string;
  points: number;
  max: number;
  ok: boolean;
}
export interface Match {
  score: number;
  label: 'great' | 'good' | 'fair' | 'low';
  reasons: MatchReason[];
}
export type ApplicantMatch = Match & { creatorId: string };

export interface CreatorSearchFilters {
  q?: string;
  category?: string;
  city?: string;
  minFollowers?: number;
  maxFollowers?: number;
  minEngagement?: number;
  tier?: string;
  verified?: 'true';
  minPrice?: number;
  maxPrice?: number;
  gender?: 'female' | 'male';
  age?: '13-17' | '18-24' | '25-34' | '35-44' | '45+';
  language?: string;
  sort?: 'relevance' | 'followers' | 'engagement' | 'price_low' | 'price_high' | 'trust';
}
export interface CreatorSearchRow {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  category: string;
  tier: string;
  city: string | null;
  followers: number;
  engagementRate: number;
  verified: boolean;
  priceFromPaise: number | null;
  trustScore: number | null;
  languages: string[];
}

export type SavedSearchKind = 'campaigns' | 'creators';
export interface SavedSearch {
  id: string;
  kind: SavedSearchKind;
  name: string;
  filters: Record<string, string | number | boolean>;
  alerts: boolean;
  newCount: number;
  lastNotifiedAt: string | null;
  createdAt: string;
}
export type SavedSearchResults = { kind: 'campaigns'; data: FeedItem[] } | { kind: 'creators'; data: CreatorSearchRow[] };

export type RateDeliverable = 'reel' | 'post' | 'story' | 'video' | 'ugc' | 'live';
export interface CreatorRate {
  deliverable: RateDeliverable;
  minPaise: number;
  maxPaise: number | null;
  updatedAt?: string;
}
export interface RateSuggestions {
  band: string;
  tier: string;
  engagementRate: number;
  category: string;
  sample: number;
  items: { deliverable: RateDeliverable; lowPaise: number; midPaise: number; highPaise: number; basis: 'market' | 'baseline' }[];
}

export interface TrustBreakdownItem {
  key: string;
  label: string;
  value: number | null;
  unit: 'stars' | 'pct' | 'bool';
  weight: number;
}
export interface TrustSummary {
  score: number | null;
  band: 'excellent' | 'good' | 'fair' | 'new';
  rating: { average: number | null; count: number };
  breakdown: TrustBreakdownItem[];
  completedCollabs: number;
}

export interface ShowcaseItem {
  applicationId: string;
  campaignId: string;
  campaignTitle: string;
  coverUrl: string | null;
  brandName: string;
  brandLogoUrl: string | null;
  pageSlug: string | null;
  creatorName: string;
  creatorHandle: string;
  creatorAvatarUrl: string | null;
  completedAt: string | null;
  reach: number;
  engagement: number;
  views: number;
  posts: number;
  hidden?: boolean;
  hiddenByOther?: boolean;
}

export const matchApi = {
  campaigns: (campaignIds: string[]) => http.post<{ data: Record<string, Match> }>('/match/campaigns', { campaignIds }),
  feed: (limit = 30) => http.get<{ data: (FeedItem & { match: Match })[] }>('/match/feed', { limit }),
  campaign: (campaignId: string) => http.get<Match>(`/match/campaigns/${id(campaignId)}`),
  applicants: (campaignId: string) => http.get<{ data: Record<string, ApplicantMatch> }>(`/brand/campaigns/${id(campaignId)}/matches`),
};

export const creatorSearchApi = {
  search: (filters: CreatorSearchFilters, limit = 30) =>
    http.get<{ creators?: CreatorSearchRow[] }>('/search', { ...(filters as Record<string, string | number>), q: filters.q ?? '', type: 'creators', limit }),
};

export const savedSearchApi = {
  list: () => http.get<{ data: SavedSearch[] }>('/saved-searches'),
  create: (body: { kind: SavedSearchKind; name: string; filters: Record<string, string | number | boolean>; alerts?: boolean }) => http.post<SavedSearch>('/saved-searches', body),
  update: (searchId: string, body: { name?: string; alerts?: boolean }) => http.patch<SavedSearch>(`/saved-searches/${id(searchId)}`, body),
  remove: (searchId: string) => http.del<{ deleted: true }>(`/saved-searches/${id(searchId)}`),
  results: (searchId: string) => http.get<SavedSearchResults>(`/saved-searches/${id(searchId)}/results`),
};

export const creatorRatesApi = {
  get: () => http.get<{ data: CreatorRate[] }>('/creator/rate-card'),
  put: (items: Omit<CreatorRate, 'updatedAt'>[]) => http.put<{ data: CreatorRate[] }>('/creator/rate-card', { items }),
  suggestions: () => http.get<RateSuggestions>('/creator/rate-card/suggestions'),
};

export const trustSummaryApi = {
  creator: (idOrHandle: string) => http.get<TrustSummary>(`/trust/creators/${id(idOrHandle)}`),
  brand: (brandId: string) => http.get<TrustSummary>(`/trust/brands/${id(brandId)}`),
  page: (slug: string) => http.get<TrustSummary>(`/trust/pages/${id(slug)}`),
};

export const showcaseApi = {
  creator: (idOrHandle: string) => http.get<{ data: ShowcaseItem[] }>(`/showcase/creators/${id(idOrHandle)}`),
  page: (slug: string) => http.get<{ data: ShowcaseItem[] }>(`/showcase/pages/${id(slug)}`),
  mine: () => http.get<{ data: ShowcaseItem[] }>('/showcase/mine'),
  toggle: (applicationId: string, hidden: boolean) => http.put<{ applicationId: string; hidden: boolean }>(`/showcase/${id(applicationId)}`, { hidden }),
};
