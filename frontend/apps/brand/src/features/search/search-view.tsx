'use client';

import { useSearch, type SearchType } from '@velvet/api-client';
import { EmptyState, ErrorState, PageHeader, SectionTitle, SegmentedPills, SkeletonList, formatCount, PageAvatar, Avatar } from '@velvet/ui';
import { BadgeCheck } from 'lucide-react';
import Link from 'next/link';
import { parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { FeedCard } from '@/features/feed/feed-card';
import { SearchBar } from './search-bar';
import { routes } from '@/lib/routes';
import { TrendingSection } from '@/features/network/trending-section';
import { SponsoredSearchStrip } from '@/features/growthpush/sponsored-strip';

const typeValues = ['all', 'pages', 'campaigns', 'creators'] as const;

export function SearchView({ campaignHref, showCreators = false }: { campaignHref?: (id: string) => string; showCreators?: boolean }) {
  const [q, setQ] = useQueryState('q', parseAsString.withDefault(''));
  const [type, setType] = useQueryState('type', parseAsStringLiteral(typeValues).withDefault('all'));
  const onlyCreators = showCreators && type === 'creators';
  const main = useSearch(onlyCreators ? '' : q, (type === 'creators' ? 'all' : type) as SearchType, 20);
  const creatorRes = useSearch(showCreators && (type === 'all' || type === 'creators') ? q : '', 'creators', 20);
  const res = onlyCreators ? creatorRes : main;
  const pages = onlyCreators ? [] : (res.data?.pages ?? []);
  const campaigns = onlyCreators ? [] : (res.data?.campaigns ?? []);
  const creators = showCreators ? (creatorRes.data?.creators ?? main.data?.creators ?? []) : [];

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Search" subtitle={showCreators ? 'Find creators, brand pages and opportunities.' : 'Find brand pages and opportunities.'} />
      {showCreators ? (
        <Link href={routes.findCreators} className="inline-flex text-label font-semibold text-accent-text hover:underline">
          Advanced creator filters →
        </Link>
      ) : null}
      <div className="fade-up mx-auto max-w-2xl space-y-3">
        <SearchBar value={q} label="Search everything" onChange={(v) => void setQ(v || null)} onSubmit={(v) => void setQ(v || null)} />
        <SegmentedPills
          ariaLabel="Result type"
          size="sm"
          value={type}
          onChange={(v) => void setType(v === 'all' ? null : v)}
          options={[
            { value: 'all', label: 'All' },
            { value: 'pages', label: 'Pages' },
            { value: 'campaigns', label: 'Opportunities' },
            ...(showCreators ? [{ value: 'creators' as const, label: 'Creators' }] : []),
          ]}
        />
      </div>
      {q && !onlyCreators ? <SponsoredSearchStrip q={q} campaignHref={campaignHref ?? ((id) => routes.campaign(id))} pageHref={(slug) => routes.publicPage(slug)} /> : null}
      <div className="mx-auto max-w-2xl space-y-6">
        {!q ? (
          <>
            <div className="card-solid fade-up rounded-card-xl">
              <EmptyState image="emptySearch" title="Search Velvet Pitch" description="Type a brand, page or campaign name." />
            </div>
            <TrendingSection limit={5} />
          </>
        ) : res.isPending ? (
          <SkeletonList rows={4} />
        ) : res.isError ? (
          <ErrorState error={res.error} onRetry={() => void res.refetch()} />
        ) : pages.length + campaigns.length + creators.length === 0 ? (
          <div className="card-solid fade-up rounded-card-xl">
            <EmptyState image="emptySearch" title={`No results for “${q}”`} description="Try a shorter or different keyword." />
          </div>
        ) : (
          <>
            {pages.length ? (
              <section aria-label="Pages" className="space-y-3">
                <SectionTitle title="Pages" />
                <ul className="stagger-in grid grid-cols-1 gap-3">
                  {pages.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={routes.publicPage(p.slug)}
                        className="glass press flex items-center gap-3 rounded-card p-3 transition-transform hover:-translate-y-0.5"
                      >
                        <PageAvatar page={p} size={48} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1 text-label font-semibold text-on-surface">
                            <span className="truncate">{p.name}</span>
                            {p.verified ? <BadgeCheck aria-label="Verified" className="size-4 text-accent" /> : null}
                          </span>
                          <span className="block text-caption text-on-surface-variant">
                            @{p.slug} · {formatCount(p.followersCount)} followers
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {creators.length ? (
              <section aria-label="Creators" className="space-y-3">
                <SectionTitle title="Creators" />
                <ul className="stagger-in grid grid-cols-1 gap-3">
                  {creators.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={routes.creatorPublic(c.handle)}
                        className="glass press flex items-center gap-3 rounded-card p-3 transition-transform hover:-translate-y-0.5"
                      >
                        <Avatar src={c.avatarUrl} name={c.name} size={48} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1 text-label font-semibold text-on-surface">
                            <span className="truncate">{c.name}</span>
                            {c.verified ? <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-accent" /> : null}
                          </span>
                          <span className="block truncate text-caption text-on-surface-variant">
                            @{c.handle.replace(/^@/, '')}
                            {typeof c.followers === 'number' ? ` · ${formatCount(c.followers)} followers` : ''}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {campaigns.length ? (
              <section aria-label="Opportunities" className="space-y-3">
                <SectionTitle title="Opportunities" />
                <div className="stagger-in grid grid-cols-1 gap-5">
                  {campaigns.map((c) => (
                    <FeedCard key={c.id} item={c} href={campaignHref?.(c.id)} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
