import type { EnforcementStatus, ReportReason, ReportTarget } from '@velvet/api-client';

export const reportReasons: { value: ReportReason; label: string }[] = [
  { value: 'fraud', label: 'Fraud' },
  { value: 'non_payment', label: 'Non-payment' },
  { value: 'fake_followers', label: 'Fake followers' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'ip', label: 'IP infringement' },
  { value: 'spam', label: 'Spam' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'contact_leak', label: 'Contact leak' },
  { value: 'other', label: 'Other' },
];

export const reportTargets: { value: ReportTarget; label: string }[] = [
  { value: 'page', label: 'Page' },
  { value: 'campaign', label: 'Campaign' },
  { value: 'creator', label: 'Creator' },
  { value: 'brand', label: 'Brand' },
  { value: 'review', label: 'Review' },
  { value: 'content', label: 'Content' },
];

export const enforcementStatusLabel: Record<EnforcementStatus, string> = {
  pending_approval: 'Needs 2nd admin',
  applied: 'Applied',
  cancelled: 'Cancelled',
  overturned: 'Overturned',
};

export const enforcementTone: Record<EnforcementStatus, string> = {
  pending_approval: 'pending',
  applied: 'rejected',
  cancelled: 'draft',
  overturned: 'completed',
};

export function reasonLabel(r: string): string {
  return reportReasons.find((x) => x.value === r)?.label ?? r.replace(/_/g, ' ');
}

export function slaLabel(dueAt: string, overdue: boolean, now = Date.now()): string {
  const ms = new Date(dueAt).getTime() - now;
  if (overdue || ms <= 0) return 'Overdue';
  const h = Math.floor(ms / 3600_000);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h left` : `${Math.max(1, h)}h left`;
}
