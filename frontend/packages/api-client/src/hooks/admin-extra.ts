'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  adminExtraApi,
  authExtraApi,
  type AdminBrandOnboardInput,
  type IncidentInput,
  type IncidentPatchInput,
  type IncidentSeverity,
  type IncidentStatus,
  type RevealReasonCode,
} from '../endpoints/admin-extra';
import { qk } from '../keys';
import type { ApplicationStatus, AuthTokens, PageQuery } from '../types';
import { createPasskeyCredential, getPasskeyAssertion } from '../webauthn';

export const qkAdminExtra = {
  creatorDetail: (id: string) => ['admin', 'creators', 'detail', id] as const,
  brandDetail: (id: string) => ['admin', 'brands', 'detail', id] as const,
  application: (id: string) => ['admin', 'applications', 'detail', id] as const,
  incidents: (q: object) => ['admin', 'incidents', q] as const,
  mfaDevices: ['auth', 'mfa', 'devices'] as const,
};

export const useAdminCreatorDetail = (id: string | null | undefined) =>
  useQuery({ queryKey: qkAdminExtra.creatorDetail(id ?? ''), queryFn: () => adminExtraApi.creatorDetail(id as string), enabled: !!id });

export const useRevealContactWithNote = () =>
  useMutation({
    mutationFn: ({ id, reasonCode, note }: { id: string; reasonCode: RevealReasonCode; note?: string }) =>
      adminExtraApi.revealContactWithNote(id, { reasonCode, note }),
    gcTime: 0,
  });

export const useAdminBrandDetail = (id: string | null | undefined) =>
  useQuery({ queryKey: qkAdminExtra.brandDetail(id ?? ''), queryFn: () => adminExtraApi.brandDetail(id as string), enabled: !!id });

export function useOnboardBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AdminBrandOnboardInput) => adminExtraApi.onboardBrand(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'brands'] }),
  });
}

export const useAdminApplication = (id: string | null | undefined) =>
  useQuery({ queryKey: qkAdminExtra.application(id ?? ''), queryFn: () => adminExtraApi.application(id as string), enabled: !!id });

export function useUpdateStageWithLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; status: ApplicationStatus; note?: string; liveLink?: string }) =>
      adminExtraApi.updateStageWithLink(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'execution'] }),
  });
}

export function useResolveModerationWithNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: 'allow' | 'mask' | 'strike'; note?: string }) =>
      adminExtraApi.resolveModerationWithNote(id, { action, note }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'moderation'] }),
  });
}

export function useUpdateStaffFull() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; roleIds?: string[]; disabled?: boolean }) => adminExtraApi.updateStaffFull(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'staff'] }),
  });
}

export const useAuditVerify = () => useMutation({ mutationFn: (q: { fromId?: number; limit?: number } = {}) => adminExtraApi.auditVerify(q) });

export const useIncidents = (q: PageQuery & { status?: IncidentStatus; severity?: IncidentSeverity } = {}) =>
  useQuery({
    queryKey: qkAdminExtra.incidents(q),
    queryFn: () => adminExtraApi.incidents(q),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

export function useCreateIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: IncidentInput) => adminExtraApi.createIncident(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'incidents'] }),
  });
}

export function useUpdateIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: IncidentPatchInput }) => adminExtraApi.updateIncident(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'incidents'] }),
  });
}

export const useStepUp = () =>
  useMutation({
    mutationFn: async (input: { method: 'totp'; code: string } | { method: 'passkey' }) => {
      if (input.method === 'totp') return authExtraApi.stepUpTotp({ code: input.code });
      const options = await authExtraApi.stepUpPasskeyOptions();
      const credential = await getPasskeyAssertion(options);
      return authExtraApi.stepUpPasskeyVerify({ credential });
    },
  });

export const useMfaPasskeyLogin = () =>
  useMutation({
    mutationFn: async ({ mfaToken }: { mfaToken: string }): Promise<AuthTokens> => {
      const options = await authExtraApi.mfaPasskeyOptions({ mfaToken });
      const credential = await getPasskeyAssertion(options);
      return authExtraApi.mfaPasskeyVerify({ mfaToken, credential });
    },
  });

export const useMfaDevices = () => useQuery({ queryKey: qkAdminExtra.mfaDevices, queryFn: authExtraApi.mfaDevices });

export const useTotpSetup = () => useMutation({ mutationFn: () => authExtraApi.totpSetup() });

export function useTotpConfirm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => authExtraApi.totpConfirm({ code }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qkAdminExtra.mfaDevices }),
  });
}

export function useRegisterPasskey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name }: { name?: string }) => {
      const options = await authExtraApi.passkeyRegisterOptions();
      const credential = await createPasskeyCredential(options);
      return authExtraApi.passkeyRegisterVerify({ credential, name });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qkAdminExtra.mfaDevices }),
  });
}

export function useRemoveMfaDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => authExtraApi.removeMfaDevice(id),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qkAdminExtra.mfaDevices }), qc.invalidateQueries({ queryKey: qk.me })]),
  });
}
