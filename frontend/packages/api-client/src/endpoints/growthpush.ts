import { http } from '../http';
import type { Offer } from '../types';

const id = (v: string) => encodeURIComponent(v);

export type PushCategory = 'applications' | 'messages' | 'social' | 'matches' | 'money' | 'marketing';
export const PUSH_CATEGORIES: PushCategory[] = ['applications', 'messages', 'social', 'matches', 'money', 'marketing'];
export type PushProviderName = 'apns' | 'fcm' | 'webpush';
export type PushDeliveryStatus = 'sent' | 'logged' | 'suppressed' | 'deferred' | 'invalid' | 'error' | 'no_device';

export interface PushConfig {
  mode: 'live' | 'log';
  providers: Record<PushProviderName, boolean>;
  vapidPublicKey: string | null;
}
export interface PushDevice {
  id: string;
  provider: PushProviderName | 'log';
  platform: 'ios' | 'android' | 'web';
  label: string;
  lastSeenAt: string;
  createdAt: string;
}
export interface PushQuietHours {
  enabled: boolean;
  start: string;
  end: string;
  timezone: string;
}
export interface PushPreferences {
  enabled: boolean;
  categories: Record<PushCategory, boolean>;
  quietHours: PushQuietHours;
  updatedAt: string;
}
export type PushPreferencesInput = Partial<Omit<PushPreferences, 'updatedAt' | 'categories' | 'quietHours'>> & {
  categories?: Partial<Record<PushCategory, boolean>>;
  quietHours?: Partial<PushQuietHours>;
};
export interface PushDeviceInput {
  provider: PushProviderName;
  platform: 'ios' | 'android' | 'web';
  token?: string;
  subscription?: { endpoint: string; keys: { p256dh: string; auth: string } };
  appVersion?: string;
  locale?: string;
}
export interface PushDeliveryRow {
  id: string;
  notificationId: string | null;
  category: string;
  provider: string;
  status: PushDeliveryStatus;
  title: string;
  createdAt: string;
}
export interface AdminPushOverview {
  mode: 'live' | 'log';
  providers: Record<PushProviderName, boolean>;
  devices: { provider: string; platform: string; count: number }[];
  deliveries7d: { status: string; count: number }[];
  optOuts: Record<PushCategory, number>;
}

export type SponsoredKind = 'campaign_boost' | 'page_boost';
export type SponsoredPlacement = 'feed' | 'search' | 'suggested';
export interface SponsoredInventoryDays {
  kind: SponsoredKind;
  slotsPerDay: number;
  impressionsPerSlotPerDay: number;
  perViewerDailyCap: number;
  days: { date: string; booked: number; remaining: number }[];
}
export interface SponsoredInventory {
  kind: string;
  slotsPerDay: number;
  impressionsPerSlotPerDay: number;
  perViewerDailyCap: number;
  active: boolean;
}
export interface SponsoredSearch {
  campaigns: { boostId: string; label: string; campaign: { id: string; title: string; coverUrl: string | null; category: string | null; brand: { name: string; logoUrl: string | null } } }[];
  pages: { boostId: string; label: string; page: { id: string; slug: string; name: string; logoUrl: string | null; category: string | null } }[];
}
export interface SponsoredResults {
  totals: { impressions: number; clicks: number; conversions: number; ctr: number; cvr: number; gemsSpent: number };
  byPlacement: { placement: SponsoredPlacement; impressions: number; clicks: number }[];
  boosts: { id: string; kind: string; targetName: string; status: string; impressions: number; clicks: number; conversions: number; ctr: number; gemsSpent: number; startsAt: string; endsAt: string }[];
  daily: { date: string; impressions: number; clicks: number }[];
}

export type FestiveTheme = 'diwali' | 'holi' | 'eoss' | 'custom';
export interface FestiveCampaign {
  id: string;
  key: string;
  name: string;
  theme: FestiveTheme;
  audience: 'creator' | 'brand' | 'all';
  startsAt: string;
  endsAt: string;
  banner: { title: string; body: string; imageUrl?: string | null; ctaLabel?: string | null; ctaLink?: string | null };
  accent: string;
  accentSecondary: string;
  emoji?: string | null;
  offerKey?: string | null;
  priority: number;
  active: boolean;
}
export type FestiveInput = Omit<FestiveCampaign, 'id'>;
export interface ActiveFestive {
  campaign: (FestiveCampaign & { offer: Offer | null; endsInSeconds: number }) | null;
}

export interface ReferralLeaderboard {
  month: string;
  endsAt: string;
  awarded: boolean;
  prizes: { rank: number; gems: number }[];
  entries: { rank: number; user: { id: string; name: string; avatarUrl: string | null; kind: string }; referrals: number; prizeGems: number }[];
  me: { rank: number | null; referrals: number } | null;
}
export interface AdminReferralPrizes {
  month: string;
  prizes: { rank: number; gems: number }[];
  awards: { rank: number; userId: string; name: string; gems: number; awardedAt: string }[];
}

export const pushApi = {
  config: () => http.get<PushConfig>('/push/config'),
  devices: () => http.get<{ data: PushDevice[] }>('/push/devices'),
  register: (body: PushDeviceInput) => http.post<PushDevice>('/push/devices', body),
  removeDevice: (deviceId: string) => http.del<{ removed: boolean }>(`/push/devices/${id(deviceId)}`),
  preferences: () => http.get<PushPreferences>('/push/preferences'),
  updatePreferences: (body: PushPreferencesInput) => http.put<PushPreferences>('/push/preferences', body),
  test: () => http.post<{ deliveries: { deviceId: string; provider: string; status: PushDeliveryStatus }[] }>('/push/test', {}),
  deliveries: (limit = 20) => http.get<{ data: PushDeliveryRow[] }>('/push/deliveries', { limit }),
};

export const sponsoredApi = {
  inventory: (kind: SponsoredKind, days = 14) => http.get<SponsoredInventoryDays>('/sponsored/inventory', { kind, days }),
  search: (q: { q?: string; category?: string; limit?: number }) => http.get<SponsoredSearch>('/sponsored/search', { ...q }),
  event: (boostId: string, type: 'click' | 'conversion', placement: SponsoredPlacement) => http.post<{ recorded: boolean }>(`/sponsored/${id(boostId)}/events`, { type, placement }),
  results: (range: '7d' | '30d' | '90d') => http.get<SponsoredResults>('/sponsored/results', { range }),
};

export const festiveApi = {
  active: () => http.get<ActiveFestive>('/festive/active'),
};

export const referralBoardApi = {
  leaderboard: (q: { month?: string; limit?: number } = {}) => http.get<ReferralLeaderboard>('/referrals/leaderboard', { ...q }),
};

export const adminGrowthPushApi = {
  pushOverview: () => http.get<AdminPushOverview>('/admin/push/overview'),
  inventory: () => http.get<SponsoredInventory[]>('/admin/sponsored/inventory'),
  saveInventory: (kind: string, body: Omit<SponsoredInventory, 'kind'>) => http.put<SponsoredInventory>(`/admin/sponsored/inventory/${id(kind)}`, body),
  festive: () => http.get<{ data: FestiveCampaign[] }>('/admin/festive'),
  createFestive: (body: FestiveInput) => http.post<FestiveCampaign>('/admin/festive', body),
  updateFestive: (fid: string, body: Partial<FestiveInput>) => http.patch<FestiveCampaign>(`/admin/festive/${id(fid)}`, body),
  deleteFestive: (fid: string) => http.del<unknown>(`/admin/festive/${id(fid)}`),
  referralPrizes: (month?: string) => http.get<AdminReferralPrizes>('/admin/referral-prizes', month ? { month } : undefined),
  saveReferralPrizes: (month: string, prizes: { rank: number; gems: number }[]) => http.put<AdminReferralPrizes>(`/admin/referral-prizes/${id(month)}`, { prizes }),
  awardReferralPrizes: (month: string) => http.post<unknown>(`/admin/referral-prizes/${id(month)}/award`, {}),
};
