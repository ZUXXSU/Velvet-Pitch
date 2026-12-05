'use client';

import { useCampaignMatches, useCreateSavedSearch, useFeed, useLookups, useSavedFeed, type CampaignType } from '@velvet/api-client';
import { FilterChips, PageHeader, PillButton, SegmentedPills, toast } from '@velvet/ui';
import { BellPlus } from 'lucide-react';
import { useWhyMatch } from '@/features/discovery/match-chip';
import { errorMessage } from '@/lib/errors';
import { useRouter } from 'next/navigation';
import { parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { FeedList } from '@/features/feed/feed-list';
import { useFeedPostSlots } from '@/features/social/posts-section';
import { SearchBar } from '@/features/search/search-bar';
import { routes } from '@/lib/routes';
import { NetworkFeedTop } from '@/features/network/feed-top';
import { FestiveBanner } from '@/features/growthpush/festive-banner';
import { SponsoredSearchStrip } from '@/features/growthpush/sponsored-strip';

const tabValues = ['for-you', 'saved'] as const;
const typeValues = ['all', 'paid', 'barter'] as const;
const sortValues = ['latest', 'match'] as const;

export default function DiscoverPage() {
  const router = useRouter();
  const lookups = useLookups();
  const [tab, setTab] = useQueryState('tab', parseAsStringLiteral(tabValues).withDefault('for-you'));
  const [q, setQ] = useQueryState('q', parseAsString.withDefault(''));
  const [category, setCategory] = useQueryState('category', parseAsString.withDefault(''));
  const [type, setType] = useQueryState('type', parseAsStringLiteral(typeValues).withDefault('all'));
  const postSlots = useFeedPostSlots();
  const feed = useFeed({ q: q || undefined, category: category || undefined, type: type === 'all' ? undefined : (type as CampaignType) });
  const saved = useSavedFeed(tab === 'saved');
  const categories = lookups.data?.categories ?? [];
  const [sort, setSort] = useQueryState('sort', parseAsStringLiteral(sortValues).withDefault('latest'));
  const ids = (feed.data?.pages.flatMap((p) => p.data) ?? []).slice(0, 50).map((f) => f.id);
  const matches = useCampaignMatches(ids, tab === 'for-you');
  const why = useWhyMatch();
  const saveSearch = useCreateSavedSearch();
  const onSaveSearch = () => {
    const filters: Record<string, string> = {};
    if (q) filters.q = q;
    if (category) filters.category = category;
    if (type !== 'all') filters.type = type;
    const label = categories.find((c) => c.key === category)?.label;
    saveSearch.mutate(
      { kind: 'campaigns', name: [label, type !== 'all' ? type : null, q || null].filter(Boolean).join(' · ') || 'All opportunities', filters, alerts: true },
      { onSuccess: () => toast.success('Search saved — we will alert you about new campaigns'), onError: (e) => toast.error(errorMessage(e)) },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Discover" subtitle="Opportunities from brands you'll love, posted live." />
      {tab === 'for-you' && !q ? <FestiveBanner storeHref={routes.creator.store} className="mx-auto max-w-2xl" /> : null}
      {tab === 'for-you' ? <NetworkFeedTop /> : null}
      <div className="fade-up mx-auto max-w-2xl space-y-3">
        <SegmentedPills
          ariaLabel="Discover sections"
          value={tab}
          onChange={(v) => void setTab(v === 'for-you' ? null : v)}
          options={[
            { value: 'for-you', label: 'For you' },
            { value: 'saved', label: 'Saved' },
          ]}
        />
        {tab === 'for-you' ? (
          <>
            <SearchBar
              value={q}
              label="Search opportunities"
              placeholder="Search opportunities"
              onChange={(v) => void setQ(v || null)}
              onSubmit={(v) => v && router.push(routes.creator.search(v))}
            />
            <SegmentedPills
              ariaLabel="Campaign type"
              size="sm"
              value={type}
              onChange={(v) => void setType(v === 'all' ? null : v)}
              options={[
                { value: 'all', label: 'All' },
                { value: 'paid', label: 'Paid' },
                { value: 'barter', label: 'Barter' },
              ]}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedPills
                ariaLabel="Sort"
                size="sm"
                value={sort}
                onChange={(v) => void setSort(v === 'latest' ? null : v)}
                options={[
                  { value: 'latest', label: 'Latest' },
                  { value: 'match', label: 'Best match' },
                ]}
              />
              <PillButton variant="secondary" size="sm" onClick={onSaveSearch} disabled={saveSearch.isPending}>
                <BellPlus className="size-4" /> Save search
              </PillButton>
            </div>
            {categories.length ? (
              <FilterChips
                ariaLabel="Categories"
                size="sm"
                wrap={false}
                options={categories.map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))}
                selected={category ? [category] : []}
                onToggle={(v) => void setCategory(v === category ? null : v)}
              />
            ) : null}
          </>
        ) : null}
      </div>
      {tab === 'for-you' && q ? <SponsoredSearchStrip q={q} category={category} campaignHref={routes.creator.campaign} pageHref={(slug) => routes.publicPage(slug)} /> : null}
      <div key={tab} className="fade-up">
        {tab === 'saved' ? (
          <FeedList
            query={saved}
            hrefFor={(f) => routes.creator.campaign(f.id)}
            emptyImage="emptyCampaigns"
            emptyTitle="Nothing saved yet"
            emptyDescription="Tap the bookmark on any opportunity to keep it here."
          />
        ) : (
          <FeedList
            query={feed}
            interleave={q || category ? undefined : postSlots}
            hrefFor={(f) => routes.creator.campaign(f.id)}
            matches={matches.data?.data}
            sortByMatch={sort === 'match'}
            onMatch={(f, m) => why.open(m, f.title)}
            emptyImage={q ? 'emptySearch' : 'emptyCampaigns'}
            emptyTitle={q || category ? 'Nothing matches those filters' : 'No live opportunities yet'}
            emptyDescription={q || category ? 'Try another keyword or category.' : 'New campaigns appear here the moment they go live.'}
          />
        )}
      </div>
      {why.sheet}
    </div>
  );
}
