'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminGrowthPushApi, festiveApi, pushApi, referralBoardApi, sponsoredApi, type FestiveInput, type PushDeviceInput, type PushPreferencesInput, type SponsoredInventory, type SponsoredKind, type SponsoredPlacement } from '../endpoints/growthpush';

export function usePushConfig() {
  return useQuery({ queryKey: ['push', 'config'], queryFn: pushApi.config, staleTime: 300_000 });
}
export function usePushDevices() {
  return useQuery({ queryKey: ['push', 'devices'], queryFn: pushApi.devices });
}
export function usePushPreferences() {
  return useQuery({ queryKey: ['push', 'preferences'], queryFn: pushApi.preferences });
}
export function usePushDeliveries(limit = 20) {
  return useQuery({ queryKey: ['push', 'deliveries', limit], queryFn: () => pushApi.deliveries(limit) });
}
export function useUpdatePushPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: PushPreferencesInput) => pushApi.updatePreferences(body),
    onSuccess: (data) => qc.setQueryData(['push', 'preferences'], data),
  });
}
export function useRegisterPushDevice() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: PushDeviceInput) => pushApi.register(body), onSettled: () => void qc.invalidateQueries({ queryKey: ['push', 'devices'] }) });
}
export function useRemovePushDevice() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (deviceId: string) => pushApi.removeDevice(deviceId), onSettled: () => void qc.invalidateQueries({ queryKey: ['push', 'devices'] }) });
}
export function useTestPush() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: pushApi.test, onSettled: () => void qc.invalidateQueries({ queryKey: ['push', 'deliveries'] }) });
}

export function useSponsoredInventory(kind: SponsoredKind, days = 14) {
  return useQuery({ queryKey: ['sponsored', 'inventory', kind, days], queryFn: () => sponsoredApi.inventory(kind, days) });
}
export function useSponsoredSearch(q: { q?: string; category?: string; limit?: number }, enabled = true) {
  return useQuery({ queryKey: ['sponsored', 'search', q], queryFn: () => sponsoredApi.search(q), enabled, staleTime: 60_000 });
}
export function useSponsoredResults(range: '7d' | '30d' | '90d') {
  return useQuery({ queryKey: ['sponsored', 'results', range], queryFn: () => sponsoredApi.results(range) });
}
export function trackSponsored(boostId: string, placement: SponsoredPlacement, type: 'click' | 'conversion' = 'click') {
  void sponsoredApi.event(boostId, type, placement).catch(() => undefined);
}

export function useActiveFestive() {
  return useQuery({ queryKey: ['festive', 'active'], queryFn: festiveApi.active, staleTime: 300_000 });
}
export function useReferralLeaderboard(month?: string) {
  return useQuery({ queryKey: ['referrals', 'leaderboard', month ?? 'current'], queryFn: () => referralBoardApi.leaderboard({ month, limit: 50 }) });
}

export function useAdminPushOverview() {
  return useQuery({ queryKey: ['admin', 'push'], queryFn: adminGrowthPushApi.pushOverview });
}
export function useAdminSponsoredInventory() {
  return useQuery({ queryKey: ['admin', 'sponsored-inventory'], queryFn: adminGrowthPushApi.inventory });
}
export function useSaveSponsoredInventory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, ...body }: SponsoredInventory) => adminGrowthPushApi.saveInventory(kind, body),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['admin', 'sponsored-inventory'] }),
  });
}
export function useAdminFestive() {
  return useQuery({ queryKey: ['admin', 'festive'], queryFn: adminGrowthPushApi.festive });
}
export function useSaveFestive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: FestiveInput }) => (id ? adminGrowthPushApi.updateFestive(id, body) : adminGrowthPushApi.createFestive(body)),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['admin', 'festive'] }),
  });
}
export function useDeleteFestive() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (fid: string) => adminGrowthPushApi.deleteFestive(fid), onSettled: () => void qc.invalidateQueries({ queryKey: ['admin', 'festive'] }) });
}
export function useAdminReferralPrizes(month: string) {
  return useQuery({ queryKey: ['admin', 'referral-prizes', month], queryFn: () => adminGrowthPushApi.referralPrizes(month) });
}
export function useSaveReferralPrizes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ month, prizes }: { month: string; prizes: { rank: number; gems: number }[] }) => adminGrowthPushApi.saveReferralPrizes(month, prizes),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['admin', 'referral-prizes'] }),
  });
}
export function useAwardReferralPrizes() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (month: string) => adminGrowthPushApi.awardReferralPrizes(month), onSettled: () => void qc.invalidateQueries({ queryKey: ['admin', 'referral-prizes'] }) });
}
