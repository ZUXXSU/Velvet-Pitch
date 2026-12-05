import { cn } from '../lib/cn';

export interface CountBadgeProps {
  count: number;
  max?: number;
  showZero?: boolean;
  className?: string;
  tone?: 'default' | 'accent' | 'live';
}

export function CountBadge({ count, max = 99, showZero = false, className, tone = 'default' }: CountBadgeProps) {
  if (!showZero && count <= 0) return null;
  const label = count > max ? `${max}+` : String(count);
  return (
    <span
      className={cn(
        'glass-edge depth-0 pop-in inline-flex h-5 min-w-5 items-center justify-center rounded-pill px-1.5 text-[11px] font-semibold leading-none tabular',
        tone === 'default' && 'bg-badge text-on-badge',
        tone === 'accent' && 'bg-accent text-white',
        tone === 'live' && 'bg-live text-white',
        className,
      )}
      aria-label={`${label} new`}
    >
      {label}
    </span>
  );
}
