'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { creatorApi } from '../endpoints/creator';
import { qk } from '../keys';
import type {
  ApplicationStatus,
  CreatorCampaignQuery,
  CreatorProfileUpdate,
  CreatorSettingsUpdate,
  PageQuery,
  PortfolioItemInput,
  SocialPlatform,
} from '../types';

export function useCreatorProfile(enabled = true) {
  return useQuery({ queryKey: qk.creator.profile, queryFn: creatorApi.profile, enabled, staleTime: 5 * 60_000 });
}
export function useUpdateCreatorProfile() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: CreatorProfileUpdate) => creatorApi.updateProfile(b), onSuccess: (d) => qc.setQueryData(qk.creator.profile, d) });
}
export function useCreatorSettings() {
  return useQuery({ queryKey: qk.creator.settings, queryFn: creatorApi.settings });
}
export function useUpdateCreatorSettings() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: CreatorSettingsUpdate) => creatorApi.updateSettings(b), onSuccess: (d) => qc.setQueryData(qk.creator.settings, d) });
}
export function useCreatorDashboard() {
  return useQuery({ queryKey: qk.creator.dashboard, queryFn: creatorApi.dashboard });
}
export function useCreatorCredits() {
  return useQuery({ queryKey: qk.creator.credits, queryFn: creatorApi.credits });
}
export function useCreatorPayouts() {
  return useQuery({ queryKey: qk.creator.payouts, queryFn: creatorApi.payouts });
}
export function useCreatorHashtags() {
  return useQuery({ queryKey: qk.creator.hashtags, queryFn: creatorApi.hashtags, staleTime: 10 * 60_000 });
}
export function useCreatorFollowing(q: PageQuery = {}) {
  return useQuery({ queryKey: qk.creator.following(q), queryFn: () => creatorApi.following(q), placeholderData: keepPreviousData });
}
export function useCreatorCampaigns(q: CreatorCampaignQuery = {}) {
  return useQuery({ queryKey: qk.creator.campaigns(q), queryFn: () => creatorApi.campaigns(q), placeholderData: keepPreviousData });
}
export function useCreatorCampaign(id: string | null | undefined) {
  return useQuery({ queryKey: qk.creator.campaign(id ?? ''), queryFn: () => creatorApi.campaign(id as string), enabled: !!id });
}
export function useApply() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => creatorApi.apply(id, note),
    onSuccess: (_r, { id }) => {
      void qc.invalidateQueries({ queryKey: qk.creator.campaign(id) });
      void qc.invalidateQueries({ queryKey: qk.creator.applicationsAll });
      void qc.invalidateQueries({ queryKey: qk.creator.credits });
      void qc.invalidateQueries({ queryKey: qk.feed.all });
    },
  });
}
export function useCreatorApplications(q: PageQuery & { status?: ApplicationStatus } = {}) {
  return useQuery({ queryKey: qk.creator.applications(q), queryFn: () => creatorApi.applications(q), placeholderData: keepPreviousData });
}
export function useCreatorApplication(id: string | null | undefined) {
  return useQuery({ queryKey: qk.creator.application(id ?? ''), queryFn: () => creatorApi.application(id as string), enabled: !!id });
}
export function useApplicationMetrics(id: string | null | undefined, enabled = true) {
  return useQuery({ queryKey: qk.creator.metrics(id ?? ''), queryFn: () => creatorApi.metrics(id as string), enabled: !!id && enabled });
}
export function useApplicationActions() {
  const qc = useQueryClient();
  const done = (a: { id: string }) => {
    qc.setQueryData(qk.creator.application(a.id), a);
    void qc.invalidateQueries({ queryKey: qk.creator.applicationsAll });
  };
  const withdraw = useMutation({ mutationFn: (id: string) => creatorApi.withdraw(id), onSuccess: done });
  const submit = useMutation({
    mutationFn: ({ id, url, caption }: { id: string; url: string; caption?: string }) => creatorApi.submit(id, { url, caption }),
    onSuccess: done,
  });
  return { withdraw, submit };
}
export function useSocials() {
  return useQuery({ queryKey: qk.creator.socials, queryFn: creatorApi.socials });
}
export function useSocialActions() {
  const qc = useQueryClient();
  const connect = useMutation({ mutationFn: (p: SocialPlatform) => creatorApi.connectSocial(p) });
  const disconnect = useMutation({
    mutationFn: (p: SocialPlatform) => creatorApi.disconnectSocial(p),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.creator.socials }),
  });
  return { connect, disconnect };
}
export function usePortfolio() {
  return useQuery({ queryKey: qk.creator.portfolio, queryFn: creatorApi.portfolio });
}
export function usePortfolioActions() {
  const qc = useQueryClient();
  const inv = () => void qc.invalidateQueries({ queryKey: qk.creator.portfolio });
  const add = useMutation({ mutationFn: (b: PortfolioItemInput) => creatorApi.addPortfolio(b), onSuccess: inv });
  const remove = useMutation({ mutationFn: (id: string) => creatorApi.deletePortfolio(id), onSuccess: inv });
  return { add, remove };
}
export function useRateCard() {
  return useMutation({ mutationFn: creatorApi.rateCard });
}
