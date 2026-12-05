'use client';

import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRef, type ComponentType, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useSlidingIndicator } from '../motion/use-sliding-indicator';
import { CountBadge } from './count-badge';

export interface PillNavItem {
  key: string;
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  railOnly?: boolean;
}

export type NavLinkComponent = ComponentType<{
  href: string;
  className?: string;
  'aria-label'?: string;
  'aria-current'?: 'page' | undefined;
  title?: string;
  children: ReactNode;
}>;

export interface FloatingPillNavProps {
  items: PillNavItem[];
  activeKey: string | null;
  linkComponent?: NavLinkComponent;
  railHeader?: ReactNode;
  railFooter?: ReactNode;
  className?: string;
  ariaLabel?: string;
}

function NavCircle({
  item,
  active,
  LinkComp,
  size,
  indicated,
}: {
  item: PillNavItem;
  active: boolean;
  LinkComp: NavLinkComponent;
  size: 'mobile' | 'rail';
  indicated: boolean;
}) {
  const Icon = item.icon;
  return (
    <LinkComp
      href={item.href}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      title={item.label}
      className={cn(
        'group/nav icon-3d relative z-10 flex shrink-0 items-center justify-center rounded-full transition-colors duration-200',
        size === 'mobile' ? 'size-nav-item max-[359px]:size-11' : 'size-12',
        active ? cn('text-white', !indicated && 'glass-rose') : 'text-on-surface hover:bg-[var(--glass-fill-strong)]',
      )}
    >
      <Icon className={size === 'mobile' ? 'size-[22px]' : 'size-5'} strokeWidth={active ? 2.2 : 1.8} />
      {item.badge ? <CountBadge count={item.badge} tone="accent" className="absolute -right-0.5 -top-0.5" /> : null}
      {size === 'rail' ? (
        <span data-overflow-tooltip className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-10 -translate-y-1/2 whitespace-nowrap glass-ink rounded-pill px-3 py-1.5 text-caption font-medium opacity-0 transition-opacity duration-150 group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100">
          {item.label}
        </span>
      ) : null}
    </LinkComp>
  );
}

export function FloatingPillNav({
  items,
  activeKey,
  linkComponent,
  railHeader,
  railFooter,
  className,
  ariaLabel = 'Primary',
}: FloatingPillNavProps) {
  const LinkComp = (linkComponent ?? Link) as NavLinkComponent;
  const mobileItems = items.filter((i) => !i.railOnly).slice(0, 5);
  const mobileRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const mobileThumb = useSlidingIndicator(mobileRef, '[aria-current="page"]', activeKey);
  const railThumb = useSlidingIndicator(railRef, '[aria-current="page"]', activeKey);
  const thumbClass =
    'glass-rose depth-1 pointer-events-none absolute left-0 top-0 z-0 rounded-full transition-[transform,width,height,opacity] duration-[var(--dur-spring)] [transition-timing-function:var(--ease-spring)]';
  return (
    <>
      <nav
        aria-label={ariaLabel}
        className={cn(
          'fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 pb-[env(safe-area-inset-bottom)] lg:hidden',
          className,
        )}
      >
        <div ref={mobileRef} className="glass-strong depth-3 relative flex h-nav max-w-full items-center gap-2.5 rounded-pill px-2.5 max-[359px]:gap-1.5 max-[359px]:px-2">
          {mobileThumb ? <span aria-hidden data-testid="nav-indicator" className={thumbClass} style={mobileThumb} /> : null}
          {mobileItems.map((item) => (
            <NavCircle key={item.key} item={item} active={item.key === activeKey} LinkComp={LinkComp} size="mobile" indicated={mobileThumb !== null} />
          ))}
        </div>
      </nav>
      <nav
        aria-label={ariaLabel}
        className={cn(
          'glass-strong depth-3 fixed left-5 top-1/2 z-40 hidden max-h-[calc(100dvh-40px)] -translate-y-1/2 flex-col items-center gap-2 rounded-pill px-2 py-3 lg:flex',
          className,
        )}
      >
        {railHeader ? <div className="mb-1 flex flex-col items-center">{railHeader}</div> : null}
        <div ref={railRef} className="relative flex flex-col items-center gap-2">
          {railThumb ? <span aria-hidden className={thumbClass} style={railThumb} /> : null}
          {items.map((item) => (
            <NavCircle key={item.key} item={item} active={item.key === activeKey} LinkComp={LinkComp} size="rail" indicated={railThumb !== null} />
          ))}
        </div>
        {railFooter ? <div className="mt-1 flex flex-col items-center gap-2 border-t border-outline pt-3">{railFooter}</div> : null}
      </nav>
    </>
  );
}
