import { http } from '../http';
import type {
  Application,
  ApplicationStatus,
  ApplyResult,
  Campaign,
  CreatorCampaignQuery,
  CreatorCredits,
  CreatorDashboard,
  CreatorHashtags,
  CreatorPayouts,
  CreatorProfile,
  CreatorProfileUpdate,
  CreatorSettings,
  CreatorSettingsUpdate,
  JobRef,
  ListResponse,
  PageQuery,
  PageSummary,
  PortfolioItem,
  PortfolioItemInput,
  PostMetrics,
  RateCardInput,
  SocialAccount,
  SocialPlatform,
} from '../types';

const id = (v: string) => encodeURIComponent(v);

export const creatorApi = {
  profile: () => http.get<CreatorProfile>('/creator/profile'),
  updateProfile: (body: CreatorProfileUpdate) => http.patch<CreatorProfile>('/creator/profile', body),
  settings: () => http.get<CreatorSettings>('/creator/settings'),
  updateSettings: (body: CreatorSettingsUpdate) => http.put<CreatorSettings>('/creator/settings', body),
  dashboard: () => http.get<CreatorDashboard>('/creator/dashboard'),
  credits: () => http.get<CreatorCredits>('/creator/credits'),
  payouts: () => http.get<CreatorPayouts>('/creator/payouts'),
  hashtags: () => http.get<CreatorHashtags>('/creator/hashtags'),
  following: (q: PageQuery = {}) => http.get<ListResponse<PageSummary>>('/creator/following', { page: q.page, pageSize: q.pageSize }),

  campaigns: (q: CreatorCampaignQuery = {}) => http.get<ListResponse<Campaign>>('/campaigns', { ...q }),
  campaign: (campaignId: string) => http.get<Campaign>(`/campaigns/${id(campaignId)}`),
  apply: (campaignId: string, note?: string) => http.post<ApplyResult>(`/campaigns/${id(campaignId)}/apply`, note ? { note } : {}),

  applications: (q: PageQuery & { status?: ApplicationStatus } = {}) => http.get<ListResponse<Application>>('/creator/applications', { ...q }),
  application: (applicationId: string) => http.get<Application>(`/creator/applications/${id(applicationId)}`),
  withdraw: (applicationId: string) => http.post<Application>(`/creator/applications/${id(applicationId)}/withdraw`),
  submit: (applicationId: string, body: { url: string; caption?: string }) =>
    http.post<Application>(`/creator/applications/${id(applicationId)}/submissions`, body),
  metrics: (applicationId: string) => http.get<PostMetrics | null>(`/creator/applications/${id(applicationId)}/metrics`),

  socials: () => http.get<SocialAccount[]>('/creator/socials'),
  connectSocial: (platform: SocialPlatform) => http.post<{ authUrl: string }>(`/creator/socials/${id(platform)}/connect`),
  disconnectSocial: (platform: SocialPlatform) => http.del<unknown>(`/creator/socials/${id(platform)}`),

  portfolio: () => http.get<PortfolioItem[]>('/creator/portfolio'),
  addPortfolio: (body: PortfolioItemInput) => http.post<PortfolioItem>('/creator/portfolio', body),
  updatePortfolio: (itemId: string, body: Partial<PortfolioItemInput>) => http.patch<PortfolioItem>(`/creator/portfolio/${id(itemId)}`, body),
  deletePortfolio: (itemId: string) => http.del<unknown>(`/creator/portfolio/${id(itemId)}`),

  rateCard: (body: RateCardInput) => http.post<JobRef>('/creator/rate-cards', body),
};
