import { http, requestRaw } from '../http';
import { downloadUrl } from './common';

const e = encodeURIComponent;

export interface TemplateBrief {
  title: string;
  type: 'paid' | 'barter';
  contentType: string;
  guidelines: string;
  budgetPaise: number | null;
  productValuePaise: number | null;
  slots: number;
  deliverables: { label: string; contentType: string | null; quantity: number | null }[];
  criteria: { categoryKey: string | null; minFollowers: number | null; minEngagement: number | null; anyLocation: boolean; tiers: string[]; languages: string[]; locations: string[] };
}

export interface CampaignTemplate {
  id: string;
  name: string;
  description: string;
  categoryKey: string | null;
  starter: boolean;
  usageCount: number;
  createdAt: string;
  brief: TemplateBrief;
}

export type RoiRange = '30d' | '90d' | '12m';

export interface RoiTotals {
  spendPaise: number;
  reach: number;
  impressions: number;
  engagement: number;
  posts: number;
  creators: number;
  cpePaise: number | null;
  cpmReachPaise: number | null;
  engagementRate: number;
}

export interface RoiPoint { date: string; spendPaise: number; reach: number; impressions: number; engagement: number }
export interface RoiCreator { creatorId: string; name: string; handle: string; avatarUrl: string | null; posts: number; reach: number; engagement: number; spendPaise: number; cpePaise: number | null }
export interface RoiContent { trackedPostId: string; url: string; platform: string; creatorName: string; reach: number; impressions: number; engagement: number; engagementRate: number }
export interface RoiBenchmark {
  categoryKey: string;
  sampleBrands: number;
  available: boolean;
  engagementRate: number | null;
  cpePaise: number | null;
  cpmReachPaise: number | null;
  delta: { engagementRate: number | null; cpePaise: number | null; cpmReachPaise: number | null };
}

export interface BrandRoi {
  range: RoiRange;
  totals: RoiTotals;
  timeline: RoiPoint[];
  campaigns: { id: string; title: string; status: string; totals: RoiTotals }[];
  topCreators: RoiCreator[];
  topContent: RoiContent[];
  benchmark: RoiBenchmark;
}

export interface CampaignRoi {
  campaign: { id: string; title: string; status: string; categoryKey: string };
  totals: RoiTotals;
  timeline: RoiPoint[];
  topCreators: RoiCreator[];
  topContent: RoiContent[];
  benchmark: RoiBenchmark;
}

export interface AgencyBrand {
  brandId: string;
  name: string;
  logoUrl: string | null;
  categoryKey: string;
  role: string;
  active: boolean;
  agency: { agencyName: string; permissions: string[] } | null;
  stats: { activeCampaigns: number; spend30dPaise: number; reach30d: number };
}

export interface AgencyGrant { id: string; email: string; agencyName: string; permissions: string[]; userId: string | null; name: string | null; joined: boolean; createdAt: string }
export interface AgencyInviteInput { email: string; agencyName: string; role: 'campaign_manager' | 'analyst'; permissions: string[] }

export const brandToolsApi = {
  templates: (scope: 'mine' | 'starter', category?: string) => http.get<{ items: CampaignTemplate[]; categories: string[] }>('/brand/templates', { scope, category }),
  saveTemplate: (b: { campaignId: string; name: string; description?: string }) => http.post<CampaignTemplate>('/brand/templates', b),
  deleteTemplate: (id: string) => http.del<void>(`/brand/templates/${e(id)}`),
  useTemplate: (id: string, b: { title?: string; deadline?: string } = {}) => http.post<{ campaignId: string }>(`/brand/templates/${e(id)}/use`, b),
  duplicate: (campaignId: string) => http.post<{ campaignId: string }>(`/brand/campaigns/${e(campaignId)}/duplicate`, {}),
  roi: (range: RoiRange) => http.get<BrandRoi>('/brand/roi', { range }),
  campaignRoi: (id: string) => http.get<CampaignRoi>(`/brand/roi/campaigns/${e(id)}`),
  exportRoi: async (b: { format: 'csv' | 'pdf'; campaignId?: string; range?: RoiRange }) => {
    const res = await requestRaw('/brand/roi/export', { method: 'POST', body: b, headers: { Accept: '*/*' } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    downloadUrl(url, `velvet-roi.${b.format}`);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  myBrands: () => http.get<{ items: AgencyBrand[] }>('/brand/agency/brands'),
  grants: () => http.get<{ items: AgencyGrant[]; permissionOptions: string[] }>('/brand/agency/grants'),
  inviteAgency: (b: AgencyInviteInput) => http.post<AgencyGrant>('/brand/agency/invites', b),
  patchGrant: (id: string, permissions: string[]) => http.patch<AgencyGrant>(`/brand/agency/grants/${e(id)}`, { permissions }),
  revokeGrant: (id: string) => http.del<void>(`/brand/agency/grants/${e(id)}`),
};
