import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';
import { CountBadge } from './count-badge';

export type CircleIconButtonVariant = 'muted' | 'ink' | 'solid' | 'ghost' | 'accent' | 'danger';
export type CircleIconButtonSize = 'lg' | 'md' | 'sm';

const variantClass: Record<CircleIconButtonVariant, string> = {
  muted: 'glass text-on-surface',
  ink: 'glass-rose',
  solid: 'glass-strong text-on-surface',
  ghost: 'bg-transparent text-on-surface hover:bg-[var(--glass-fill-strong)]',
  accent: 'glass-rose',
  danger: 'glass-strong text-danger',
};

const sizeClass: Record<CircleIconButtonSize, string> = {
  lg: 'size-icon-btn [&_svg]:size-[22px]',
  md: 'size-11 [&_svg]:size-5',
  sm: 'size-9 [&_svg]:size-4',
};

export function circleIconButtonClass(
  variant: CircleIconButtonVariant = 'muted',
  size: CircleIconButtonSize = 'lg',
  className?: string,
): string {
  return cn(
    'press glint icon-3d relative inline-flex shrink-0 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-40',
    variantClass[variant],
    sizeClass[size],
    className,
  );
}

export interface CircleIconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  label: string;
  icon: ReactNode;
  variant?: CircleIconButtonVariant;
  size?: CircleIconButtonSize;
  badge?: number;
}

export function CircleIconButton({
  label,
  icon,
  variant = 'muted',
  size = 'lg',
  badge,
  className,
  type = 'button',
  ...props
}: CircleIconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} className={circleIconButtonClass(variant, size, className)} {...props}>
      {icon}
      {badge ? <CountBadge count={badge} className="absolute -right-0.5 -top-0.5" /> : null}
    </button>
  );
}
