import { http } from '../http';
import type { PortfolioItem } from '../types';

export interface Flair {
  pro: boolean;
  streak: number;
  achievements: { key: string; title: string }[];
}
export interface MediaKitData {
  creator: { name: string; handle: string; avatarUrl: string | null; coverUrl: string | null; bio: string | null; category: string; city: string | null; tier: string; verified: boolean };
  stats: { followers: number; engagementRate: number; avgViews: number; collabs: number; rating: number | null; ratingCount: number };
  audience: { platforms: { platform: string; followers: number }[]; languages: string[] };
  rateCard: { label: string; pricePaise: number }[];
  portfolio: PortfolioItem[];
  pastCollabs: { campaignTitle: string; brandName: string; completedAt: string }[];
  flair: Flair;
  contactUrl: string;
}
export interface MediaKit {
  token: string;
  shareUrl: string;
  pdfUrl: string | null;
  generatedAt: string | null;
  data: MediaKitData;
}
export interface CalendarItem {
  id: string;
  source: 'deliverable' | 'planned_post' | 'reminder';
  title: string;
  notes: string | null;
  platform: string | null;
  startsAt: string;
  allDay: boolean;
  done: boolean;
  remindAt: string | null;
  applicationId: string | null;
  campaignId: string | null;
  brandName: string | null;
}
export interface CalendarEntryInput {
  title?: string;
  notes?: string;
  kind?: 'planned_post' | 'reminder';
  platform?: string;
  startsAt?: string;
  allDay?: boolean;
  remindMinutesBefore?: number | null;
  done?: boolean;
}
export interface Earnings {
  fy: string;
  fys: string[];
  totals: { grossPaise: number; commissionPaise: number; tdsPaise: number; netPaise: number; paidPaise: number; pendingPaise: number };
  monthly: { month: string; grossPaise: number; netPaise: number; paidPaise: number; pendingPaise: number }[];
  byBrand: { brandName: string; count: number; grossPaise: number; netPaise: number }[];
  tax: { tdsPaise: number; tdsBySection: { section: string; paise: number }[]; gstInvoicedPaise: number; invoicedPaise: number; invoiceCount: number };
  payouts: { id: string; campaignTitle: string; brandName: string; status: string; grossPaise: number; tdsPaise: number; netPaise: number; paidAt: string | null; expectedAt: string | null }[];
}
export interface BioLink {
  id: string;
  title: string;
  url: string;
  position: number;
  active: boolean;
  clicks: number;
}
export interface BioSettings {
  theme: string;
  themesAllowed: boolean;
  themes: string[];
  links: BioLink[];
}
export interface BioAnalytics {
  total: number;
  days: { day: string; clicks: number }[];
  links: { id: string; title: string; clicks: number }[];
}
export interface PublicBio {
  theme: string;
  links: { id: string; title: string; url: string }[];
  flair: Flair;
}

const e = (v: string) => encodeURIComponent(v);

export const creatorToolsApi = {
  mediaKit: () => http.get<MediaKit>('/creator-tools/media-kit'),
  regenerateMediaKit: () => http.post<MediaKit>('/creator-tools/media-kit/regenerate'),
  publicMediaKit: (token: string) => http.get<MediaKitData>(`/creator-tools/public/media-kit/${e(token)}`),
  calendar: (from: string, to: string) => http.get<{ items: CalendarItem[] }>('/creator-tools/calendar', { from, to }),
  createEntry: (body: CalendarEntryInput) => http.post<CalendarItem>('/creator-tools/calendar', body),
  updateEntry: (id: string, body: CalendarEntryInput) => http.patch<CalendarItem>(`/creator-tools/calendar/${e(id)}`, body),
  deleteEntry: (id: string) => http.del<void>(`/creator-tools/calendar/${e(id)}`),
  calendarFeed: () => http.get<{ url: string; token: string }>('/creator-tools/calendar/feed'),
  rotateFeed: () => http.post<{ url: string; token: string }>('/creator-tools/calendar/feed/rotate'),
  earnings: (fy?: string) => http.get<Earnings>('/creator-tools/earnings', fy ? { fy } : {}),
  earningsExportPath: (fy: string, format: 'csv' | 'pdf') => `/creator-tools/earnings/export?fy=${e(fy)}&format=${format}`,
  bio: () => http.get<BioSettings>('/creator-tools/bio'),
  addLink: (body: { title: string; url: string }) => http.post<BioLink>('/creator-tools/bio/links', body),
  updateLink: (id: string, body: { title?: string; url?: string; active?: boolean }) => http.patch<BioLink>(`/creator-tools/bio/links/${e(id)}`, body),
  deleteLink: (id: string) => http.del<void>(`/creator-tools/bio/links/${e(id)}`),
  reorderLinks: (ids: string[]) => http.put<{ links: BioLink[] }>('/creator-tools/bio/links/order', { ids }),
  setTheme: (theme: string) => http.put<{ theme: string }>('/creator-tools/bio/theme', { theme }),
  bioAnalytics: (days = 30) => http.get<BioAnalytics>('/creator-tools/bio/analytics', { days }),
  publicBio: (handle: string) => http.get<PublicBio>(`/creator-tools/public/bio/${e(handle)}`),
  clickLink: (id: string) => http.post<void>(`/creator-tools/public/bio/links/${e(id)}/click`),
  flair: (ids: string[]) => http.get<{ items: Record<string, Flair> }>('/creator-tools/flair', { ids: ids.join(',') }),
};
