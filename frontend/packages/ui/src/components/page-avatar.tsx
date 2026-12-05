'use client';

import { BadgeCheck } from 'lucide-react';
import { cn } from '../lib/cn';
import { Avatar } from './avatar';

export interface PageAvatarPage {
  id?: string;
  slug?: string | null;
  name: string;
  logoUrl?: string | null;
  verified?: boolean;
  categoryKey?: string | null;
  avatarFallback?: { initials?: string; seed?: number; hue?: number } | null;
}

export interface PageAvatarProps {
  page: PageAvatarPage;
  size?: number;
  className?: string;
  showVerified?: boolean;
}

export function PageAvatar({ page, size = 48, className, showVerified = true }: PageAvatarProps) {
  const badge = Math.max(14, Math.round(size * 0.34));
  return (
    <span className={cn('relative inline-flex shrink-0', className)} style={{ width: size, height: size }} data-page-avatar>
      <Avatar
        src={page.logoUrl}
        name={page.name}
        size={size}
        kind="brand"
        fallback={page.avatarFallback}
        seedKey={page.id ?? page.slug ?? page.name}
        category={page.categoryKey ?? null}
        className="ring-2 ring-white shadow-[0_4px_14px_rgba(214,39,127,0.22)] dark:ring-white/70"
      />
      {showVerified && page.verified ? (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-surface-solid text-accent shadow-sm"
          style={{ width: badge, height: badge }}
        >
          <BadgeCheck aria-label="Verified" style={{ width: badge - 2, height: badge - 2 }} />
        </span>
      ) : null}
    </span>
  );
}
