'use client';

import { boostsApi, type FeedItem, type Match } from '@velvet/api-client';
import {
  BrandedCover,
  ImageWithFallback,
  TypeBadge,
  categoryCover,
  cn,
  formatCount,
  formatDate,
  formatPaise,
  formatRelative,
  PageAvatar,
} from '@velvet/ui';
import { BadgeCheck, Bookmark, CalendarDays, Users } from 'lucide-react';
import Link from 'next/link';
import { routes } from '@/lib/routes';
import { MatchChip } from '@/features/discovery/match-chip';

export function feedValue(f: Pick<FeedItem, 'type' | 'budgetPaise' | 'productValuePaise'>): string {
  const v = f.type === 'paid' ? f.budgetPaise : f.productValuePaise;
  return typeof v === 'number' ? `${formatPaise(v)}${f.type === 'barter' ? ' value' : ''} / creator` : '—';
}

export function FeedCard({
  item,
  onToggleSave,
  priority,
  href,
  match,
  onMatch,
}: {
  item: FeedItem;
  onToggleSave?: (item: FeedItem) => void;
  priority?: boolean;
  href?: string;
  match?: Match;
  onMatch?: (item: FeedItem, match: Match) => void;
}) {
  const author = item.page ?? {
    name: item.brand.name,
    logoUrl: item.brand.logoUrl,
    verified: item.brand.verified,
    slug: null as string | null,
    categoryKey: item.categoryKey,
    avatarFallback: undefined as { initials: string; seed?: number; hue?: number } | undefined,
  };
  const authorBody = (
    <>
      <PageAvatar page={author} size={44} />
      <span className="min-w-0">
        <span className="flex items-center gap-1 truncate text-label font-semibold text-on-surface">
          <span className="truncate">{author.name}</span>
          {author.verified ? <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-accent" /> : null}
        </span>
        <span className="block text-caption text-on-surface-variant">{formatRelative(item.publishedAt)}</span>
      </span>
    </>
  );
  return (
    <article
      aria-label={item.title}
      className={cn(
        'glass press group relative overflow-hidden rounded-card-xl transition-transform duration-300 hover:-translate-y-0.5',
        item.sponsored && 'ring-2 ring-gold/60 shadow-[0_18px_40px_rgba(242,196,109,0.28)]',
      )}
      onClickCapture={() => {
        if (item.sponsored && item.boostId) void boostsApi.event(item.boostId, 'click').catch(() => undefined);
      }}
    >
      <header className="relative z-10 flex items-center gap-3 p-4">
        {author.slug ? (
          <Link href={routes.publicPage(author.slug)} className="flex min-w-0 flex-1 items-center gap-3 rounded-pill">
            {authorBody}
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3">{authorBody}</div>
        )}
        {onToggleSave ? (
          <button
            type="button"
            aria-pressed={item.saved}
            aria-label={item.saved ? 'Unsave opportunity' : 'Save opportunity'}
            onClick={() => onToggleSave(item)}
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-full transition-[transform,background-color] active:scale-90',
              item.saved ? 'bg-accent-soft text-accent' : 'text-on-surface-variant hover:bg-accent-soft/60',
            )}
          >
            <Bookmark className={cn('size-5', item.saved && 'pop-in fill-current')} />
          </button>
        ) : null}
      </header>
      <div className="relative aspect-video overflow-hidden">
        {item.coverUrl ? (
          <ImageWithFallback
            src={item.coverUrl}
            fallback={categoryCover(item.categoryKey)}
            alt={item.title}
            fill
            priority={priority}
            className="transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <BrandedCover seed={author.avatarFallback?.hue ?? author.avatarFallback?.seed ?? item.page?.id ?? item.brand.id} label={author.name} className="transition-transform duration-500 group-hover:scale-[1.03]" />
        )}
        <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <TypeBadge type={item.type} />
          {item.urgent ? <span className="pop-in rounded-pill bg-live px-2.5 py-0.5 text-caption font-semibold text-white shadow">Urgent</span> : null}
          {item.featured ? <span className="pearl pop-in rounded-pill bg-gold px-2.5 py-0.5 text-caption font-semibold text-[#3a0f2e]">Featured</span> : null}
        </span>
        {match ? <MatchChip match={match} onClick={onMatch ? () => onMatch(item, match) : undefined} className="absolute bottom-3 left-3 shadow" /> : null}
        {item.sponsored ? (
          <span data-sponsored className="glass-ink absolute right-3 top-3 rounded-pill shadow-none px-2.5 py-0.5 text-caption font-semibold">
            {item.label ?? 'Sponsored'}
          </span>
        ) : null}
      </div>
      <div className="space-y-3 p-4">
        <h3 className="text-title text-on-surface">
          {href ? (
            <Link href={href} className="after:absolute after:inset-0 hover:text-accent-text">
              {item.title}
            </Link>
          ) : (
            item.title
          )}
        </h3>
        {item.hasApplied ? (
          <span className="pop-in inline-flex rounded-pill bg-success-soft px-3 py-1 text-caption font-semibold text-success">Applied</span>
        ) : null}
        <p className="text-label font-semibold tabular text-on-surface">{feedValue(item)}</p>
        {item.deliverables.length ? (
          <ul aria-label="Deliverables" className="flex flex-wrap gap-2">
            {item.deliverables.map((d) => (
              <li key={d} className="pearl rounded-pill bg-chip px-3 py-1 text-caption text-on-surface">
                {d}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-on-surface-variant">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3.5" /> Deadline {formatDate(item.deadline)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" /> {formatCount(item.applicantsCount)} applied · {item.slotsFilled}/{item.slots} slots
          </span>
        </div>
      </div>
    </article>
  );
}

export function FeedCardSkeleton() {
  return (
    <div data-testid="feed-skeleton" aria-hidden className="glass overflow-hidden rounded-card-xl">
      <div className="flex items-center gap-3 p-4">
        <div className="shimmer size-11 rounded-full bg-surface-muted" />
        <div className="flex-1 space-y-2">
          <div className="shimmer h-3 w-1/3 rounded-pill bg-surface-muted" />
          <div className="shimmer h-3 w-1/5 rounded-pill bg-surface-muted" />
        </div>
      </div>
      <div className="shimmer aspect-video bg-surface-muted" />
      <div className="space-y-2 p-4">
        <div className="shimmer h-4 w-2/3 rounded-pill bg-surface-muted" />
        <div className="shimmer h-3 w-1/2 rounded-pill bg-surface-muted" />
      </div>
    </div>
  );
}
