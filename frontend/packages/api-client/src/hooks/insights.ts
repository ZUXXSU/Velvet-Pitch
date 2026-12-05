'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminReviewsApi, aiApi, type AiBriefInput } from '../endpoints/insights';
import { adminTrustApi, reportsApi } from '../endpoints/trust';

export function useAiBrief() {
  return useMutation({ mutationFn: (body: AiBriefInput) => aiApi.brief(body) });
}
export function useCompetitorInsights(category?: string, enabled = true) {
  return useQuery({ queryKey: ['insights', 'competitors', category ?? ''], queryFn: () => aiApi.competitors(category || undefined), enabled, retry: false, staleTime: 5 * 60_000 });
}
export function useMyReports() {
  return useQuery({ queryKey: ['reports', 'mine'], queryFn: async () => (await reportsApi.mine()).data });
}
export function useAdminReviews(q: Parameters<typeof adminReviewsApi.list>[0] = {}) {
  return useQuery({ queryKey: ['admin', 'trust', 'reviews', q], queryFn: () => adminReviewsApi.list(q) });
}
export function useRemoveReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => adminTrustApi.removeReview(id, reason),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'trust', 'reviews'] }),
  });
}
