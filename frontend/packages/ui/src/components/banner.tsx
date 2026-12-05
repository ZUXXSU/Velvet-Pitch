import { AlertTriangle, Info, Lock, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface BannerProps {
  tone?: 'info' | 'warning' | 'danger' | 'success' | 'locked';
  title?: ReactNode;
  children?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

const toneStyles = {
  info: 'bg-info-soft text-info',
  warning: 'bg-warning-soft text-[color-mix(in_oklab,var(--warning)_70%,var(--on-surface))]',
  danger: 'bg-danger-soft text-danger',
  success: 'bg-success-soft text-[color-mix(in_oklab,var(--success)_72%,var(--on-surface))]',
  locked: 'bg-danger-soft text-danger',
} as const;

const defaultIcon = {
  info: <Info />,
  warning: <AlertTriangle />,
  danger: <AlertTriangle />,
  success: <ShieldCheck />,
  locked: <Lock />,
} as const;

export function Banner({ tone = 'info', title, children, icon, action, className }: BannerProps) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'note'} className={cn('glass-edge fade-in icon-3d flex items-start gap-3 rounded-[20px] px-4 py-3', toneStyles[tone], className)}>
      <span className="mt-0.5 shrink-0 [&_svg]:size-[18px]">{icon ?? defaultIcon[tone]}</span>
      <div className="min-w-0 flex-1 text-label">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title && 'mt-0.5 opacity-90')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
