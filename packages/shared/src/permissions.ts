import type { AdminRole, BrandRole } from './enums.js';

export const PERMISSION_KEYS = [
  'creator.read',
  'creator.read_contact',
  'creator.update',
  'creator.export',
  'brand.read',
  'brand.create',
  'brand.update',
  'brand.verify',
  'campaign.read',
  'campaign.create',
  'campaign.update',
  'campaign.publish',
  'campaign_request.manage',
  'application.read',
  'application.decide',
  'application.execute',
  'kyc.read',
  'kyc.view_document',
  'kyc.decide',
  'payout.read',
  'payout.batch',
  'payout.release',
  'invoice.read',
  'invoice.manage',
  'discrepancy.manage',
  'fee_rule.manage',
  'role.manage',
  'staff.manage',
  'audit.read',
  'moderation.manage',
  'trust.override',
  'dsr.manage',
  'report.read',
  'team.manage',
  'billing.read',
  'integration.manage',
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export const Permission = {
  creatorRead: 'creator.read',
  creatorReadContact: 'creator.read_contact',
  creatorUpdate: 'creator.update',
  creatorExport: 'creator.export',
  brandRead: 'brand.read',
  brandCreate: 'brand.create',
  brandUpdate: 'brand.update',
  brandVerify: 'brand.verify',
  campaignRead: 'campaign.read',
  campaignCreate: 'campaign.create',
  campaignUpdate: 'campaign.update',
  campaignPublish: 'campaign.publish',
  campaignRequestManage: 'campaign_request.manage',
  applicationRead: 'application.read',
  applicationDecide: 'application.decide',
  applicationExecute: 'application.execute',
  kycRead: 'kyc.read',
  kycViewDocument: 'kyc.view_document',
  kycDecide: 'kyc.decide',
  payoutRead: 'payout.read',
  payoutBatch: 'payout.batch',
  payoutRelease: 'payout.release',
  invoiceRead: 'invoice.read',
  invoiceManage: 'invoice.manage',
  discrepancyManage: 'discrepancy.manage',
  feeRuleManage: 'fee_rule.manage',
  roleManage: 'role.manage',
  staffManage: 'staff.manage',
  auditRead: 'audit.read',
  moderationManage: 'moderation.manage',
  trustOverride: 'trust.override',
  dsrManage: 'dsr.manage',
  reportRead: 'report.read',
  teamManage: 'team.manage',
  billingRead: 'billing.read',
  integrationManage: 'integration.manage',
} as const satisfies Record<string, PermissionKey>;

export type PermissionScope = 'admin' | 'brand';

export interface PermissionMeta {
  key: PermissionKey;
  resource: string;
  action: string;
  label: string;
  description: string;
  scopes: readonly PermissionScope[];
  sensitive: boolean;
}

const A: readonly PermissionScope[] = ['admin'];
const AB: readonly PermissionScope[] = ['admin', 'brand'];

const META: Record<PermissionKey, Omit<PermissionMeta, 'key' | 'resource' | 'action'>> = {
  'creator.read': { label: 'View creators', description: 'Search and view creator profiles (brand-safe fields).', scopes: AB, sensitive: false },
  'creator.read_contact': { label: 'Reveal creator contact', description: 'Reveal creator email / phone / WhatsApp (audited, reason required).', scopes: A, sensitive: true },
  'creator.update': { label: 'Edit creators', description: 'Edit creator profiles, tiers and flags.', scopes: A, sensitive: false },
  'creator.export': { label: 'Export creators', description: 'Export the creator database to XLSX/CSV.', scopes: A, sensitive: true },
  'brand.read': { label: 'View brands', description: 'View brand profiles.', scopes: AB, sensitive: false },
  'brand.create': { label: 'Create brands', description: 'Onboard new brands.', scopes: A, sensitive: false },
  'brand.update': { label: 'Edit brands', description: 'Edit brand profile and settings.', scopes: AB, sensitive: false },
  'brand.verify': { label: 'Verify brands', description: 'Mark a brand as verified (GSTIN checked).', scopes: A, sensitive: false },
  'campaign.read': { label: 'View campaigns', description: 'View campaigns and their reports.', scopes: AB, sensitive: false },
  'campaign.create': { label: 'Create campaigns', description: 'Create campaign drafts.', scopes: AB, sensitive: false },
  'campaign.update': { label: 'Edit campaigns', description: 'Edit campaigns, delegation rules, pause/resume/close.', scopes: AB, sensitive: false },
  'campaign.publish': { label: 'Publish campaigns', description: 'Publish campaigns to creators.', scopes: AB, sensitive: false },
  'campaign_request.manage': { label: 'Campaign requests', description: 'Raise (brand) or handle (admin) managed campaign requests.', scopes: AB, sensitive: false },
  'application.read': { label: 'View applications', description: 'View applicants and application timelines.', scopes: AB, sensitive: false },
  'application.decide': { label: 'Decide applications', description: 'Approve, shortlist or reject applicants.', scopes: AB, sensitive: false },
  'application.execute': { label: 'Execution', description: 'Move applications through execution stages (content, live, completed).', scopes: A, sensitive: false },
  'kyc.read': { label: 'View KYC status', description: 'View creator KYC status and masked details.', scopes: A, sensitive: false },
  'kyc.view_document': { label: 'View KYC documents', description: 'Open KYC document images (step-up, audited).', scopes: A, sensitive: true },
  'kyc.decide': { label: 'Decide KYC', description: 'Approve or reject KYC.', scopes: A, sensitive: true },
  'payout.read': { label: 'View payouts', description: 'View payouts and batches.', scopes: A, sensitive: false },
  'payout.batch': { label: 'Create payout batches', description: 'Assemble payout batches.', scopes: A, sensitive: false },
  'payout.release': { label: 'Release payouts', description: 'Release payout batches to RazorpayX (step-up).', scopes: A, sensitive: true },
  'invoice.read': { label: 'View invoices', description: 'View invoices.', scopes: AB, sensitive: false },
  'invoice.manage': { label: 'Manage invoices', description: 'Issue, void or pay invoices.', scopes: AB, sensitive: false },
  'discrepancy.manage': { label: 'Discrepancies', description: 'Raise and resolve rate discrepancies / penalties.', scopes: A, sensitive: false },
  'fee_rule.manage': { label: 'Fee rules', description: 'Edit commission / agency fee / TDS rules.', scopes: A, sensitive: true },
  'role.manage': { label: 'Manage roles', description: 'Create and edit admin roles (step-up).', scopes: A, sensitive: true },
  'staff.manage': { label: 'Manage staff', description: 'Invite staff and assign roles (step-up).', scopes: A, sensitive: true },
  'audit.read': { label: 'Audit log', description: 'Read the audit log.', scopes: A, sensitive: false },
  'moderation.manage': { label: 'Moderation', description: 'Review contact-leak moderation queue and strikes.', scopes: A, sensitive: false },
  'trust.override': { label: 'Override trust', description: 'Override a creator trust score (audited).', scopes: A, sensitive: true },
  'dsr.manage': { label: 'Privacy requests', description: 'Handle DPDP data-subject requests.', scopes: A, sensitive: true },
  'report.read': { label: 'Reports', description: 'View dashboards and reports.', scopes: AB, sensitive: false },
  'team.manage': { label: 'Manage team', description: 'Invite and manage brand team members.', scopes: ['brand'], sensitive: false },
  'billing.read': { label: 'Billing', description: 'View billing summary and payment history.', scopes: AB, sensitive: false },
  'integration.manage': { label: 'Integrations', description: 'Switch payment / payout / KYC providers per capability (step-up, audited).', scopes: A, sensitive: true },
};

export function parsePermission(key: string): { resource: string; action: string } {
  const idx = key.lastIndexOf('.');
  if (idx <= 0) throw new Error(`Invalid permission key: ${key}`);
  return { resource: key.slice(0, idx), action: key.slice(idx + 1) };
}

export const PERMISSIONS: readonly PermissionMeta[] = PERMISSION_KEYS.map((key) => ({
  key,
  ...parsePermission(key),
  ...META[key],
}));

export function isPermissionKey(value: string): value is PermissionKey {
  return (PERMISSION_KEYS as readonly string[]).includes(value);
}

export const SENSITIVE_PERMISSIONS: readonly PermissionKey[] = PERMISSIONS.filter((p) => p.sensitive).map((p) => p.key);

export const ADMIN_ROLE_LABELS: Record<AdminRole, { name: string; description: string }> = {
  super_admin: { name: 'Super admin', description: 'Full access including roles, staff and fee rules.' },
  brand_onboarding: { name: 'Brand onboarding', description: 'Onboards and verifies brands.' },
  creator_onboarding: { name: 'Creator onboarding', description: 'Onboards creators, edits profiles, checks KYC status.' },
  campaign_support: { name: 'Campaign support', description: 'Builds and runs campaigns for brands, handles campaign requests.' },
  creator_support: { name: 'Creator support', description: 'Helps creators; may reveal contact with a reason.' },
  creator_approval: { name: 'Creator approval', description: 'Approves / shortlists applicants on delegated campaigns.' },
  execution: { name: 'Execution', description: 'Runs content execution: submissions, live links, completion.' },
  finance: { name: 'Finance', description: 'Payouts, invoices, discrepancies and fee rules.' },
  compliance: { name: 'Compliance', description: 'KYC decisions, DPDP requests, audit and moderation.' },
};

export const ADMIN_ROLE_PERMISSIONS: Record<AdminRole, readonly PermissionKey[]> = {
  super_admin: PERMISSION_KEYS.filter((k) => k !== 'team.manage'),
  brand_onboarding: ['brand.read', 'brand.create', 'brand.update', 'brand.verify', 'campaign.read', 'campaign_request.manage', 'report.read', 'billing.read'],
  creator_onboarding: ['creator.read', 'creator.update', 'kyc.read', 'application.read', 'report.read'],
  campaign_support: [
    'brand.read',
    'campaign.read',
    'campaign.create',
    'campaign.update',
    'campaign.publish',
    'campaign_request.manage',
    'application.read',
    'creator.read',
    'report.read',
  ],
  creator_support: ['creator.read', 'creator.read_contact', 'creator.update', 'application.read', 'payout.read', 'kyc.read', 'moderation.manage'],
  creator_approval: ['creator.read', 'campaign.read', 'application.read', 'application.decide', 'report.read'],
  execution: ['creator.read', 'creator.read_contact', 'campaign.read', 'application.read', 'application.execute', 'discrepancy.manage', 'report.read'],
  finance: [
    'brand.read',
    'creator.read',
    'campaign.read',
    'payout.read',
    'payout.batch',
    'payout.release',
    'invoice.read',
    'invoice.manage',
    'discrepancy.manage',
    'fee_rule.manage',
    'integration.manage',
    'billing.read',
    'kyc.read',
    'report.read',
  ],
  compliance: [
    'creator.read',
    'kyc.read',
    'kyc.view_document',
    'kyc.decide',
    'audit.read',
    'dsr.manage',
    'moderation.manage',
    'trust.override',
    'report.read',
  ],
};

export const BRAND_ROLE_LABELS: Record<BrandRole, { name: string; description: string }> = {
  owner: { name: 'Owner', description: 'Full access to the brand workspace, team and billing.' },
  campaign_manager: { name: 'Campaign manager', description: 'Creates and runs campaigns, decides applicants.' },
  analyst: { name: 'Analyst', description: 'Read-only access to campaigns, applicants and reports.' },
  finance: { name: 'Finance', description: 'Billing, invoices and payments.' },
};

export const BRAND_ROLE_PERMISSIONS: Record<BrandRole, readonly PermissionKey[]> = {
  owner: [
    'brand.read',
    'brand.update',
    'campaign.read',
    'campaign.create',
    'campaign.update',
    'campaign.publish',
    'campaign_request.manage',
    'application.read',
    'application.decide',
    'creator.read',
    'report.read',
    'team.manage',
    'billing.read',
    'invoice.read',
    'invoice.manage',
  ],
  campaign_manager: [
    'brand.read',
    'campaign.read',
    'campaign.create',
    'campaign.update',
    'campaign.publish',
    'campaign_request.manage',
    'application.read',
    'application.decide',
    'creator.read',
    'report.read',
  ],
  analyst: ['brand.read', 'campaign.read', 'application.read', 'creator.read', 'report.read'],
  finance: ['brand.read', 'campaign.read', 'report.read', 'billing.read', 'invoice.read', 'invoice.manage'],
};

export const BRAND_SCOPE_CONDITIONS: Partial<Record<string, Record<string, unknown>>> = {
  brand: { id: '${user.brandId}' },
  campaign: { brandId: '${user.brandId}' },
  campaign_request: { brandId: '${user.brandId}' },
  application: { campaign: { is: { brandId: '${user.brandId}' } } },
  invoice: { brandId: '${user.brandId}' },
  report: { brandId: '${user.brandId}' },
  team: { brandId: '${user.brandId}' },
  billing: { brandId: '${user.brandId}' },
};

export const PERMISSION_SUBJECTS: Record<string, string> = {
  creator: 'Creator',
  brand: 'Brand',
  campaign: 'Campaign',
  campaign_request: 'CampaignRequest',
  application: 'Application',
  kyc: 'KycDocument',
  payout: 'Payout',
  invoice: 'Invoice',
  discrepancy: 'Discrepancy',
  fee_rule: 'FeeRule',
  role: 'Role',
  staff: 'StaffProfile',
  audit: 'AuditLog',
  moderation: 'ModerationItem',
  trust: 'TrustScore',
  dsr: 'DsrRequest',
  report: 'Report',
  team: 'BrandMember',
  billing: 'Billing',
  integration: 'IntegrationSetting',
};
