'use client';

import type { BrandPage } from '@velvet/api-client';
import { ImageWithFallback, PillButton, pillButtonClass, categoryCover, formatCount, PageAvatar } from '@velvet/ui';
import { BadgeCheck, Heart, Plus } from 'lucide-react';
import { Stars } from '@/features/trust/stars';
import { TierBadge } from '@/features/trust/tier-badge';
import type { ReactNode } from 'react';
import { useAuth } from '@velvet/web-auth';
import Link from 'next/link';
import { routes } from '@/lib/routes';

function useViewerKind(): 'brand' | 'creator' | 'anonymous' | 'loading' {
  let auth: ReturnType<typeof useAuth> | null = null;
  try {
    auth = useAuth();
  } catch {
    auth = null;
  }
  if (!auth) return 'creator';
  if (auth.status !== 'authenticated') return auth.status;
  return auth.user?.kind === 'creator' ? 'creator' : 'brand';
}

export function PageHero({
  page,
  onToggleFollow,
  following,
  busy,
  actions,
}: {
  page: BrandPage;
  onToggleFollow?: () => void;
  following?: boolean;
  busy?: boolean;
  actions?: ReactNode;
}) {
  const viewer = useViewerKind();
  return (
    <section aria-label={page.name} className="glass fade-up overflow-hidden rounded-card-xl">
      <div className="relative aspect-[3/1] min-h-36 sm:min-h-44">
        <ImageWithFallback src={page.coverUrl} fallback={categoryCover(page.categoryKey)} alt={`${page.name} cover`} fill priority />
      </div>
      <div className="relative px-4 pb-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="pop-in -mt-12 shrink-0 rounded-full bg-surface-solid p-1 shadow-[var(--shadow-soft)] ring-4 ring-surface-solid/60 sm:-mt-14">
            <PageAvatar page={page} size={96} />
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 max-[479px]:w-full max-[479px]:justify-start">
            {actions}
            {onToggleFollow && viewer === 'anonymous' ? (
              <Link href={routes.login} className={pillButtonClass({ variant: 'ink', size: 'sm' })}>
                <Plus className="size-4" /> Follow
              </Link>
            ) : onToggleFollow && viewer === 'creator' ? (
              <PillButton
                size="sm"
                variant={following ? 'secondary' : 'ink'}
                loading={busy}
                aria-pressed={!!following}
                trailingIcon={null}
                className="transition-transform duration-150 motion-safe:active:scale-95"
                leadingIcon={following ? <Heart key="on" className="fill-current motion-safe:animate-[pop-in_.35s_var(--ease-spring)]" /> : <Plus key="off" />}
                onClick={onToggleFollow}
              >
                {following ? 'Following' : 'Follow'}
              </PillButton>
            ) : null}
          </div>
        </div>
        <h1 className="mt-4 flex min-w-0 flex-wrap items-center gap-2 break-words text-h1 text-on-surface">
          {page.name}
          {page.verified ? <BadgeCheck aria-label="Verified" className="size-6 text-accent" /> : null}
          {page.verified && page.tier === 'verified' ? null : <TierBadge tier={page.tier} />}
        </h1>
        <p className="mt-1 break-words text-label text-on-surface-variant">
          @{page.slug} · <span className="tabular">{formatCount(page.followersCount)}</span> followers ·{' '}
          <span className="tabular">{page.campaignsCount}</span> live
        </p>
        {page.rating?.count ? (
          <p className="mt-2 flex items-center gap-2 text-label text-on-surface-variant">
            <Stars value={page.rating.average} /> <span className="tabular">{page.rating.average?.toFixed(1)}</span> · {page.rating.count}{' '}
            reviews
          </p>
        ) : null}
        {page.bio ? <p className="mt-4 max-w-2xl whitespace-pre-line text-body text-on-surface">{page.bio}</p> : null}
      </div>
    </section>
  );
}

export function PageHeroSkeleton() {
  return (
    <div data-testid="page-hero-skeleton" aria-hidden className="glass overflow-hidden rounded-card-xl">
      <div className="shimmer aspect-[3/1] min-h-36 bg-surface-muted sm:min-h-44" />
      <div className="space-y-3 px-4 pb-6 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div className="shimmer -mt-12 size-26 rounded-full border-4 border-surface-solid bg-surface-muted sm:-mt-14" />
          <div className="flex gap-2">
            <div className="shimmer h-9 w-20 rounded-pill bg-surface-muted" />
            <div className="shimmer h-9 w-24 rounded-pill bg-surface-muted" />
          </div>
        </div>
        <div className="shimmer h-6 w-1/3 rounded-pill bg-surface-muted" />
        <div className="shimmer h-4 w-1/2 rounded-pill bg-surface-muted" />
        <div className="shimmer h-4 w-3/4 rounded-pill bg-surface-muted" />
      </div>
    </div>
  );
}
