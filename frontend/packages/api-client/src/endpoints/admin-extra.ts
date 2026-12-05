import { ApiError, http } from '../http';
import type { AdminBrand, Application, ApplicationStatus, AuthTokens, CreatorAdmin, ListResponse, PageQuery } from '../types';
import type { AssertionJSON, AttestationJSON, PublicKeyCreationOptionsJSON, PublicKeyRequestOptionsJSON } from '../webauthn';

const id = (v: string) => encodeURIComponent(v);

export type RevealReasonCode =
  | 'execution_coordination'
  | 'payout_support'
  | 'kyc_support'
  | 'dispute_resolution'
  | 'creator_request'
  | 'legal_request'
  | 'fraud_investigation';

export interface RevealedContact {
  creatorId?: string;
  email?: string;
  whatsapp?: string;
  phone?: string;
  expiresAt: string;
}

export type CreatorAdminDetail = CreatorAdmin & {
  cityTier?: number;
  contactRevealExpiresAt?: string;
  strikes?: number;
  status?: string;
  tierOverride?: string;
  notes?: string;
  contactAccessLog?: { actorId: string; reasonCode: string; at: string }[];
  applications?: Application[];
};

export interface AdminBrandMember {
  id: string;
  userId?: string;
  name?: string;
  email?: string;
  role: string;
  lastActiveAt?: string;
  joinedAt?: string;
}

export type AdminBrandDetail = AdminBrand & {
  legalName?: string;
  state?: string;
  billingEmail?: string;
  handles?: string[];
  verifiedAt?: string;
  campaignsCount?: number;
  liveCampaignsCount?: number;
  membersCount?: number;
  team?: AdminBrandMember[];
};

export interface AdminBrandOnboardInput {
  name: string;
  legalName?: string;
  gstin?: string;
  category: string;
  city?: string;
  state?: string;
  website?: string;
  about?: string;
  billingEmail?: string;
  owner: { name?: string; email: string };
  verified?: boolean;
}

export interface AuditVerifyResult {
  valid: boolean;
  checked: number;
  fromId?: string;
  toId?: string;
  headHash?: string;
  complete: boolean;
  nextFromId?: string;
  durationMs: number;
  brokenAt?: { id: string; at: string; action: string; reason: string };
}

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'contained' | 'notified' | 'closed';

export interface SecurityIncident {
  id: string;
  title: string;
  summary: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  detectedAt: string;
  principalsAffected?: number;
  dataCategories?: string[];
  certInReportedAt?: string | null;
  boardInitialAt?: string | null;
  boardReportedAt?: string | null;
  certInDueAt?: string;
  boardDueAt?: string;
  mitigation?: string;
  createdAt: string;
}

export interface IncidentInput {
  title: string;
  summary: string;
  severity: IncidentSeverity;
  detectedAt: string;
  dataCategories?: string[];
  principalsAffected?: number;
  mitigation?: string;
}

export type IncidentPatchInput = Partial<Omit<IncidentInput, 'detectedAt'>> & {
  status?: IncidentStatus;
  certInReportedAt?: string | null;
  boardInitialAt?: string | null;
  boardReportedAt?: string | null;
};

export interface MfaDevice {
  id: string;
  type: 'totp' | 'passkey';
  name?: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface StepUpResult {
  ok?: true;
  validUntil?: string;
  stepUpUntil?: string;
}

export interface StepUpOptions {
  methods: ('totp' | 'webauthn')[];
  webauthn: PublicKeyRequestOptionsJSON | null;
}

const withStepUpUntil = (r: StepUpResult): StepUpResult => ({ ...r, stepUpUntil: r.stepUpUntil ?? r.validUntil });

export const adminExtraApi = {
  creatorDetail: (creatorId: string) => http.get<CreatorAdminDetail>(`/admin/creators/${id(creatorId)}`),
  revealContactWithNote: (creatorId: string, body: { reasonCode: RevealReasonCode; note?: string }) =>
    http.post<RevealedContact>(`/admin/creators/${id(creatorId)}/reveal-contact`, body),
  brandDetail: (brandId: string) => http.get<AdminBrandDetail>(`/admin/brands/${id(brandId)}`),
  onboardBrand: (body: AdminBrandOnboardInput) => http.post<AdminBrandDetail>('/admin/brands', body),
  application: (applicationId: string) => http.get<Application>(`/admin/applications/${id(applicationId)}`),
  updateStageWithLink: (applicationId: string, body: { status: ApplicationStatus; note?: string; liveLink?: string }) =>
    http.patch<Application>(`/admin/applications/${id(applicationId)}/stage`, body),
  resolveModerationWithNote: (itemId: string, body: { action: 'allow' | 'mask' | 'strike'; note?: string }) =>
    http.post<{ suspended?: boolean; strikes?: number }>(`/admin/moderation/${id(itemId)}/resolve`, body),
  updateStaffFull: (staffId: string, body: { roleIds?: string[]; disabled?: boolean; title?: string | null; department?: string | null }) =>
    http.patch<unknown>(`/admin/staff/${id(staffId)}`, body),
  auditVerify: (q: { fromId?: number; limit?: number } = {}) => http.get<AuditVerifyResult>('/admin/audit/verify', { ...q }),
  incidents: (q: PageQuery & { status?: IncidentStatus; severity?: IncidentSeverity } = {}) =>
    http.get<ListResponse<SecurityIncident>>('/admin/incidents', { ...q }),
  createIncident: (body: IncidentInput) => http.post<SecurityIncident>('/admin/incidents', body),
  updateIncident: (incidentId: string, body: IncidentPatchInput) => http.patch<SecurityIncident>(`/admin/incidents/${id(incidentId)}`, body),
};

export const authExtraApi = {
  stepUpOptions: () => http.post<StepUpOptions>('/auth/step-up/options'),
  stepUpTotp: async (body: { code: string }) =>
    withStepUpUntil(await http.post<StepUpResult>('/auth/step-up/verify', { method: 'totp', code: body.code })),
  stepUpPasskeyOptions: async () => {
    const r = await http.post<StepUpOptions>('/auth/step-up/options');
    if (!r.webauthn) throw new ApiError(403, 'MFA_REQUIRED', 'No passkey is registered for this account.');
    return r.webauthn;
  },
  stepUpPasskeyVerify: async (body: { credential: AssertionJSON }) =>
    withStepUpUntil(await http.post<StepUpResult>('/auth/step-up/verify', { method: 'webauthn', response: body.credential })),
  mfaPasskeyOptions: (body: { mfaToken: string }) =>
    http.post<PublicKeyRequestOptionsJSON>('/auth/mfa/webauthn/options', body, { skipRefresh: true }),
  mfaPasskeyVerify: (body: { mfaToken: string; credential: AssertionJSON }) =>
    http.post<AuthTokens>('/auth/mfa/webauthn/verify', { mfaToken: body.mfaToken, response: body.credential }, { skipRefresh: true }),
  mfaTotpEnroll: (body: { mfaToken: string }) =>
    http.post<{ secret: string; otpauthUrl: string }>('/auth/mfa/totp/enroll', body, { skipRefresh: true }),
  mfaTotpEnrollVerify: (body: { mfaToken: string; code: string }) =>
    http.post<AuthTokens>('/auth/mfa/totp/enroll/verify', body, { skipRefresh: true }),
  mfaDevices: () => http.get<MfaDevice[]>('/auth/mfa/devices'),
  totpSetup: () => http.post<{ secret: string; otpauthUrl: string }>('/auth/mfa/totp/setup'),
  totpConfirm: (body: { code: string }) => http.post<{ ok: true }>('/auth/mfa/totp/enable', body),
  passkeyRegisterOptions: () => http.post<PublicKeyCreationOptionsJSON>('/auth/webauthn/register/options'),
  passkeyRegisterVerify: (body: { credential: AttestationJSON; name?: string }) =>
    http.post<{ ok: true; id: string }>('/auth/webauthn/register/verify', { response: body.credential, ...(body.name ? { name: body.name } : {}) }),
  removeMfaDevice: (deviceId: string) => http.del<void>(`/auth/mfa/devices/${id(deviceId)}`),
};
