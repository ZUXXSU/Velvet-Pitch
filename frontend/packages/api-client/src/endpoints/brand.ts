import { http } from '../http';
import type {
  Application,
  ApplicationDecision,
  ApplicationStatus,
  BillingSummary,
  BlockedCreator,
  BrandCampaignRequest,
  BrandDashboard,
  BrandProfile,
  BrandProfileUpdate,
  BrandRole,
  BrandSettings,
  BrandSettingsUpdate,
  BulkDecisionResult,
  Campaign,
  CampaignInput,
  CampaignPost,
  CampaignReport,
  CampaignStatus,
  CheckoutOrder,
  DelegationRules,
  InviteAcceptInput,
  InviteAcceptResult,
  Invoice,
  ListResponse,
  PageQuery,
  PaymentVerifyInput,
  PaymentVerifyResult,
  ReportRange,
  Team,
  TeamInvite,
  TeamMember,
} from '../types';

const id = (v: string) => encodeURIComponent(v);

export interface BrandCampaignQuery extends PageQuery {
  status?: CampaignStatus;
  q?: string;
}
export interface BrandApplicationQuery extends PageQuery {
  campaignId?: string;
  status?: ApplicationStatus;
  q?: string;
}

export const brandApi = {
  profile: () => http.get<BrandProfile>('/brand/profile'),
  updateProfile: (body: BrandProfileUpdate) => http.patch<BrandProfile>('/brand/profile', body),

  campaigns: (q: BrandCampaignQuery = {}) => http.get<ListResponse<Campaign>>('/brand/campaigns', { ...q }),
  campaign: (campaignId: string) => http.get<Campaign>(`/brand/campaigns/${id(campaignId)}`),
  createCampaign: (body: CampaignInput) => http.post<Campaign>('/brand/campaigns', body),
  updateCampaign: (campaignId: string, body: Partial<CampaignInput>) => http.patch<Campaign>(`/brand/campaigns/${id(campaignId)}`, body),
  campaignAction: (campaignId: string, action: 'publish' | 'pause' | 'resume' | 'close') =>
    http.post<Campaign>(`/brand/campaigns/${id(campaignId)}/${action}`),
  delegation: (campaignId: string) => http.get<DelegationRules>(`/brand/campaigns/${id(campaignId)}/delegation`),
  updateDelegation: (campaignId: string, body: DelegationRules) =>
    http.put<DelegationRules>(`/brand/campaigns/${id(campaignId)}/delegation`, body),
  campaignPosts: (campaignId: string, q: Omit<PageQuery, 'sort'> = {}) =>
    http.get<ListResponse<CampaignPost>>(`/brand/campaigns/${id(campaignId)}/posts`, { page: q.page, pageSize: q.pageSize }),
  campaignRequests: () => http.get<BrandCampaignRequest[]>('/brand/campaign-requests'),
  requestCampaign: (brief: string) => http.post<BrandCampaignRequest>('/brand/campaign-requests', { brief }),

  applications: (q: BrandApplicationQuery = {}) => http.get<ListResponse<Application>>('/brand/applications', { ...q }),
  application: (applicationId: string) => http.get<Application>(`/brand/applications/${id(applicationId)}`),
  decide: (applicationId: string, action: ApplicationDecision, reason?: string) =>
    http.post<Application>(`/brand/applications/${id(applicationId)}/${action}`, reason ? { reason } : {}),
  bulkDecide: (ids: string[], action: ApplicationDecision, reason?: string) =>
    http.post<BulkDecisionResult>('/brand/applications/bulk', reason ? { ids, action, reason } : { ids, action }),

  dashboard: (range: ReportRange = '7d') => http.get<BrandDashboard>('/brand/reports/dashboard', { range }),
  campaignReports: (q: PageQuery & { range?: ReportRange } = {}) =>
    http.get<ListResponse<CampaignReport>>('/brand/reports/campaigns', { range: q.range, page: q.page, pageSize: q.pageSize, sort: q.sort }),

  team: () => http.get<Team>('/brand/team'),
  invite: (invites: { email: string; role: BrandRole }[]) => http.post<TeamInvite[]>('/brand/team/invites', invites),
  resendInvite: (inviteId: string) => http.post<TeamInvite>(`/brand/team/invites/${id(inviteId)}/resend`),
  revokeInvite: (inviteId: string) => http.del<{ ok: true }>(`/brand/team/invites/${id(inviteId)}`),
  updateMember: (memberId: string, body: { role: BrandRole }) => http.patch<TeamMember>(`/brand/team/${id(memberId)}`, body),
  removeMember: (memberId: string) => http.del<{ ok: true }>(`/brand/team/${id(memberId)}`),
  acceptInvite: (body: InviteAcceptInput) => http.post<InviteAcceptResult>('/brand/invites/accept', body),

  billingSummary: () => http.get<BillingSummary>('/brand/billing/summary'),
  invoices: (q: PageQuery & { status?: string; campaignId?: string } = {}) => http.get<ListResponse<Invoice>>('/brand/invoices', { ...q }),
  payInvoice: (invoiceId: string) => http.post<CheckoutOrder>(`/brand/invoices/${id(invoiceId)}/pay`),
  verifyPayment: (body: PaymentVerifyInput) => http.post<PaymentVerifyResult>('/brand/payments/verify', body),

  settings: () => http.get<BrandSettings>('/brand/settings'),
  updateSettings: (body: BrandSettingsUpdate) => http.put<BrandSettings>('/brand/settings', body),
  blockedCreators: () => http.get<BlockedCreator[]>('/brand/blocked-creators'),
  blockCreator: (creatorId: string, reason?: string) =>
    http.post<BlockedCreator[]>('/brand/blocked-creators', reason ? { creatorId, reason } : { creatorId }),
  unblockCreator: (creatorId: string) => http.del<{ ok: true }>(`/brand/blocked-creators/${id(creatorId)}`),
};
