'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { creatorRatesApi, creatorSearchApi, matchApi, savedSearchApi, showcaseApi, trustSummaryApi, type CreatorRate, type CreatorSearchFilters, type SavedSearchKind } from '../endpoints/discovery';

export const discoveryKeys = {
  matches: (ids: string[]) => ['match', 'campaigns', ids.slice().sort().join(',')] as const,
  matchFeed: ['match', 'feed'] as const,
  match: (campaignId: string) => ['match', 'campaign', campaignId] as const,
  applicants: (campaignId: string) => ['match', 'applicants', campaignId] as const,
  creatorSearch: (f: CreatorSearchFilters) => ['creator-search', f] as const,
  saved: ['saved-searches'] as const,
  savedResults: (id: string) => ['saved-searches', 'results', id] as const,
  rates: ['creator-rates'] as const,
  rateSuggestions: ['creator-rates', 'suggestions'] as const,
  trust: (kind: 'creator' | 'brand' | 'page', key: string) => ['trust-summary', kind, key] as const,
  showcase: (kind: 'creator' | 'page' | 'mine', key: string) => ['showcase', kind, key] as const,
};

export function useCampaignMatches(ids: string[], enabled = true) {
  return useQuery({ queryKey: discoveryKeys.matches(ids), queryFn: () => matchApi.campaigns(ids.slice(0, 50)), enabled: enabled && ids.length > 0, staleTime: 60_000 });
}

export function useMatchFeed(enabled = true) {
  return useQuery({ queryKey: discoveryKeys.matchFeed, queryFn: () => matchApi.feed(30), enabled });
}

export function useCampaignMatch(campaignId: string | null | undefined, enabled = true) {
  return useQuery({ queryKey: discoveryKeys.match(campaignId ?? ''), queryFn: () => matchApi.campaign(campaignId as string), enabled: enabled && !!campaignId });
}

export function useApplicantMatches(campaignId: string | null | undefined) {
  return useQuery({ queryKey: discoveryKeys.applicants(campaignId ?? ''), queryFn: () => matchApi.applicants(campaignId as string), enabled: !!campaignId });
}

export function useCreatorSearch(filters: CreatorSearchFilters, enabled = true) {
  return useQuery({ queryKey: discoveryKeys.creatorSearch(filters), queryFn: () => creatorSearchApi.search(filters, 40), enabled, placeholderData: (prev) => prev });
}

export function useSavedSearches(enabled = true) {
  return useQuery({ queryKey: discoveryKeys.saved, queryFn: () => savedSearchApi.list(), enabled });
}

export function useSavedSearchResults(id: string | null | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: discoveryKeys.savedResults(id ?? ''),
    queryFn: async () => {
      const r = await savedSearchApi.results(id as string);
      void qc.invalidateQueries({ queryKey: discoveryKeys.saved });
      return r;
    },
    enabled: !!id,
  });
}

export function useCreateSavedSearch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { kind: SavedSearchKind; name: string; filters: Record<string, string | number | boolean>; alerts?: boolean }) => savedSearchApi.create(body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: discoveryKeys.saved }),
  });
}

export function useUpdateSavedSearch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; alerts?: boolean }) => savedSearchApi.update(id, body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: discoveryKeys.saved }),
  });
}

export function useDeleteSavedSearch() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => savedSearchApi.remove(id), onSuccess: () => void qc.invalidateQueries({ queryKey: discoveryKeys.saved }) });
}

export function useCreatorRates() {
  return useQuery({ queryKey: discoveryKeys.rates, queryFn: () => creatorRatesApi.get() });
}

export function useRateSuggestions() {
  return useQuery({ queryKey: discoveryKeys.rateSuggestions, queryFn: () => creatorRatesApi.suggestions(), staleTime: 300_000 });
}

export function useSaveCreatorRates() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (items: Omit<CreatorRate, 'updatedAt'>[]) => creatorRatesApi.put(items), onSuccess: (r) => qc.setQueryData(discoveryKeys.rates, r) });
}

export function useTrustSummary(kind: 'creator' | 'brand' | 'page', key: string | null | undefined) {
  return useQuery({
    queryKey: discoveryKeys.trust(kind, key ?? ''),
    queryFn: () => (kind === 'creator' ? trustSummaryApi.creator(key as string) : kind === 'brand' ? trustSummaryApi.brand(key as string) : trustSummaryApi.page(key as string)),
    enabled: !!key,
    staleTime: 120_000,
  });
}

export function useShowcase(kind: 'creator' | 'page', key: string | null | undefined) {
  return useQuery({ queryKey: discoveryKeys.showcase(kind, key ?? ''), queryFn: () => (kind === 'creator' ? showcaseApi.creator(key as string) : showcaseApi.page(key as string)), enabled: !!key });
}

export function useMyShowcase(enabled = true) {
  return useQuery({ queryKey: discoveryKeys.showcase('mine', ''), queryFn: () => showcaseApi.mine(), enabled });
}

export function useToggleShowcase() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ applicationId, hidden }: { applicationId: string; hidden: boolean }) => showcaseApi.toggle(applicationId, hidden), onSuccess: () => void qc.invalidateQueries({ queryKey: ['showcase'] }) });
}
