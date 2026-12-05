'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { paymentsApi } from '../endpoints/common';
import { qk } from '../keys';
import {
  adminTrustSafetyApi,
  trustSafetyApi,
  type AudienceReviewStatus,
  type BrandVerificationInput,
  type BrandVerificationStatus,
  type Escrow,
  type EscrowDisputeInput,
  type EscrowResolveInput,
  type EscrowStatus,
} from '../endpoints/trustsafety';
import { openProviderCheckout } from './payments';

const ts = ['trustsafety'] as const;

export function useBrandAudienceQuality(creatorId: string | null | undefined, enabled = true) {
  return useQuery({ queryKey: [...ts, 'audience', creatorId], queryFn: () => trustSafetyApi.brandAudience(creatorId as string), enabled: !!creatorId && enabled, retry: false });
}
export function useMyAudienceQuality() {
  return useQuery({ queryKey: [...ts, 'audience', 'me'], queryFn: trustSafetyApi.myAudience, retry: false });
}
export function useApplicationEscrow(applicationId: string | null | undefined) {
  return useQuery({ queryKey: [...ts, 'escrow', 'application', applicationId], queryFn: () => trustSafetyApi.applicationEscrow(applicationId as string), enabled: !!applicationId, retry: false });
}
export function useBrandEscrows(campaignId?: string) {
  return useQuery({ queryKey: [...ts, 'escrow', 'brand', campaignId ?? 'all'], queryFn: () => trustSafetyApi.brandEscrows(campaignId) });
}
export function useBrandEscrow(escrowId: string | null | undefined) {
  return useQuery({ queryKey: [...ts, 'escrow', 'detail', escrowId], queryFn: () => trustSafetyApi.brandEscrow(escrowId as string), enabled: !!escrowId });
}
export function useCampaignProtection(campaignId: string | null | undefined) {
  return useQuery({ queryKey: [...ts, 'protection', campaignId], queryFn: () => trustSafetyApi.campaignProtection(campaignId as string), enabled: !!campaignId, retry: false });
}
export function useCreatorEscrows() {
  return useQuery({ queryKey: [...ts, 'escrow', 'creator'], queryFn: trustSafetyApi.creatorEscrows });
}
export function useCreatorEscrow(escrowId: string | null | undefined) {
  return useQuery({ queryKey: [...ts, 'escrow', 'creator', escrowId], queryFn: () => trustSafetyApi.creatorEscrow(escrowId as string), enabled: !!escrowId });
}

export function useFundEscrow() {
  const qc = useQueryClient();
  return useMutation<Escrow, Error, { applicationId: string; amountPaise?: number; description?: string }>({
    mutationFn: async ({ applicationId, amountPaise, description }) => {
      const idempotencyKey = `esc-${applicationId}-${Date.now().toString(36)}`;
      const [r, config] = await Promise.all([
        trustSafetyApi.fundEscrow(applicationId, { amountPaise, idempotencyKey }),
        qc.fetchQuery({ queryKey: qk.paymentsConfig, queryFn: paymentsApi.config, staleTime: 5 * 60_000 }).catch(() => undefined),
      ]);
      const res = await openProviderCheckout(r.checkout, description ?? `Escrow: ${r.escrow.campaignTitle}`, config);
      return trustSafetyApi.verifyEscrow(r.escrow.id, { orderId: r.checkout.orderId, paymentId: res.paymentId, signature: res.signature });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ts }),
  });
}
export function useReleaseEscrow() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (escrowId: string) => trustSafetyApi.releaseEscrow(escrowId), onSettled: () => qc.invalidateQueries({ queryKey: ts }) });
}
export function useEscrowDispute(side: 'brand' | 'creator') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ escrowId, ...body }: EscrowDisputeInput & { escrowId: string }) => (side === 'brand' ? trustSafetyApi.brandDispute(escrowId, body) : trustSafetyApi.creatorDispute(escrowId, body)),
    onSettled: () => qc.invalidateQueries({ queryKey: ts }),
  });
}

export function useBrandVerificationStatus() {
  return useQuery({ queryKey: [...ts, 'verification'], queryFn: trustSafetyApi.verificationStatus });
}
export function useSubmitBrandVerification() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: BrandVerificationInput) => trustSafetyApi.submitVerification(body), onSettled: () => qc.invalidateQueries({ queryKey: [...ts, 'verification'] }) });
}
export function useCheckGstin(gstin: string) {
  const g = gstin.trim().toUpperCase();
  return useQuery({ queryKey: [...ts, 'gstin', g], queryFn: () => trustSafetyApi.checkGstin(g), enabled: g.length === 15, staleTime: Infinity, retry: false });
}

const ats = ['admin', 'trustsafety'] as const;

export function useAdminAudienceQueue(status: AudienceReviewStatus | 'all', page = 1) {
  return useQuery({ queryKey: [...ats, 'audience', status, page], queryFn: () => adminTrustSafetyApi.audience({ status, page }), placeholderData: keepPreviousData });
}
export function useReviewAudience() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ creatorId, ...body }: { creatorId: string; decision: 'cleared' | 'confirmed'; note?: string }) => adminTrustSafetyApi.reviewAudience(creatorId, body), onSettled: () => qc.invalidateQueries({ queryKey: [...ats, 'audience'] }) });
}
export function useRecomputeAudience() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (creatorId: string) => adminTrustSafetyApi.recomputeAudience(creatorId), onSettled: () => qc.invalidateQueries({ queryKey: [...ats, 'audience'] }) });
}
export function useAdminEscrows(status: EscrowStatus | undefined, page = 1) {
  return useQuery({ queryKey: [...ats, 'escrow', status ?? 'all', page], queryFn: () => adminTrustSafetyApi.escrows({ status, page }), placeholderData: keepPreviousData });
}
export function useAdminEscrow(escrowId: string | null | undefined) {
  return useQuery({ queryKey: [...ats, 'escrow', 'detail', escrowId], queryFn: () => adminTrustSafetyApi.escrow(escrowId as string), enabled: !!escrowId });
}
export function useResolveEscrow() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ escrowId, ...body }: EscrowResolveInput & { escrowId: string }) => adminTrustSafetyApi.resolveEscrow(escrowId, body), onSettled: () => qc.invalidateQueries({ queryKey: [...ats, 'escrow'] }) });
}
export function useAdminVerifications(status: BrandVerificationStatus | undefined, page = 1) {
  return useQuery({ queryKey: [...ats, 'verifications', status ?? 'all', page], queryFn: () => adminTrustSafetyApi.verifications({ status, page }), placeholderData: keepPreviousData });
}
export function useDecideVerification() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ requestId, decision, reason }: { requestId: string; decision: 'approve' | 'reject'; reason?: string }) => adminTrustSafetyApi.decideVerification(requestId, decision, reason), onSettled: () => qc.invalidateQueries({ queryKey: [...ats, 'verifications'] }) });
}
