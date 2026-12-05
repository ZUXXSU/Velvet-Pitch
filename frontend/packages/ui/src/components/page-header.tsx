'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useScrolled } from '../motion/use-scrolled';
import { CircleIconButton, circleIconButtonClass } from './circle-icon-button';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  backHref?: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
  align?: 'center' | 'start';
  sticky?: boolean;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  backHref,
  onBack,
  backLabel = 'Back',
  actions,
  align = 'center',
  sticky = false,
  className,
}: PageHeaderProps) {
  const scrolled = useScrolled(8, sticky);
  const stickyClass = sticky
    ? cn(
        'sticky top-2 z-30 rounded-card px-2 transition-[padding,background-color,box-shadow] duration-[var(--dur-enter-sm)] [transition-timing-function:var(--ease-enter)]',
        scrolled ? 'glass py-1' : 'py-2',
      )
    : 'py-2';
  const back = backHref ? (
    <Link href={backHref} aria-label={backLabel} title={backLabel} className={circleIconButtonClass('muted', 'lg')}>
      <ChevronLeft />
    </Link>
  ) : onBack ? (
    <CircleIconButton label={backLabel} icon={<ChevronLeft />} onClick={onBack} />
  ) : null;

  if (align === 'start') {
    return (
      <header data-scrolled={scrolled || undefined} className={cn('flex flex-wrap items-center gap-3', stickyClass, className)}>
        {back}
        <div className="min-w-0 flex-1 basis-48">
          <h1 title={typeof title === 'string' ? title : undefined} className={cn('fade-up line-clamp-2 origin-left break-words text-h1 text-on-surface transition-transform duration-[var(--dur-enter-sm)]', sticky && scrolled && 'scale-[0.86]')}>{title}</h1>
          {subtitle ? <p className="mt-0.5 text-body text-on-surface-variant">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
    );
  }

  return (
    <header data-scrolled={scrolled || undefined} className={cn('grid grid-cols-[auto_1fr_auto] items-center gap-3', stickyClass, className)}>
      <div className="flex min-w-icon-btn items-center">{back}</div>
      <div className="min-w-0 text-center">
        <h1 className={cn('fade-up truncate text-h2 text-on-surface transition-transform duration-[var(--dur-enter-sm)]', sticky && scrolled && 'scale-[0.9]')}>{title}</h1>
        {subtitle ? <p className="truncate text-caption text-on-surface-variant">{subtitle}</p> : null}
      </div>
      <div className="flex min-w-icon-btn items-center justify-end gap-2">{actions}</div>
    </header>
  );
}

export function SectionTitle({ title, action, className }: { title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 mt-6 flex items-center justify-between gap-3 px-1', className)}>
      <h2 className="flex items-center gap-2 text-title text-on-surface">
        <span aria-hidden className="pop-in text-caption text-accent-text">✦</span>
        {title}
      </h2>
      {action}
    </div>
  );
}
