import { http } from '../http';
import type {
  AnalyticsRange,
  CreatorInvoiceDraft,
  CursorList,
  Invoice,
  JobRef,
  KycOverview,
  ListResponse,
  PageAnalytics,
  PublicCreatorProfile,
  Review,
  ShareLink,
} from '../types';

const id = (v: string) => encodeURIComponent(v);

export const publicCreatorApi = {
  profile: (handle: string) => http.get<PublicCreatorProfile>(`/creators/public/${id(handle.toLowerCase())}`),
  reviews: (handle: string, q: { cursor?: string | null; limit?: number } = {}) =>
    http.get<CursorList<Review>>(`/creators/public/${id(handle.toLowerCase())}/reviews`, { ...q }),
  share: (kind: 'page' | 'creator' | 'campaign' | 'post', key: string) => http.get<ShareLink>(`/share/${kind}/${id(key)}`),
};

export const kycApi = {
  overview: () => http.get<KycOverview>('/creator/kyc'),
  pan: (body: { pan: string; nameOnPan: string }) => http.put<KycOverview>('/creator/kyc/pan', body),
  aadhaar: () => http.post<{ redirectUrl: string }>('/creator/kyc/aadhaar/digilocker'),
  bank: (body: { holderName: string; accountNumber: string; ifsc: string }) => http.put<KycOverview>('/creator/kyc/bank', body),
  gst: (body: { gstin: string } | { skip: true }) => http.put<KycOverview>('/creator/kyc/gst', body),
  submit: () => http.post<KycOverview>('/creator/kyc/submit'),
  document: (type: string, key: string) => http.put<KycOverview>(`/creator/kyc/documents/${id(type)}`, { key }),
};

export const creatorInvoicesApi = {
  list: () => http.get<Invoice[] | ListResponse<Invoice>>('/creator/invoices'),
  create: (body: CreatorInvoiceDraft) => http.post<Invoice>('/creator/invoices', body),
  pdf: (invoiceId: string) => http.post<JobRef>(`/creator/invoices/${id(invoiceId)}/pdf`),
};

export const pageAnalyticsApi = {
  get: (pageId: string, range: AnalyticsRange) => http.get<PageAnalytics>(`/brand/pages/${id(pageId)}/analytics`, { range }),
};
