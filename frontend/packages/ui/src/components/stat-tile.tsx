import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { toneClass, type Tone } from './status-chip';
import { CountUp } from '../motion/count-up';

export interface StatTileProps {
  icon?: ReactNode;
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  delta?: { value: string; positive: boolean } | null;
  tone?: Tone;
  className?: string;
  loading?: boolean;
}

export function StatTile({ icon, label, value, hint, delta, tone = 'accent', className, loading }: StatTileProps) {
  return (
    <div className={cn('card-solid flex min-w-0 flex-col gap-3 rounded-card p-5', className)}>
      <div className="flex items-center justify-between gap-2">
        {icon ? (
          <span className={cn('glass-edge depth-0 icon-3d pop-in flex size-11 items-center justify-center rounded-full [&_svg]:size-5', toneClass[tone])}>{icon}</span>
        ) : (
          <span />
        )}
        {delta ? (
          <span
            className={cn(
              'glass-edge rounded-pill px-2 py-0.5 text-[11px] font-semibold tabular',
              delta.positive ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
            )}
          >
            {delta.value}
          </span>
        ) : null}
      </div>
      <div className="min-w-0">
        {loading ? (
          <span className="block h-8 w-24 rounded-pill animate-shimmer" />
        ) : (
          <p className="truncate text-h1 tabular text-on-surface">{typeof value === 'number' || typeof value === 'string' ? <CountUp value={value} /> : value}</p>
        )}
        <p className="mt-1 truncate text-caption text-on-surface-variant">{label}</p>
        {hint ? <p className="mt-0.5 truncate text-caption text-on-surface-variant/80">{hint}</p> : null}
      </div>
    </div>
  );
}
