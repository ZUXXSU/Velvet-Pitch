'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { creatorInvoicesApi, kycApi, pageAnalyticsApi, publicCreatorApi } from '../endpoints/web-parity';
import { listOf, subscriptionApi } from '../endpoints/growth';
import type { AnalyticsRange, BillingPeriod, CreatorInvoiceDraft } from '../types';

export function usePublicCreator(handle: string | null | undefined) {
  return useQuery({ queryKey: ['creators', 'public', handle?.toLowerCase()], queryFn: () => publicCreatorApi.profile(handle as string), enabled: !!handle, retry: false });
}
export function usePublicCreatorReviews(handle: string | null | undefined, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['reviews', 'public-creator', handle?.toLowerCase()],
    queryFn: ({ pageParam }) => publicCreatorApi.reviews(handle as string, { cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (l) => l.meta.nextCursor,
    enabled: !!handle && enabled,
  });
}
export function useKyc() {
  return useQuery({ queryKey: ['creator', 'kyc'], queryFn: kycApi.overview });
}
export function useKycActions() {
  const qc = useQueryClient();
  const done = (d: unknown) => {
    if (d && typeof d === 'object' && 'overallStatus' in d) qc.setQueryData(['creator', 'kyc'], d);
    else void qc.invalidateQueries({ queryKey: ['creator', 'kyc'] });
    void qc.invalidateQueries({ queryKey: ['creator', 'profile'] });
  };
  return {
    pan: useMutation({ mutationFn: kycApi.pan, onSuccess: done }),
    aadhaar: useMutation({ mutationFn: kycApi.aadhaar }),
    bank: useMutation({ mutationFn: kycApi.bank, onSuccess: done }),
    gst: useMutation({ mutationFn: kycApi.gst, onSuccess: done }),
    submit: useMutation({ mutationFn: kycApi.submit, onSuccess: done }),
    document: useMutation({ mutationFn: ({ type, key }: { type: string; key: string }) => kycApi.document(type, key), onSuccess: done }),
  };
}
export function useCreatorInvoices() {
  return useQuery({ queryKey: ['creator', 'invoices'], queryFn: async () => listOf(await creatorInvoicesApi.list()) });
}
export function useCreateCreatorInvoice() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: CreatorInvoiceDraft) => creatorInvoicesApi.create(b), onSuccess: () => void qc.invalidateQueries({ queryKey: ['creator', 'invoices'] }) });
}
export function usePageAnalytics(pageId: string | null | undefined, range: AnalyticsRange) {
  return useQuery({ queryKey: ['brand', 'pages', pageId, 'analytics', range], queryFn: () => pageAnalyticsApi.get(pageId as string, range), enabled: !!pageId });
}
export function useChangeSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { planKey: string; period: BillingPeriod }) => subscriptionApi.change(b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscription'] });
      void qc.invalidateQueries({ queryKey: ['entitlements'] });
      void qc.invalidateQueries({ queryKey: ['store'] });
    },
  });
}
