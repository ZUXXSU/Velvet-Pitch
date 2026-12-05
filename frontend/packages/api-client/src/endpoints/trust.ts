import { http } from '../http';
import type {
  BranchRequest,
  BrandPageAdmin,
  BrandReviewInput,
  CreatorReviewInput,
  CursorList,
  EnforcementAction,
  EnforcementActionKind,
  EnforcementStatus,
  EnforcementTarget,
  ListResponse,
  MyReport,
  PageSocials,
  PageSummary,
  FeedItem,
  ReportAdmin,
  ReportInput,
  ReportResolution,
  ReportTarget,
  Review,
  ReviewState,
  VerificationCandidate,
  VerificationProgress,
} from '../types';

const id = (v: string) => encodeURIComponent(v);
type Cursor = { cursor?: string | null; limit?: number };

export const hierarchyApi = {
  branches: (slug: string, q: Cursor = {}) => http.get<CursorList<PageSummary>>(`/pages/${id(slug)}/branches`, { ...q }),
  branchCampaigns: (slug: string, q: Cursor = {}) => http.get<CursorList<FeedItem>>(`/pages/${id(slug)}/branch-campaigns`, { ...q }),
  requestBranch: (pageId: string, body: { masterPageId: string; message?: string }) =>
    http.post<BranchRequest>(`/brand/pages/${id(pageId)}/branch-requests`, body),
  myBranchRequests: () => http.get<{ data: BranchRequest[] }>('/brand/branch-requests'),
};

export const reportsApi = {
  create: (body: ReportInput) => http.post<{ id: string; status: 'open'; dueAt: string }>('/reports', body),
  mine: () => http.get<{ data: MyReport[] }>('/reports/mine'),
};

export const reviewsApi = {
  state: (side: 'creator' | 'brand', applicationId: string) => http.get<ReviewState>(`/${side}/applications/${id(applicationId)}/review`),
  submitCreator: (applicationId: string, body: CreatorReviewInput) => http.post<Review>(`/creator/applications/${id(applicationId)}/review`, body),
  submitBrand: (applicationId: string, body: BrandReviewInput) => http.post<Review>(`/brand/applications/${id(applicationId)}/review`, body),
  reply: (reviewId: string, text: string) => http.post<Review>(`/reviews/${id(reviewId)}/reply`, { text }),
  forPage: (slug: string, q: Cursor = {}) => http.get<CursorList<Review>>(`/pages/${id(slug)}/reviews`, { ...q }),
  forCreator: (creatorId: string, q: Cursor = {}) => http.get<CursorList<Review>>(`/creators/${id(creatorId)}/reviews`, { ...q }),
};

export const verificationApi = {
  progress: (side: 'creator' | 'brand') => http.get<VerificationProgress>(`/${side}/verification/progress`),
  evaluate: (side: 'creator' | 'brand') => http.post<VerificationProgress>(`/${side}/verification/evaluate`),
};

export const enforcementApi = {
  mine: () => http.get<{ data: EnforcementAction[] }>('/enforcement/mine'),
  appeal: (actionId: string, text: string) => http.post<EnforcementAction>(`/enforcement/${id(actionId)}/appeal`, { text }),
};

export interface AdminPageInput {
  name: string;
  slug?: string;
  categoryKey: string;
  bio?: string;
  website?: string;
  socials?: PageSocials;
}

export const adminTrustApi = {
  branchRequests: (q: { status?: string } = {}) => http.get<ListResponse<BranchRequest>>('/admin/branch-requests', { ...q }),
  decideBranch: (reqId: string, decision: 'approve' | 'reject', reason?: string) =>
    http.post<BranchRequest>(`/admin/branch-requests/${id(reqId)}/${decision}`, reason ? { reason } : {}),
  pages: (q: { kind?: string; status?: string; q?: string; page?: number; pageSize?: number } = {}) =>
    http.get<ListResponse<BrandPageAdmin>>('/admin/pages', { ...q }),
  createMaster: (body: AdminPageInput) => http.post<BrandPageAdmin>('/admin/pages', body),
  updatePage: (pageId: string, body: Partial<AdminPageInput> & { verified?: boolean }) => http.patch<BrandPageAdmin>(`/admin/pages/${id(pageId)}`, body),
  enforce: (body: { targetType: EnforcementTarget; targetId: string; action: EnforcementActionKind; reason: string; appealable?: boolean }) =>
    http.post<EnforcementAction>('/admin/enforcement', body),
  enforcement: (q: { status?: EnforcementStatus; targetType?: EnforcementTarget; page?: number; pageSize?: number } = {}) =>
    http.get<ListResponse<EnforcementAction>>('/admin/enforcement', { ...q }),
  approveEnforcement: (actionId: string) => http.post<EnforcementAction>(`/admin/enforcement/${id(actionId)}/approve`),
  cancelEnforcement: (actionId: string, reason: string) => http.post<EnforcementAction>(`/admin/enforcement/${id(actionId)}/cancel`, { reason }),
  decideAppeal: (actionId: string, decision: 'uphold' | 'overturn', reason: string) =>
    http.post<EnforcementAction>(`/admin/enforcement/${id(actionId)}/appeal/${decision}`, { reason }),
  reports: (q: { status?: 'open' | 'resolved'; targetType?: ReportTarget; reason?: string; assignee?: string; overdue?: boolean; page?: number; pageSize?: number } = {}) =>
    http.get<ListResponse<ReportAdmin>>('/admin/reports', { ...q }),
  assignReport: (reportId: string, adminId?: string) => http.post<ReportAdmin>(`/admin/reports/${id(reportId)}/assign`, adminId ? { adminId } : {}),
  resolveReport: (reportId: string, body: { action: ReportResolution; note: string }) => http.post<ReportAdmin>(`/admin/reports/${id(reportId)}/resolve`, body),
  removeReview: (reviewId: string, reason: string) => http.del<{ removed: true }>(`/admin/reviews/${id(reviewId)}`, { body: { reason } }),
  candidates: (q: { status?: string; subjectType?: string } = {}) => http.get<ListResponse<VerificationCandidate>>('/admin/verification/candidates', { ...q }),
  decideCandidate: (candId: string, decision: 'approve' | 'reject', reason?: string) =>
    http.post<VerificationCandidate>(`/admin/verification/candidates/${id(candId)}/${decision}`, reason ? { reason } : {}),
  thresholds: () => http.get<Record<string, Record<string, number | boolean>>>('/admin/verification/thresholds'),
  updateThresholds: (body: Record<string, Record<string, number | boolean>>) => http.put<Record<string, Record<string, number | boolean>>>('/admin/verification/thresholds', body),
  runVerification: () => http.post<{ jobId: string }>('/admin/verification/run'),
};
