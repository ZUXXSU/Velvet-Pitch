import { http } from '../http';
import type {
  AdminBrand,
  AdminOverview,
  AdminReportsOverview,
  AdminPermission,
  AdminRole,
  AdminStaff,
  Application,
  ApplicationDecision,
  ApplicationStatus,
  AuditEntry,
  Campaign,
  CampaignInput,
  CampaignRequest,
  BrandCampaignRequestStatus,
  CreatorAdmin,
  Discrepancy,
  DsrRequest,
  FeeRulesUpdate,
  FeeRulesView,
  IntegrationCapability,
  IntegrationSetting,
  IntegrationTestResult,
  IntegrationUpdate,
  KycDocType,
  KycOverview,
  KycQueueItem,
  ListResponse,
  ModerationItem,
  PageQuery,
  Payout,
  PayoutBatch,
  PayoutStatus,
  TrustBreakdown,
} from '../types';
import type { Query } from '../http';
import type { AdminBrandOnboardInput } from './admin-extra';

const id = (v: string) => encodeURIComponent(v);

const unwrapList = <T>(v: T[] | { data: T[] }): T[] => (Array.isArray(v) ? v : v.data);

export interface AdminCreatorQuery extends PageQuery {
  q?: string;
  tier?: string[];
  language?: string[];
  state?: string;
  city?: string;
  cityTier?: string[];
  category?: string[];
  minEngagement?: number;
  maxEngagement?: number;
  minAvgViews?: number;
  maxAvgViews?: number;
  rateMin?: number;
  rateMax?: number;
  minTrust?: number;
  premium?: boolean;
  kycStatus?: string;
}

interface ExecutionColumn {
  stage: ApplicationStatus;
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  meta: { page: number; pageSize: number; total: number };
  items: Application[];
}

interface KycQueueRow {
  creatorId: string;
  name: string;
  handle?: string;
  avatarUrl?: string;
  overallStatus: KycQueueItem['overallStatus'];
  submittedAt?: string;
}

interface IntegrationTestResponse {
  capability: IntegrationCapability;
  mode: 'test' | 'live';
  results: { key: IntegrationTestResult['provider']; configured: boolean; healthy: boolean; latencyMs?: number; error?: string }[];
}

type Links<K extends string> = Record<K, string | null>;
export interface AdminSiteInfo {
  about: { name: string; tagline: string; description: string };
  apps: Links<'iosUrl' | 'androidUrl' | 'webUrl'>;
  legal: Links<'privacyUrl' | 'termsUrl' | 'licenseUrl' | 'agreementUrl' | 'refundUrl' | 'cookiesUrl'>;
  socials: Links<'facebook' | 'instagram' | 'linkedin' | 'x' | 'youtube' | 'threads' | 'whatsapp' | 'telegram' | 'discord' | 'github'>;
  contact: Links<'email' | 'phone' | 'address' | 'supportUrl'>;
  maker: Links<'name' | 'role' | 'portfolioUrl' | 'note'>;
}
export type AdminSiteInfoUpdate = { [G in keyof AdminSiteInfo]?: Partial<AdminSiteInfo[G]> };

function creatorQuery(q: AdminCreatorQuery): Query {
  const { tier, language, cityTier, category, ...rest } = q;
  return { ...rest, 'tier[]': tier, 'language[]': language, 'cityTier[]': cityTier, 'category[]': category };
}

export const adminApi = {
  overview: () => http.get<AdminOverview>('/admin/overview'),
  reportsOverview: (q: Query = {}) => http.get<AdminReportsOverview>('/admin/reports/overview', q),

  creators: (q: AdminCreatorQuery = {}) => http.get<ListResponse<CreatorAdmin>>('/admin/creators', creatorQuery(q)),
  creator: (creatorId: string) => http.get<CreatorAdmin>(`/admin/creators/${id(creatorId)}`),
  updateCreator: (creatorId: string, body: Partial<CreatorAdmin>) => http.patch<CreatorAdmin>(`/admin/creators/${id(creatorId)}`, body),
  revealContact: (creatorId: string, reasonCode: string) =>
    http.post<{ email: string; whatsapp: string }>(`/admin/creators/${id(creatorId)}/reveal-contact`, { reasonCode }),
  creatorTrust: (creatorId: string) => http.get<TrustBreakdown>(`/admin/creators/${id(creatorId)}/trust`),
  overrideTrust: (creatorId: string, body: { score: number; reason: string }) =>
    http.post<TrustBreakdown>(`/admin/creators/${id(creatorId)}/trust/override`, body),

  brands: (q: PageQuery & { q?: string; verified?: boolean } = {}) => http.get<ListResponse<AdminBrand>>('/admin/brands', { ...q }),
  createBrand: (body: AdminBrandOnboardInput) => http.post<AdminBrand>('/admin/brands', body),
  brand: (brandId: string) => http.get<AdminBrand>(`/admin/brands/${id(brandId)}`),
  updateBrand: (brandId: string, body: Partial<AdminBrand>) => http.patch<AdminBrand>(`/admin/brands/${id(brandId)}`, body),
  verifyBrand: (brandId: string) => http.post<AdminBrand>(`/admin/brands/${id(brandId)}/verify`),

  campaigns: (q: PageQuery & { q?: string; status?: string; brandId?: string } = {}) =>
    http.get<ListResponse<Campaign>>('/admin/campaigns', { ...q }),
  createCampaign: (body: CampaignInput & { brandId: string }) => http.post<Campaign>('/admin/campaigns', body),
  campaign: (campaignId: string) => http.get<Campaign>(`/admin/campaigns/${id(campaignId)}`),
  updateCampaign: (campaignId: string, body: Partial<CampaignInput> & { status?: string }) =>
    http.patch<Campaign>(`/admin/campaigns/${id(campaignId)}`, body),
  campaignRequests: (q: PageQuery & { status?: BrandCampaignRequestStatus } = {}) =>
    http.get<ListResponse<CampaignRequest>>('/admin/campaign-requests', { ...q }),
  updateCampaignRequest: (requestId: string, body: { status: BrandCampaignRequestStatus; campaignId?: string; note?: string }) =>
    http.patch<CampaignRequest>(`/admin/campaign-requests/${id(requestId)}`, body),

  approvals: (q: PageQuery & { campaignId?: string } = {}) => http.get<ListResponse<Application>>('/admin/approvals', { ...q }),
  decide: (applicationId: string, action: ApplicationDecision, reason?: string) =>
    http.post<Application>(`/admin/applications/${id(applicationId)}/${action}`, reason ? { reason } : {}),
  execution: async (q: PageQuery & { stage?: ApplicationStatus; campaignId?: string; brandId?: string } = {}): Promise<ListResponse<Application> & { hasMore: boolean }> => {
    const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 25));
    const page = Math.max(1, q.page ?? 1);
    const r = await http.get<{ stages: ExecutionColumn[] }>('/admin/execution', {
      stage: q.stage,
      campaignId: q.campaignId,
      brandId: q.brandId,
      page,
      pageSize,
    });
    const data = r.stages.flatMap((c) => c.items);
    const total = r.stages.reduce((n, c) => n + c.meta.total, 0);
    return { data, meta: { page, pageSize, total }, hasMore: r.stages.some((c) => c.hasMore) };
  },
  updateStage: (applicationId: string, body: { status: ApplicationStatus; note?: string }) =>
    http.patch<Application>(`/admin/applications/${id(applicationId)}/stage`, body),

  kycQueue: async (q: PageQuery & { status?: string } = {}): Promise<ListResponse<KycQueueItem>> => {
    const r = await http.get<ListResponse<KycQueueRow>>('/admin/kyc', { ...q });
    return {
      ...r,
      data: r.data.map((k) => ({ creatorId: k.creatorId, creatorName: k.name, overallStatus: k.overallStatus, submittedAt: k.submittedAt })),
    };
  },
  kyc: (creatorId: string) => http.get<KycOverview>(`/admin/kyc/${id(creatorId)}`),
  kycDocumentViewUrl: (creatorId: string, type: KycDocType) =>
    http.post<{ url: string; expiresAt: string }>(`/admin/kyc/${id(creatorId)}/documents/${type}/view-url`),
  kycDecide: (creatorId: string, action: 'approve' | 'reject', reason?: string) =>
    http.post<KycOverview>(`/admin/kyc/${id(creatorId)}/${action}`, reason ? { reason } : {}),

  payouts: (q: PageQuery & { status?: PayoutStatus } = {}) => http.get<ListResponse<Payout>>('/admin/payouts', { ...q }),
  payoutBatches: (q: PageQuery = {}) => http.get<ListResponse<PayoutBatch>>('/admin/payout-batches', { ...q }),
  createPayoutBatch: (body: { payoutIds?: string[]; dueBefore?: string; note?: string }) => http.post<PayoutBatch>('/admin/payout-batches', body),
  releasePayoutBatch: (batchId: string) => http.post<PayoutBatch>(`/admin/payout-batches/${id(batchId)}/release`),
  discrepancies: (q: PageQuery = {}) => http.get<ListResponse<Discrepancy>>('/admin/discrepancies', { ...q }),
  createDiscrepancy: (body: { applicationId: string; note?: string; creatorRatePaise?: number; declaredRatePaise?: number }) =>
    http.post<Discrepancy>('/admin/discrepancies', { ...body, note: body.note?.trim() || 'Rate discrepancy reported' }),
  resolveDiscrepancy: (discrepancyId: string, body: { creatorRatePaise: number; declaredRatePaise: number; note?: string }) =>
    http.post<Discrepancy>(`/admin/discrepancies/${id(discrepancyId)}/resolve`, body),
  waiveDiscrepancy: (discrepancyId: string, note?: string) =>
    http.post<Discrepancy>(`/admin/discrepancies/${id(discrepancyId)}/waive`, note ? { note } : {}),
  feeRules: (brandId?: string) => http.get<FeeRulesView>('/admin/fee-rules', brandId ? { brandId } : undefined),
  updateFeeRules: (body: FeeRulesUpdate) => http.put<FeeRulesView>('/admin/fee-rules', body),

  siteInfo: () => http.get<AdminSiteInfo>('/admin/site-info'),
  updateSiteInfo: (body: AdminSiteInfoUpdate) => http.put<AdminSiteInfo>('/admin/site-info', body),
  integrations: () => http.get<IntegrationSetting[]>('/admin/integrations'),
  updateIntegration: (capability: IntegrationCapability, body: IntegrationUpdate) =>
    http.put<IntegrationSetting>(`/admin/integrations/${capability}`, body),
  testIntegration: async (capability: IntegrationCapability): Promise<IntegrationTestResult[]> => {
    const r = await http.post<IntegrationTestResponse>(`/admin/integrations/${capability}/test`);
    const checkedAt = new Date().toISOString();
    return r.results
      .filter((x) => x.configured)
      .map((x) => ({ provider: x.key, healthy: x.healthy, latencyMs: x.latencyMs, message: x.error, checkedAt }));
  },

  permissions: () => http.get<AdminPermission[] | { data: AdminPermission[] }>('/admin/permissions').then(unwrapList),
  roles: () => http.get<AdminRole[] | { data: AdminRole[] }>('/admin/roles').then(unwrapList),
  createRole: (body: { name: string; description?: string; permissions: string[] }) => http.post<AdminRole>('/admin/roles', body),
  updateRole: (roleId: string, body: Partial<{ name: string; description: string; permissions: string[] }>) =>
    http.patch<AdminRole>(`/admin/roles/${id(roleId)}`, body),
  deleteRole: (roleId: string) => http.del<void>(`/admin/roles/${id(roleId)}`),
  staff: (q: PageQuery & { q?: string } = {}) => http.get<ListResponse<AdminStaff>>('/admin/staff', { ...q }),
  createStaff: (body: { email: string; name?: string; roleIds: string[]; title?: string; department?: string }) =>
    http.post<AdminStaff>('/admin/staff', body),
  updateStaff: (staffId: string, body: { roleIds: string[] }) => http.patch<AdminStaff>(`/admin/staff/${id(staffId)}`, body),

  audit: (q: PageQuery & { entityType?: string; entityId?: string; actorId?: string; from?: string; to?: string } = {}) =>
    http.get<ListResponse<AuditEntry>>('/admin/audit', { ...q }),
  moderation: (q: PageQuery & { status?: string } = {}) => http.get<ListResponse<ModerationItem>>('/admin/moderation', { ...q }),
  resolveModeration: (itemId: string, action: 'allow' | 'mask' | 'strike') =>
    http.post<ModerationItem>(`/admin/moderation/${id(itemId)}/resolve`, { action }),
  dsr: (q: PageQuery & { status?: string } = {}) => http.get<ListResponse<DsrRequest>>('/admin/dsr', { ...q }),
  completeDsr: (dsrId: string, body: { resolution?: string; reject?: boolean } = {}) =>
    http.post<DsrRequest>(`/admin/dsr/${id(dsrId)}/complete`, body),
};
