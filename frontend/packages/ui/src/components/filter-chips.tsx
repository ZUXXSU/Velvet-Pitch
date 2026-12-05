'use client';

import { Plus, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface FilterChipOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
}

export interface FilterChipsProps<T extends string> {
  options: ReadonlyArray<FilterChipOption<T>>;
  selected: ReadonlyArray<T>;
  onToggle: (value: T) => void;
  onAdd?: () => void;
  addLabel?: string;
  removable?: boolean;
  wrap?: boolean;
  className?: string;
  ariaLabel?: string;
  size?: 'md' | 'sm';
}

export function FilterChips<T extends string>({
  options,
  selected,
  onToggle,
  onAdd,
  addLabel = 'Add filter',
  removable = false,
  wrap = true,
  className,
  ariaLabel,
  size = 'md',
}: FilterChipsProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('flex items-center gap-2', wrap ? 'flex-wrap' : '-my-2.5 overflow-x-auto px-2 py-2.5 scrollbar-none', className)}
    >
      {options.map((o) => {
        const active = selected.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(o.value)}
            className={cn(
              'press glint relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill font-medium [&_svg]:size-4',
              size === 'md' ? 'h-10 px-4 text-label' : 'h-8 px-3 text-caption',
              active ? 'glass-rose chip-pop depth-0' : 'glass-strong depth-0 text-on-surface',
            )}
          >
            {o.icon}
            {o.label}
            {active && removable ? <X aria-hidden className="!size-3.5 opacity-70" /> : null}
          </button>
        );
      })}
      {onAdd ? (
        <button
          type="button"
          onClick={onAdd}
          aria-label={addLabel}
          title={addLabel}
          className={cn(
            'press glint glass-strong depth-0 relative inline-flex shrink-0 items-center justify-center rounded-full text-on-surface',
            size === 'md' ? 'size-10' : 'size-8',
          )}
        >
          <Plus className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
