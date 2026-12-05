'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { brandToolsApi, type AgencyInviteInput, type RoiRange } from '../endpoints/brand-tools';

export const brandToolsKeys = {
  templates: (scope: string, category?: string) => ['brand', 'templates', scope, category ?? ''] as const,
  roi: (range: RoiRange) => ['brand', 'roi', range] as const,
  campaignRoi: (id: string) => ['brand', 'roi', 'campaign', id] as const,
  myBrands: ['brand', 'agency', 'brands'] as const,
  grants: ['brand', 'agency', 'grants'] as const,
};

export function useCampaignTemplates(scope: 'mine' | 'starter', category?: string) {
  return useQuery({ queryKey: brandToolsKeys.templates(scope, category), queryFn: () => brandToolsApi.templates(scope, category) });
}

export function useTemplateMutations() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ['brand', 'templates'] });
  return {
    save: useMutation({ mutationFn: brandToolsApi.saveTemplate, onSuccess: done }),
    remove: useMutation({ mutationFn: brandToolsApi.deleteTemplate, onSuccess: done }),
    use: useMutation({ mutationFn: (v: { id: string; title?: string }) => brandToolsApi.useTemplate(v.id, { title: v.title }), onSuccess: () => { void done(); void qc.invalidateQueries({ queryKey: ['brand', 'campaigns'] }); } }),
    duplicate: useMutation({ mutationFn: brandToolsApi.duplicate, onSuccess: () => qc.invalidateQueries({ queryKey: ['brand', 'campaigns'] }) }),
  };
}

export function useBrandRoi(range: RoiRange) {
  return useQuery({ queryKey: brandToolsKeys.roi(range), queryFn: () => brandToolsApi.roi(range) });
}

export function useCampaignRoi(id: string | null | undefined) {
  return useQuery({ queryKey: brandToolsKeys.campaignRoi(id ?? ''), queryFn: () => brandToolsApi.campaignRoi(id as string), enabled: !!id });
}

export function useMyBrands(enabled = true) {
  return useQuery({ queryKey: brandToolsKeys.myBrands, queryFn: brandToolsApi.myBrands, enabled, staleTime: 60_000 });
}

export function useAgencyGrants() {
  return useQuery({ queryKey: brandToolsKeys.grants, queryFn: brandToolsApi.grants });
}

export function useAgencyMutations() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: brandToolsKeys.grants });
  return {
    invite: useMutation({ mutationFn: (b: AgencyInviteInput) => brandToolsApi.inviteAgency(b), onSuccess: done }),
    patch: useMutation({ mutationFn: (v: { id: string; permissions: string[] }) => brandToolsApi.patchGrant(v.id, v.permissions), onSuccess: done }),
    revoke: useMutation({ mutationFn: brandToolsApi.revokeGrant, onSuccess: done }),
  };
}
