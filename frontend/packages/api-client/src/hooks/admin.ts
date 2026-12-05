'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { adminApi, type AdminCreatorQuery, type AdminSiteInfoUpdate } from '../endpoints/admin';
import { qk } from '../keys';
import type {
  ApplicationDecision,
  ApplicationStatus,
  BrandCampaignRequestStatus,
  FeeRulesUpdate,
  IntegrationCapability,
  IntegrationUpdate,
  KycDocType,
  PageQuery,
  PayoutStatus,
} from '../types';

function useInvalidating<TVars, TData>(fn: (v: TVars) => Promise<TData>, keys: QueryKey[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k }))).then(() => undefined),
  });
}

export const useAdminOverview = () => useQuery({ queryKey: qk.admin.overview, queryFn: adminApi.overview });
export const useAdminReportsOverview = (q: Record<string, string> = {}) =>
  useQuery({ queryKey: qk.admin.reportsOverview(q), queryFn: () => adminApi.reportsOverview(q) });

export const useAdminCreators = (q: AdminCreatorQuery) =>
  useQuery({ queryKey: qk.admin.creators(q), queryFn: () => adminApi.creators(q), placeholderData: keepPreviousData });
export const useAdminCreator = (id: string | null | undefined) =>
  useQuery({ queryKey: qk.admin.creator(id ?? ''), queryFn: () => adminApi.creator(id as string), enabled: !!id });
export const useAdminCreatorTrust = (id: string | null | undefined) =>
  useQuery({ queryKey: qk.admin.creatorTrust(id ?? ''), queryFn: () => adminApi.creatorTrust(id as string), enabled: !!id });
export const useUpdateAdminCreator = () =>
  useInvalidating(({ id, body }: { id: string; body: Parameters<typeof adminApi.updateCreator>[1] }) => adminApi.updateCreator(id, body), [
    ['admin', 'creators'],
  ]);
export const useRevealContact = () =>
  useMutation({ mutationFn: ({ id, reasonCode }: { id: string; reasonCode: string }) => adminApi.revealContact(id, reasonCode) });
export const useOverrideTrust = () =>
  useInvalidating(({ id, score, reason }: { id: string; score: number; reason: string }) => adminApi.overrideTrust(id, { score, reason }), [
    ['admin', 'creators'],
  ]);

export const useAdminBrands = (q: PageQuery & { q?: string; verified?: boolean } = {}) =>
  useQuery({ queryKey: qk.admin.brands(q), queryFn: () => adminApi.brands(q), placeholderData: keepPreviousData });
export const useAdminBrand = (id: string | null | undefined) =>
  useQuery({ queryKey: qk.admin.brand(id ?? ''), queryFn: () => adminApi.brand(id as string), enabled: !!id });
export const useCreateAdminBrand = () => useInvalidating(adminApi.createBrand, [['admin', 'brands']]);
export const useUpdateAdminBrand = () =>
  useInvalidating(({ id, body }: { id: string; body: Parameters<typeof adminApi.updateBrand>[1] }) => adminApi.updateBrand(id, body), [
    ['admin', 'brands'],
  ]);
export const useVerifyBrand = () => useInvalidating((id: string) => adminApi.verifyBrand(id), [['admin', 'brands']]);

export const useAdminCampaigns = (q: PageQuery & { q?: string; status?: string; brandId?: string } = {}) =>
  useQuery({ queryKey: qk.admin.campaigns(q), queryFn: () => adminApi.campaigns(q), placeholderData: keepPreviousData });
export const useAdminCampaign = (id: string | null | undefined) =>
  useQuery({ queryKey: qk.admin.campaign(id ?? ''), queryFn: () => adminApi.campaign(id as string), enabled: !!id });
export const useCreateAdminCampaign = () => useInvalidating(adminApi.createCampaign, [['admin', 'campaigns']]);
export const useUpdateAdminCampaign = () =>
  useInvalidating(
    ({ id, body }: { id: string; body: Parameters<typeof adminApi.updateCampaign>[1] }) => adminApi.updateCampaign(id, body),
    [['admin', 'campaigns']],
  );
export const useCampaignRequests = (q: PageQuery & { status?: BrandCampaignRequestStatus } = {}) =>
  useQuery({ queryKey: qk.admin.campaignRequests(q), queryFn: () => adminApi.campaignRequests(q), placeholderData: keepPreviousData });
export const useUpdateCampaignRequest = () =>
  useInvalidating(
    ({ id, body }: { id: string; body: Parameters<typeof adminApi.updateCampaignRequest>[1] }) => adminApi.updateCampaignRequest(id, body),
    [['admin', 'campaign-requests']],
  );

export const useAdminApprovals = (q: PageQuery & { campaignId?: string } = {}) =>
  useQuery({ queryKey: qk.admin.approvals(q), queryFn: () => adminApi.approvals(q), placeholderData: keepPreviousData });
export const useAdminDecide = () =>
  useInvalidating(
    ({ id, action, reason }: { id: string; action: ApplicationDecision; reason?: string }) => adminApi.decide(id, action, reason),
    [['admin', 'approvals'], ['admin', 'execution']],
  );
export const useAdminExecution = (q: PageQuery & { stage?: ApplicationStatus } = {}) =>
  useQuery({ queryKey: qk.admin.execution(q), queryFn: () => adminApi.execution(q), placeholderData: keepPreviousData });
export const useUpdateStage = () =>
  useInvalidating(
    ({ id, status, note }: { id: string; status: ApplicationStatus; note?: string }) => adminApi.updateStage(id, { status, note }),
    [['admin', 'execution']],
  );

export const useKycQueue = (q: PageQuery & { status?: string } = {}) =>
  useQuery({ queryKey: qk.admin.kycQueue(q), queryFn: () => adminApi.kycQueue(q), placeholderData: keepPreviousData });
export const useAdminKyc = (creatorId: string | null | undefined) =>
  useQuery({ queryKey: qk.admin.kyc(creatorId ?? ''), queryFn: () => adminApi.kyc(creatorId as string), enabled: !!creatorId });
export const useKycDocumentViewUrl = () =>
  useMutation({ mutationFn: ({ creatorId, type }: { creatorId: string; type: KycDocType }) => adminApi.kycDocumentViewUrl(creatorId, type) });
export const useKycDecide = () =>
  useInvalidating(
    ({ creatorId, action, reason }: { creatorId: string; action: 'approve' | 'reject'; reason?: string }) =>
      adminApi.kycDecide(creatorId, action, reason),
    [['admin', 'kyc']],
  );

export const useAdminPayouts = (q: PageQuery & { status?: PayoutStatus } = {}) =>
  useQuery({ queryKey: qk.admin.payouts(q), queryFn: () => adminApi.payouts(q), placeholderData: keepPreviousData });
export const usePayoutBatches = (q: PageQuery = {}) =>
  useQuery({ queryKey: qk.admin.payoutBatches(q), queryFn: () => adminApi.payoutBatches(q), placeholderData: keepPreviousData });
export const useCreatePayoutBatch = () => useInvalidating(adminApi.createPayoutBatch, [['admin', 'payout-batches'], ['admin', 'payouts']]);
export const useReleasePayoutBatch = () =>
  useInvalidating((id: string) => adminApi.releasePayoutBatch(id), [['admin', 'payout-batches'], ['admin', 'payouts']]);
export const useDiscrepancies = (q: PageQuery = {}) =>
  useQuery({ queryKey: qk.admin.discrepancies(q), queryFn: () => adminApi.discrepancies(q), placeholderData: keepPreviousData });
export const useCreateDiscrepancy = () => useInvalidating(adminApi.createDiscrepancy, [['admin', 'discrepancies']]);
export const useResolveDiscrepancy = () =>
  useInvalidating(
    ({ id, creatorRatePaise, declaredRatePaise }: { id: string; creatorRatePaise: number; declaredRatePaise: number }) =>
      adminApi.resolveDiscrepancy(id, { creatorRatePaise, declaredRatePaise }),
    [['admin', 'discrepancies']],
  );
export const useFeeRules = () => useQuery({ queryKey: qk.admin.feeRules, queryFn: () => adminApi.feeRules() });
export const useUpdateFeeRules = () => useInvalidating((body: FeeRulesUpdate) => adminApi.updateFeeRules(body), [qk.admin.feeRules]);

export const useAdminSiteInfo = () => useQuery({ queryKey: qk.admin.siteInfo, queryFn: adminApi.siteInfo });
export const useUpdateAdminSiteInfo = () => useInvalidating((body: AdminSiteInfoUpdate) => adminApi.updateSiteInfo(body), [qk.admin.siteInfo]);

export const useIntegrations = () => useQuery({ queryKey: qk.admin.integrations, queryFn: adminApi.integrations });
export const useUpdateIntegration = () =>
  useInvalidating(
    ({ capability, body }: { capability: IntegrationCapability; body: IntegrationUpdate }) => adminApi.updateIntegration(capability, body),
    [qk.admin.integrations, qk.paymentsConfig],
  );
export const useTestIntegration = () =>
  useInvalidating((capability: IntegrationCapability) => adminApi.testIntegration(capability), [qk.admin.integrations]);

export const usePermissions = () => useQuery({ queryKey: qk.admin.permissions, queryFn: adminApi.permissions, staleTime: 10 * 60_000 });
export const useRoles = () => useQuery({ queryKey: qk.admin.roles, queryFn: adminApi.roles });
export const useCreateRole = () => useInvalidating(adminApi.createRole, [qk.admin.roles]);
export const useUpdateRole = () =>
  useInvalidating(({ id, body }: { id: string; body: Parameters<typeof adminApi.updateRole>[1] }) => adminApi.updateRole(id, body), [
    qk.admin.roles,
  ]);
export const useDeleteRole = () => useInvalidating((id: string) => adminApi.deleteRole(id), [qk.admin.roles]);
export const useStaff = (q: PageQuery & { q?: string } = {}) =>
  useQuery({ queryKey: qk.admin.staff(q), queryFn: () => adminApi.staff(q), placeholderData: keepPreviousData });
export const useCreateStaff = () => useInvalidating(adminApi.createStaff, [['admin', 'staff']]);
export const useUpdateStaff = () =>
  useInvalidating(({ id, roleIds }: { id: string; roleIds: string[] }) => adminApi.updateStaff(id, { roleIds }), [['admin', 'staff']]);

export const useAudit = (q: Parameters<typeof adminApi.audit>[0] = {}) =>
  useQuery({ queryKey: qk.admin.audit(q), queryFn: () => adminApi.audit(q), placeholderData: keepPreviousData });
export const useModeration = (q: PageQuery & { status?: string } = {}) =>
  useQuery({ queryKey: qk.admin.moderation(q), queryFn: () => adminApi.moderation(q), placeholderData: keepPreviousData });
export const useResolveModeration = () =>
  useInvalidating(({ id, action }: { id: string; action: 'allow' | 'mask' | 'strike' }) => adminApi.resolveModeration(id, action), [
    ['admin', 'moderation'],
  ]);
export const useDsr = (q: PageQuery & { status?: string } = {}) =>
  useQuery({ queryKey: qk.admin.dsr(q), queryFn: () => adminApi.dsr(q), placeholderData: keepPreviousData });
export const useCompleteDsr = () => useInvalidating((id: string) => adminApi.completeDsr(id), [['admin', 'dsr']]);
