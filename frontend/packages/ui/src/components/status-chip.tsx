import { cn } from '../lib/cn';
import { titleCase } from '../lib/format';

export type Tone = 'info' | 'warning' | 'success' | 'danger' | 'neutral' | 'barter' | 'accent' | 'live';

export const toneClass: Record<Tone, string> = {
  info: 'bg-info-soft text-info ring-info/30',
  warning: 'bg-warning-soft text-[color-mix(in_oklab,var(--warning)_70%,var(--on-surface))] ring-warning/35',
  success: 'bg-success-soft text-[color-mix(in_oklab,var(--success)_72%,var(--on-surface))] ring-success/35',
  danger: 'bg-danger-soft text-danger ring-danger/30',
  neutral: 'bg-neutral-soft text-on-surface-variant ring-outline',
  barter: 'bg-barter-soft text-barter ring-barter/30',
  accent: 'bg-accent-soft text-accent-text ring-accent/30',
  live: 'bg-live text-white ring-live',
};

export const statusTone: Record<string, Tone> = {
  applied: 'info',
  under_review: 'info',
  shortlisted: 'warning',
  content_submitted: 'info',
  live: 'success',
  completed: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
  draft: 'neutral',
  pending_review: 'warning',
  paused: 'warning',
  cancelled: 'danger',
  paid: 'success',
  pending: 'warning',
  processing: 'info',
  queued: 'neutral',
  failed: 'danger',
  reversed: 'danger',
  on_hold: 'warning',
  void: 'neutral',
  barter: 'barter',
  verified: 'success',
  not_started: 'neutral',
  skipped: 'neutral',
  running: 'info',
  done: 'success',
  active: 'success',
  invited: 'info',
  expired: 'neutral',
};

const labelOverride: Record<string, string> = {
  under_review: 'Under review',
  content_submitted: 'Content submitted',
  pending_review: 'Pending review',
  on_hold: 'On hold',
  not_started: 'Not started',
};

export interface StatusChipProps {
  status: string;
  label?: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function StatusChip({ status, label, className, size = 'sm' }: StatusChipProps) {
  const key = status.toLowerCase();
  const tone = statusTone[key] ?? 'neutral';
  return (
    <span
      className={cn(
        'glass-edge inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill font-semibold',
        size === 'sm' ? 'h-6 px-2.5 text-[11px]' : 'h-8 px-3 text-label',
        toneClass[tone],
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label ?? labelOverride[key] ?? titleCase(key)}
    </span>
  );
}

export function TypeBadge({ type, className }: { type: 'paid' | 'barter' | string; className?: string }) {
  const paid = type.toLowerCase() === 'paid';
  return (
    <span
      className={cn(
        'glass-edge inline-flex h-6 items-center rounded-pill px-2.5 text-[11px] font-bold uppercase tracking-wide',
        'bg-[var(--glass-fill-solid)] backdrop-blur-md', paid ? 'text-[color-mix(in_oklab,var(--success)_72%,var(--on-surface))]' : 'text-[color-mix(in_oklab,var(--barter)_78%,var(--on-surface))]',
        className,
      )}
    >
      {paid ? 'Paid' : 'Barter'}
    </span>
  );
}
