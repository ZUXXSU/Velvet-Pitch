'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { brandApi, type BrandApplicationQuery, type BrandCampaignQuery } from '../endpoints/brand';
import { refreshSession } from '../http';
import { qk } from '../keys';
import type {
  ApplicationDecision,
  BrandRole,
  BrandSettings,
  CampaignInput,
  DelegationRules,
  InviteAcceptInput,
  PageQuery,
  ReportRange,
} from '../types';

export function useBrandProfile() {
  return useQuery({ queryKey: qk.brand.profile, queryFn: brandApi.profile, staleTime: 5 * 60_000 });
}
export function useUpdateBrandProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: brandApi.updateProfile,
    onSuccess: (data) => qc.setQueryData(qk.brand.profile, data),
  });
}

export function useCampaigns(q: BrandCampaignQuery = {}) {
  return useQuery({ queryKey: qk.brand.campaigns.list(q), queryFn: () => brandApi.campaigns(q), placeholderData: keepPreviousData });
}
export function useCampaign(id: string | null | undefined) {
  return useQuery({ queryKey: qk.brand.campaigns.detail(id ?? ''), queryFn: () => brandApi.campaign(id as string), enabled: !!id });
}
export function useCreateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: brandApi.createCampaign,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.brand.campaigns.all }),
  });
}
export function useUpdateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<CampaignInput> }) => brandApi.updateCampaign(id, body),
    onSuccess: (data) => {
      qc.setQueryData(qk.brand.campaigns.detail(data.id), data);
      void qc.invalidateQueries({ queryKey: qk.brand.campaigns.all });
    },
  });
}
export function useCampaignAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'publish' | 'pause' | 'resume' | 'close' }) => brandApi.campaignAction(id, action),
    onSuccess: (data) => {
      qc.setQueryData(qk.brand.campaigns.detail(data.id), data);
      void qc.invalidateQueries({ queryKey: qk.brand.campaigns.all });
      void qc.invalidateQueries({ queryKey: ['brand', 'reports'] });
    },
  });
}
export function useDelegation(campaignId: string | null | undefined) {
  return useQuery({
    queryKey: qk.brand.campaigns.delegation(campaignId ?? ''),
    queryFn: () => brandApi.delegation(campaignId as string),
    enabled: !!campaignId,
  });
}
export function useUpdateDelegation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ campaignId, rules }: { campaignId: string; rules: DelegationRules }) => brandApi.updateDelegation(campaignId, rules),
    onSuccess: (data, v) => qc.setQueryData(qk.brand.campaigns.delegation(v.campaignId), data),
  });
}
export function useCampaignPosts(campaignId: string | null | undefined, q: PageQuery = {}) {
  return useQuery({
    queryKey: qk.brand.campaigns.posts(campaignId ?? '', q),
    queryFn: () => brandApi.campaignPosts(campaignId as string, q),
    enabled: !!campaignId,
    placeholderData: keepPreviousData,
  });
}
export function useBrandCampaignRequests() {
  return useQuery({ queryKey: ['brand', 'campaign-requests'], queryFn: brandApi.campaignRequests });
}
export function useRequestCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (brief: string) => brandApi.requestCampaign(brief),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['brand', 'campaign-requests'] }),
  });
}

export function useApplications(q: BrandApplicationQuery = {}, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: qk.brand.applications.list(q),
    queryFn: () => brandApi.applications(q),
    placeholderData: keepPreviousData,
    enabled: opts.enabled ?? true,
  });
}
export function useApplication(id: string | null | undefined) {
  return useQuery({ queryKey: qk.brand.applications.detail(id ?? ''), queryFn: () => brandApi.application(id as string), enabled: !!id });
}
export function useDecideApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: ApplicationDecision; reason?: string }) => brandApi.decide(id, action, reason),
    onSuccess: (data) => {
      qc.setQueryData(qk.brand.applications.detail(data.id), data);
      void qc.invalidateQueries({ queryKey: qk.brand.applications.all });
      void qc.invalidateQueries({ queryKey: qk.brand.campaigns.all });
    },
  });
}
export function useBulkDecide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, action, reason }: { ids: string[]; action: ApplicationDecision; reason?: string }) =>
      brandApi.bulkDecide(ids, action, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.brand.applications.all });
      void qc.invalidateQueries({ queryKey: qk.brand.campaigns.all });
    },
  });
}

export function useBrandDashboard(range: ReportRange = '7d') {
  return useQuery({ queryKey: qk.brand.dashboard(range), queryFn: () => brandApi.dashboard(range), placeholderData: keepPreviousData });
}
export function useCampaignReports(q: PageQuery & { range?: ReportRange } = {}) {
  return useQuery({ queryKey: qk.brand.campaignReports(q), queryFn: () => brandApi.campaignReports(q), placeholderData: keepPreviousData });
}

export function useTeam() {
  return useQuery({ queryKey: qk.brand.team, queryFn: brandApi.team });
}
function useTeamMutation<TVars, TData>(fn: (v: TVars) => Promise<TData>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: qk.brand.team }) });
}
export const useInviteMembers = () => useTeamMutation((invites: { email: string; role: BrandRole }[]) => brandApi.invite(invites));
export const useResendInvite = () => useTeamMutation((id: string) => brandApi.resendInvite(id));
export const useRevokeInvite = () => useTeamMutation((id: string) => brandApi.revokeInvite(id));
export const useUpdateMemberRole = () => useTeamMutation(({ id, role }: { id: string; role: BrandRole }) => brandApi.updateMember(id, { role }));
export const useRemoveMember = () => useTeamMutation((id: string) => brandApi.removeMember(id));
export function useAcceptInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: string | InviteAcceptInput) => {
      const result = await brandApi.acceptInvite(typeof input === 'string' ? { token: input } : input);
      if (result.nextStep === 'refresh_session') await refreshSession();
      return result;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
  });
}

export function useBillingSummary() {
  return useQuery({ queryKey: qk.brand.billingSummary, queryFn: brandApi.billingSummary });
}
export function useInvoices(q: PageQuery & { status?: string; campaignId?: string } = {}) {
  return useQuery({ queryKey: qk.brand.invoices(q), queryFn: () => brandApi.invoices(q), placeholderData: keepPreviousData });
}

export function useBrandSettings() {
  return useQuery({ queryKey: qk.brand.settings, queryFn: brandApi.settings });
}
export function useUpdateBrandSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: BrandSettings) => brandApi.updateSettings(s),
    onMutate: async (s) => {
      await qc.cancelQueries({ queryKey: qk.brand.settings });
      const prev = qc.getQueryData<BrandSettings>(qk.brand.settings);
      qc.setQueryData(qk.brand.settings, s);
      return { prev };
    },
    onError: (_e, _s, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.brand.settings, ctx.prev);
    },
    onSuccess: (data) => qc.setQueryData(qk.brand.settings, data),
  });
}
export function useBlockedCreators() {
  return useQuery({ queryKey: qk.brand.blocked, queryFn: brandApi.blockedCreators });
}
export function useBlockCreator() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { creatorId: string; reason?: string }) =>
      typeof input === 'string' ? brandApi.blockCreator(input) : brandApi.blockCreator(input.creatorId, input.reason),
    onSuccess: (data) => qc.setQueryData(qk.brand.blocked, data),
  });
}
export function useUnblockCreator() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (creatorId: string) => brandApi.unblockCreator(creatorId), onSuccess: () => qc.invalidateQueries({ queryKey: qk.brand.blocked }) });
}
