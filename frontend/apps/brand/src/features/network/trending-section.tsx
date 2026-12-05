'use client';

import { useNetworkSuggestions, useSimilarPages, useTrending, type TrendingBrand, type TrendingCreator } from '@velvet/api-client';
import { useAuth } from '@velvet/web-auth';
import { Avatar, GlassCard, SectionTitle, formatCount } from '@velvet/ui';
import { Flame, Hash, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import { routes } from '@/lib/routes';
import { ActorRail, actorHref } from './actor-link';

function RankRow({ item, meta }: { item: TrendingCreator | TrendingBrand; meta: string }) {
  return (
    <li>
      <Link href={actorHref(item)} className="press flex min-w-0 items-center gap-3 rounded-card p-2 hover:bg-surface-muted/60">
        <span className={`w-6 shrink-0 text-center text-label font-bold ${item.rank <= 3 ? 'text-accent-text' : 'text-on-surface-variant'}`}>{item.rank}</span>
        <Avatar src={item.avatarUrl} name={item.name} size={36} kind={item.kind === 'page' ? 'brand' : 'creator'} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-label font-semibold text-on-surface">{item.name}</span>
          <span className="block truncate text-caption text-on-surface-variant">{meta}</span>
        </span>
        {item.newFollowers > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 text-caption font-semibold text-accent-text">
            <TrendingUp className="size-3.5" />+{item.newFollowers}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

export function TrendingSection({ limit = 5, showMore = true }: { limit?: number; showMore?: boolean }) {
  const q = useTrending('all', limit);
  if (!q.data) return null;
  const { creators, brands, hashtags } = q.data;
  if (!creators.length && !brands.length && !hashtags.length) return null;
  return (
    <section aria-label="Trending this week" className="fade-up space-y-3">
      <div className="flex items-center justify-between gap-2">
        <SectionTitle title="Trending this week" />
        {showMore ? (
          <Link href={routes.trending()} className="text-label font-semibold text-accent-text">
            See all
          </Link>
        ) : null}
      </div>
      <div className="stagger-in grid grid-cols-1 gap-3 md:grid-cols-3">
        {brands.length ? (
          <GlassCard radius="xl" padding="md" className="min-w-0 space-y-1">
            <h3 className="flex items-center gap-1.5 text-label font-semibold text-on-surface">
              <Flame className="size-4 text-accent-text" /> Brands
            </h3>
            <ol>
              {brands.map((b) => (
                <RankRow key={b.id} item={b} meta={`${formatCount(b.followersCount)} followers`} />
              ))}
            </ol>
          </GlassCard>
        ) : null}
        {creators.length ? (
          <GlassCard radius="xl" padding="md" className="min-w-0 space-y-1">
            <h3 className="flex items-center gap-1.5 text-label font-semibold text-on-surface">
              <Flame className="size-4 text-accent-text" /> Creators
            </h3>
            <ol>
              {creators.map((c) => (
                <RankRow key={c.id} item={c} meta={`${formatCount(c.followers)} followers${c.city ? ` · ${c.city}` : ''}`} />
              ))}
            </ol>
          </GlassCard>
        ) : null}
        {hashtags.length ? (
          <GlassCard radius="xl" padding="md" className="min-w-0 space-y-2">
            <h3 className="flex items-center gap-1.5 text-label font-semibold text-on-surface">
              <Hash className="size-4 text-accent-text" /> Hashtags
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {hashtags.map((h) => (
                <span key={h.tag} className="max-w-full truncate rounded-full bg-surface-muted px-3 py-1 text-caption font-semibold text-on-surface">
                  #{h.tag} <span className="font-normal text-on-surface-variant">{formatCount(h.posts)}</span>
                </span>
              ))}
            </div>
          </GlassCard>
        ) : null}
      </div>
    </section>
  );
}

export function SuggestedForYou() {
  const { user } = useAuth();
  const enabled = user?.kind === 'creator' || user?.kind === 'brand_member';
  const q = useNetworkSuggestions(enabled);
  if (!enabled || !q.data) return null;
  const mixed = [...q.data.creators.slice(0, 6), ...q.data.pages.slice(0, 4)];
  return <ActorRail title="Suggested for you" actors={mixed} />;
}

export function SimilarBrands({ slug }: { slug: string }) {
  const q = useSimilarPages(slug);
  return <ActorRail title="Similar brands" actors={q.data?.data ?? []} />;
}
