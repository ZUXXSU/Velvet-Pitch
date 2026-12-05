'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminTrustApi, enforcementApi, hierarchyApi, reportsApi, reviewsApi, verificationApi } from '../endpoints/trust';
import type { BrandReviewInput, CreatorReviewInput, EnforcementStatus, EnforcementTarget } from '../types';

const cursor = { initialPageParam: null as string | null, getNextPageParam: (l: { meta: { nextCursor: string | null } }) => l.meta.nextCursor };

export function usePageBranches(slug: string | null | undefined) {
  return useQuery({ queryKey: ['pages', 'branches', slug], queryFn: () => hierarchyApi.branches(slug as string, { limit: 50 }), enabled: !!slug });
}
export function useBranchCampaigns(slug: string | null | undefined, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['feed', 'branches', slug],
    queryFn: ({ pageParam }) => hierarchyApi.branchCampaigns(slug as string, { cursor: pageParam }),
    ...cursor,
    enabled: !!slug && enabled,
  });
}
export function useMyBranchRequests() {
  return useQuery({ queryKey: ['brand', 'branch-requests'], queryFn: async () => (await hierarchyApi.myBranchRequests()).data });
}
export function useRequestBranch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ pageId, masterPageId, message }: { pageId: string; masterPageId: string; message?: string }) =>
      hierarchyApi.requestBranch(pageId, { masterPageId, message }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['brand', 'branch-requests'] }),
  });
}

export function useReport() {
  return useMutation({ mutationFn: reportsApi.create });
}

export function useReviewState(side: 'creator' | 'brand', applicationId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ['reviews', side, applicationId],
    queryFn: () => reviewsApi.state(side, applicationId as string),
    enabled: !!applicationId && enabled,
  });
}
export function useSubmitReview(side: 'creator' | 'brand') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ applicationId, body }: { applicationId: string; body: CreatorReviewInput | BrandReviewInput }) =>
      side === 'creator' ? reviewsApi.submitCreator(applicationId, body as CreatorReviewInput) : reviewsApi.submitBrand(applicationId, body as BrandReviewInput),
    onSuccess: (_r, { applicationId }) => void qc.invalidateQueries({ queryKey: ['reviews', side, applicationId] }),
  });
}
export function useReplyReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reviewId, text }: { reviewId: string; text: string }) => reviewsApi.reply(reviewId, text),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['reviews'] }),
  });
}
export function usePageReviews(slug: string | null | undefined, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['reviews', 'page', slug],
    queryFn: ({ pageParam }) => reviewsApi.forPage(slug as string, { cursor: pageParam }),
    ...cursor,
    enabled: !!slug && enabled,
  });
}
export function useCreatorReviews(creatorId: string | null | undefined, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['reviews', 'creator', creatorId],
    queryFn: ({ pageParam }) => reviewsApi.forCreator(creatorId as string, { cursor: pageParam }),
    ...cursor,
    enabled: !!creatorId && enabled,
  });
}

export function useVerificationProgress(side: 'creator' | 'brand') {
  return useQuery({ queryKey: ['verification', side], queryFn: () => verificationApi.progress(side) });
}
export function useEvaluateVerification(side: 'creator' | 'brand') {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => verificationApi.evaluate(side), onSuccess: (d) => qc.setQueryData(['verification', side], d) });
}

export function useMyEnforcement() {
  return useQuery({ queryKey: ['enforcement', 'mine'], queryFn: async () => (await enforcementApi.mine()).data });
}
export function useAppeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => enforcementApi.appeal(id, text),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['enforcement', 'mine'] }),
  });
}

export function useAdminReports(q: Parameters<typeof adminTrustApi.reports>[0] = {}) {
  return useQuery({ queryKey: ['admin', 'trust', 'reports', q], queryFn: () => adminTrustApi.reports(q) });
}
export function useAdminEnforcement(q: { status?: EnforcementStatus; targetType?: EnforcementTarget; page?: number; pageSize?: number } = {}) {
  return useQuery({ queryKey: ['admin', 'trust', 'enforcement', q], queryFn: () => adminTrustApi.enforcement(q) });
}
export function useAdminBranchRequests(status?: string) {
  return useQuery({ queryKey: ['admin', 'trust', 'branch-requests', status], queryFn: () => adminTrustApi.branchRequests({ status }) });
}
export function useAdminPages(q: Parameters<typeof adminTrustApi.pages>[0] = {}) {
  return useQuery({ queryKey: ['admin', 'trust', 'pages', q], queryFn: () => adminTrustApi.pages(q) });
}
export function useAdminCandidates(q: { status?: string; subjectType?: string } = {}) {
  return useQuery({ queryKey: ['admin', 'trust', 'candidates', q], queryFn: () => adminTrustApi.candidates(q) });
}
export function useAdminTrustMutation<A, R>(fn: (a: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'trust'] }) });
}
