'use client';

import { useRef, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useSlidingIndicator } from '../motion/use-sliding-indicator';

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
}

export interface SegmentedPillsProps<T extends string> {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
  size?: 'md' | 'sm';
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function SegmentedPills<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  fullWidth = false,
  className,
  ariaLabel,
}: SegmentedPillsProps<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const thumb = useSlidingIndicator(ref, '[role="tab"][aria-selected="true"]', `${value}|${options.length}`);
  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'glass relative isolate inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-pill p-1 scrollbar-none',
        fullWidth && 'flex w-full',
        className,
      )}
    >
      {thumb ? (
        <span
          aria-hidden
          data-testid="segment-thumb"
          className="glass-edge depth-1 bg-surface-solid pointer-events-none absolute left-0 top-0 -z-10 rounded-pill bg-surface-solid transition-[transform,width] duration-[var(--dur-spring)] [transition-timing-function:var(--ease-spring)]"
          style={thumb}
        />
      ) : null}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-pill transition-colors duration-150 [&_svg]:size-4 max-[359px]:gap-1 max-[359px]:[&_svg]:hidden',
              size === 'md' ? 'h-11 px-5 text-label max-[359px]:px-3' : 'h-9 px-4 text-caption max-[359px]:px-3',
              fullWidth && 'flex-1',
              active
                ? cn('font-semibold text-on-surface', !thumb && 'bg-surface-solid')
                : 'font-medium text-on-surface-variant hover:text-on-surface',
            )}
          >
            {o.icon}
            {o.label}
            {typeof o.count === 'number' ? (
              <span
                className={cn(
                  'inline-flex h-5 min-w-5 items-center justify-center rounded-pill px-1.5 text-[11px] font-semibold tabular',
                  active ? 'bg-badge text-on-badge' : 'bg-surface-solid/70 text-on-surface-variant',
                )}
              >
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
