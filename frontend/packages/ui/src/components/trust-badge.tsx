import { BadgeCheck } from 'lucide-react';
import { cn } from '../lib/cn';
import { toneClass, type Tone } from './status-chip';

export type TrustBand = 'excellent' | 'good' | 'review' | 'high_risk' | 'unverified';

const bandTone: Record<TrustBand, Tone> = {
  excellent: 'success',
  good: 'info',
  review: 'warning',
  high_risk: 'danger',
  unverified: 'neutral',
};

export function trustBandFromScore(score: number): TrustBand {
  if (score >= 80) return 'excellent';
  if (score >= 65) return 'good';
  if (score >= 45) return 'review';
  return 'high_risk';
}

export interface TrustBadgeProps {
  score?: number | null;
  band?: TrustBand;
  className?: string;
  showLabel?: boolean;
}

export function TrustBadge({ score, band, className, showLabel = true }: TrustBadgeProps) {
  const b = band ?? (score == null ? 'unverified' : trustBandFromScore(score));
  const value = Math.round(score ?? 0);
  return (
    <span
      title={`Trust score ${b === 'unverified' ? '—' : value} (${b.replace('_', ' ')})`}
      className={cn(
        'glass-edge icon-3d inline-flex h-6 items-center gap-1 rounded-pill px-2.5 text-[11px] font-semibold tabular',
        toneClass[bandTone[b]],
        className,
      )}
    >
      <BadgeCheck aria-hidden className="size-3.5" />
      {showLabel ? 'Trust ' : null}
      {b === 'unverified' ? '—' : value}
    </span>
  );
}
