import type {
  ApplicationStatus,
  CreatorTier,
  IntegrationCapability,
  KycDocType,
  KycStatus,
  PayoutStatus,
  RevealReasonCode,
} from '@velvet/api-client';

export const tierOptions: { value: CreatorTier; label: string; hint: string }[] = [
  { value: 'nano', label: 'Nano', hint: '1K–10K' },
  { value: 'micro', label: 'Micro', hint: '10K–100K' },
  { value: 'macro', label: 'Macro', hint: '100K–500K' },
  { value: 'mega', label: 'Mega', hint: '500K–1M' },
  { value: 'celebrity', label: 'Celebrity', hint: '1M+' },
];

export const cityTierOptions = [
  { value: '1', label: 'Tier 1' },
  { value: '2', label: 'Tier 2' },
  { value: '3', label: 'Tier 3' },
];

export const kycStatusOptions: { value: KycStatus; label: string }[] = [
  { value: 'not_started', label: 'Not started' },
  { value: 'pending', label: 'Pending' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'skipped', label: 'Skipped' },
];

export const kycDocLabels: Record<KycDocType, string> = {
  pan: 'PAN card',
  aadhaar: 'Aadhaar (masked)',
  bank_account: 'Bank account',
  cancelled_cheque: 'Cancelled cheque',
  gst: 'GST certificate',
};

export const payoutStatusOptions: { value: PayoutStatus; label: string }[] = [
  { value: 'queued', label: 'Queued' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'processing', label: 'Processing' },
  { value: 'paid', label: 'Paid' },
  { value: 'failed', label: 'Failed' },
  { value: 'reversed', label: 'Reversed' },
];

export const executionStages: { value: ApplicationStatus; label: string }[] = [
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'content_submitted', label: 'Content submitted' },
  { value: 'live', label: 'Live' },
  { value: 'completed', label: 'Completed' },
];

export const revealReasons: { value: RevealReasonCode; label: string }[] = [
  { value: 'execution_coordination', label: 'Execution coordination' },
  { value: 'payout_support', label: 'Payout support' },
  { value: 'kyc_support', label: 'KYC support' },
  { value: 'dispute_resolution', label: 'Dispute resolution' },
  { value: 'creator_request', label: 'Creator request' },
  { value: 'legal_request', label: 'Legal request' },
  { value: 'fraud_investigation', label: 'Fraud investigation' },
];

export const capabilityLabels: Record<IntegrationCapability, { label: string; description: string }> = {
  brand_checkout: { label: 'Brand checkout', description: 'Invoice payments by brands (cards, UPI, netbanking)' },
  payment_links: { label: 'Payment links', description: 'Shareable links for brand invoices' },
  virtual_accounts: { label: 'Virtual accounts', description: 'NEFT/RTGS collection via Smart Collect / Auto Collect' },
  refunds: { label: 'Refunds', description: 'Refunds and penalty credit notes to brands' },
  payouts: { label: 'Creator payouts', description: 'Bank transfers to creators (never switches mid-transfer)' },
  bank_verification: { label: 'Bank verification', description: 'Penny-drop and name match' },
  kyc_pan: { label: 'PAN verification', description: 'PAN status and name match' },
  kyc_gstin: { label: 'GSTIN verification', description: 'GSTIN lookup for creators and brands' },
  kyc_digilocker: { label: 'DigiLocker', description: 'Aadhaar e-KYC via DigiLocker' },
};

export const providerLabels: Record<string, string> = { razorpay: 'Razorpay', cashfree: 'Cashfree' };

export const permissionGroupLabels: Record<string, string> = {
  creator: 'Creators',
  brand: 'Brands',
  campaign: 'Campaigns',
  campaign_request: 'Campaign requests',
  application: 'Applications',
  kyc: 'KYC',
  payout: 'Payouts',
  invoice: 'Invoices',
  discrepancy: 'Discrepancies',
  fee_rule: 'Fee rules',
  integration: 'Integrations',
  role: 'Roles',
  staff: 'Staff',
  audit: 'Audit',
  moderation: 'Moderation',
  trust: 'Trust',
  dsr: 'Privacy',
  report: 'Reports',
  team: 'Team',
  billing: 'Billing',
};

export function labelFor<T extends string>(options: { value: T; label: string }[], value: T | string | null | undefined): string {
  return options.find((o) => o.value === value)?.label ?? (value ? String(value).replace(/_/g, ' ') : '—');
}
