import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface StatPillProps {
  icon?: ReactNode;
  value: ReactNode;
  label?: string;
  variant?: 'glass' | 'solid' | 'ink';
  className?: string;
}

export function StatPill({ icon, value, label, variant = 'glass', className }: StatPillProps) {
  return (
    <span
      title={label}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-pill px-3 text-label font-semibold tabular [&_svg]:size-4',
        variant === 'glass' && 'glass-strong depth-0 text-on-surface',
        variant === 'solid' && 'glass-edge depth-0 bg-surface-solid text-on-surface',
        variant === 'ink' && 'glass-rose depth-0',
        className,
      )}
    >
      {icon}
      <span>{value}</span>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
