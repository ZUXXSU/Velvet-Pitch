import { ArrowRight } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Spinner } from './spinner';

export type PillButtonVariant = 'ink' | 'secondary' | 'ghost' | 'danger' | 'accent';
export type PillButtonSize = 'lg' | 'md' | 'sm';

interface PillClassOptions {
  variant?: PillButtonVariant;
  size?: PillButtonSize;
  fullWidth?: boolean;
  withChip?: boolean;
  className?: string;
}

const variantClass: Record<PillButtonVariant, string> = {
  ink: 'glass-rose',
  secondary: 'glass-strong text-on-surface',
  ghost: 'bg-transparent text-on-surface hover:bg-[var(--glass-fill-strong)]',
  danger: 'glass-danger',
  accent: 'glass-rose',
};

const chipClass: Record<PillButtonVariant, string> = {
  ink: 'glass-flat !bg-white/90 text-accent-text dark:!bg-white/20 dark:text-white',
  secondary: 'glass-flat text-on-surface',
  ghost: 'glass-flat text-on-surface',
  danger: 'glass-flat !bg-white/20 text-white',
  accent: 'glass-flat !bg-white/20 text-white',
};

export function pillButtonClass({ variant = 'ink', size = 'lg', fullWidth, withChip = false, className }: PillClassOptions = {}): string {
  return cn(
    'press glint icon-3d group relative inline-flex select-none items-center justify-between gap-3 rounded-pill font-semibold disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45',
    variantClass[variant],
    size === 'lg' && (withChip ? 'h-cta pl-7 pr-1.5 text-body' : 'h-cta px-7 text-body'),
    size === 'md' && (withChip ? 'h-12 pl-5 pr-1 text-label' : 'h-12 px-5 text-label'),
    size === 'sm' && 'h-10 px-4 text-label',
    !withChip && 'justify-center',
    fullWidth && 'w-full',
    className,
  );
}

export interface PillButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  children: ReactNode;
  variant?: PillButtonVariant;
  size?: PillButtonSize;
  trailingIcon?: ReactNode | null;
  leadingIcon?: ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
}

export function PillButton({
  children,
  variant = 'ink',
  size = 'lg',
  trailingIcon,
  leadingIcon,
  loading = false,
  fullWidth = false,
  disabled,
  className,
  type = 'button',
  ...props
}: PillButtonProps) {
  const icon = trailingIcon === undefined ? <ArrowRight /> : trailingIcon;
  const withChip = size !== 'sm' && icon !== null;
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={pillButtonClass({ variant, size, fullWidth, withChip, className })}
      {...props}
    >
      <span className="flex min-w-0 items-center gap-2 truncate [&_svg]:size-[18px] [&_svg]:shrink-0">
        {leadingIcon}
        <span className="truncate">{children}</span>
      </span>
      {withChip ? (
        <span
          aria-hidden
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-full transition-transform duration-200 [transition-timing-function:var(--ease-spring)] group-hover:translate-x-0.5 group-hover:-rotate-12',
            size === 'lg' ? 'size-cta-chip [&_svg]:size-5' : 'size-10 [&_svg]:size-4',
            chipClass[variant],
          )}
        >
          {loading ? <Spinner className="size-4" /> : icon}
        </span>
      ) : loading ? (
        <Spinner className="size-4" />
      ) : size === 'sm' && icon ? (
        <span aria-hidden className="[&_svg]:size-4">
          {icon}
        </span>
      ) : null}
    </button>
  );
}
