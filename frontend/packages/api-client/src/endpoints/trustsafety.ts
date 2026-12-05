import { http } from '../http';
import type { CheckoutOrder } from '../types';

const id = (v: string) => encodeURIComponent(v);
const qs = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export type AudienceBand = 'high' | 'medium' | 'low';
export type AudienceFlagSeverity = 'low' | 'medium' | 'high';
export type AudienceReviewStatus = 'none' | 'pending' | 'cleared' | 'confirmed';
export interface AudienceFlag {
  key: string;
  label: string;
  severity: AudienceFlagSeverity;
}
export interface AudienceQuality {
  creatorId: string;
  score: number;
  band: AudienceBand;
  flags: AudienceFlag[];
  signals: Record<string, unknown>;
  computedAt: string;
}
export interface AdminAudienceQuality extends AudienceQuality {
  reviewStatus: AudienceReviewStatus;
  reviewNote: string | null;
  creatorName: string;
  handle: string | null;
  followers: number;
  tier: string | null;
}
export interface TrustPageMeta {
  page: number;
  pageSize: number;
  total: number;
}

export type EscrowStatus = 'awaiting_funding' | 'funded' | 'disputed' | 'resolving' | 'released' | 'refunded' | 'split' | 'cancelled';
export interface EscrowDispute {
  id: string;
  raisedBy: string;
  reason: string;
  details: string | null;
  status: string;
  resolution: string | null;
  creatorSharePaise: number | null;
  note: string | null;
  createdAt: string;
  resolvedAt: string | null;
}
export interface EscrowTimelineEvent {
  kind: string;
  label: string;
  actorType: string;
  note: string | null;
  amountPaise: number | null;
  at: string;
}
export interface Escrow {
  id: string;
  applicationId: string;
  campaignId: string;
  campaignTitle: string;
  creatorId: string;
  creatorName: string;
  creatorHandle: string | null;
  creatorAvatarUrl: string | null;
  brandName: string;
  brandLogoUrl: string | null;
  amountPaise: number;
  releasedPaise: number;
  refundedPaise: number;
  status: EscrowStatus;
  fundedAt: string | null;
  approvedAt: string | null;
  autoReleaseAt: string | null;
  releasedAt: string | null;
  payoutId: string | null;
  createdAt: string;
  dispute: EscrowDispute | null;
  timeline: EscrowTimelineEvent[];
}
export interface EscrowFundResult {
  escrow: Escrow;
  checkout: CheckoutOrder;
}
export interface CampaignProtection {
  protected: boolean;
  funded: number;
  total: number;
}
export interface EscrowDisputeInput {
  reason: string;
  details?: string;
}
export interface EscrowResolveInput {
  resolution: 'refund' | 'release' | 'split';
  creatorSharePaise?: number;
  note: string;
}

export type BrandDocumentType = 'gst_certificate' | 'cin' | 'trade';
export type BrandVerificationStatus = 'pending' | 'auto_approved' | 'approved' | 'rejected';
export interface BrandVerification {
  id: string;
  brandId: string;
  gstin: string;
  cin: string | null;
  legalName: string | null;
  documents: { index: number; type: BrandDocumentType; name: string }[];
  checks: Record<string, unknown> | null;
  provider: Record<string, unknown> | null;
  status: BrandVerificationStatus;
  reason: string | null;
  createdAt: string;
  decidedAt: string | null;
}
export interface AdminBrandVerification extends BrandVerification {
  brandName: string;
  brandLogoUrl: string | null;
  brandVerified: boolean;
}
export interface BrandVerificationState {
  latest: BrandVerification | null;
  verified: boolean;
  verifiedAt: string | null;
  gstin: string | null;
  legalName: string | null;
}
export interface BrandVerificationInput {
  gstin: string;
  cin?: string;
  legalName?: string;
  documents: { type: BrandDocumentType; key: string; name: string }[];
}
export interface GstinCheck {
  valid: boolean;
  formatOk: boolean;
  checksumOk: boolean;
  stateOk: boolean;
  stateCode: string | null;
  pan: string | null;
  reason?: string;
}

export const trustSafetyApi = {
  brandAudience: (creatorId: string) => http.get<AudienceQuality>(`/brand/creators/${id(creatorId)}/audience-quality`),
  myAudience: () => http.get<AudienceQuality>('/creator/audience-quality'),
  fundEscrow: (applicationId: string, body: { amountPaise?: number; idempotencyKey: string }) => http.post<EscrowFundResult>(`/brand/applications/${id(applicationId)}/escrow/fund`, body),
  applicationEscrow: (applicationId: string) => http.get<{ escrow: Escrow | null }>(`/brand/applications/${id(applicationId)}/escrow`),
  brandEscrows: (campaignId?: string) => http.get<{ data: Escrow[] }>(`/brand/escrow${qs({ campaignId })}`),
  brandEscrow: (escrowId: string) => http.get<Escrow>(`/brand/escrow/${id(escrowId)}`),
  verifyEscrow: (escrowId: string, body: { orderId: string; paymentId?: string; signature?: string }) => http.post<Escrow>(`/brand/escrow/${id(escrowId)}/verify`, body),
  releaseEscrow: (escrowId: string) => http.post<Escrow>(`/brand/escrow/${id(escrowId)}/release`),
  brandDispute: (escrowId: string, body: EscrowDisputeInput) => http.post<Escrow>(`/brand/escrow/${id(escrowId)}/dispute`, body),
  campaignProtection: (campaignId: string) => http.get<CampaignProtection>(`/brand/campaigns/${id(campaignId)}/protection`),
  creatorEscrows: () => http.get<{ data: Escrow[] }>('/creator/escrow'),
  creatorEscrow: (escrowId: string) => http.get<Escrow>(`/creator/escrow/${id(escrowId)}`),
  creatorDispute: (escrowId: string, body: EscrowDisputeInput) => http.post<Escrow>(`/creator/escrow/${id(escrowId)}/dispute`, body),
  verificationStatus: () => http.get<BrandVerificationState>('/brand/trust-verification'),
  submitVerification: (body: BrandVerificationInput) => http.post<BrandVerification>('/brand/trust-verification', body),
  checkGstin: (gstin: string) => http.post<GstinCheck>('/brand/trust-verification/check-gstin', { gstin }),
};

export const adminTrustSafetyApi = {
  audience: (q: { status?: AudienceReviewStatus | 'all'; page?: number }) => http.get<{ data: AdminAudienceQuality[]; meta: TrustPageMeta }>(`/admin/trust/audience${qs(q)}`),
  reviewAudience: (creatorId: string, body: { decision: 'cleared' | 'confirmed'; note?: string }) => http.post<AudienceQuality & { reviewStatus: AudienceReviewStatus }>(`/admin/trust/audience/${id(creatorId)}/review`, body),
  recomputeAudience: (creatorId: string) => http.post<AudienceQuality>(`/admin/trust/audience/${id(creatorId)}/recompute`),
  escrows: (q: { status?: EscrowStatus; page?: number }) => http.get<{ data: Escrow[]; meta: TrustPageMeta }>(`/admin/escrow${qs(q)}`),
  escrow: (escrowId: string) => http.get<Escrow>(`/admin/escrow/${id(escrowId)}`),
  resolveEscrow: (escrowId: string, body: EscrowResolveInput) => http.post<Escrow>(`/admin/escrow/${id(escrowId)}/resolve`, body),
  verifications: (q: { status?: BrandVerificationStatus; page?: number }) => http.get<{ data: AdminBrandVerification[]; meta: TrustPageMeta }>(`/admin/trust/verifications${qs(q)}`),
  decideVerification: (requestId: string, decision: 'approve' | 'reject', reason?: string) => http.post<BrandVerification>(`/admin/trust/verifications/${id(requestId)}/${decision}`, { reason }),
  documentUrl: (requestId: string, index: number) => http.get<{ url: string }>(`/admin/trust/verifications/${id(requestId)}/documents/${index}`),
};
