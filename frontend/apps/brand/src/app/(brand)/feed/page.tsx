'use client';

import { useFeed, useLookups, type CampaignType } from '@velvet/api-client';
import { FilterChips, PageHeader, SegmentedPills } from '@velvet/ui';
import { useRouter } from 'next/navigation';
import { parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { FeedList } from '@/features/feed/feed-list';
import { useFeedPostSlots } from '@/features/social/posts-section';
import { SearchBar } from '@/features/search/search-bar';
import { routes } from '@/lib/routes';
import { NetworkFeedTop } from '@/features/network/feed-top';

const typeValues = ['all', 'paid', 'barter'] as const;

export default function FeedPage() {
  const router = useRouter();
  const lookups = useLookups();
  const [q, setQ] = useQueryState('q', parseAsString.withDefault(''));
  const [category, setCategory] = useQueryState('category', parseAsString.withDefault(''));
  const [type, setType] = useQueryState('type', parseAsStringLiteral(typeValues).withDefault('all'));
  const postSlots = useFeedPostSlots();
  const feed = useFeed({ q: q || undefined, category: category || undefined, type: type === 'all' ? undefined : (type as CampaignType) });
  const categories = lookups.data?.categories ?? [];

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Opportunities" subtitle="Fresh campaigns from every brand page, newest first." />
      <NetworkFeedTop />
      <div className="fade-up mx-auto max-w-2xl space-y-3">
        <SearchBar
          value={q}
          label="Search opportunities"
          placeholder="Search opportunities"
          onChange={(v) => void setQ(v || null)}
          onSubmit={(v) => v && router.push(routes.search(v))}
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
      </div>
      <FeedList
        query={feed}
        interleave={q || category ? undefined : postSlots}
        emptyImage={q ? 'emptySearch' : 'emptyCampaigns'}
        emptyTitle={q || category ? 'Nothing matches those filters' : 'No live opportunities yet'}
        emptyDescription={q || category ? 'Try another keyword or category.' : 'New campaigns appear here the moment they go live.'}
      />
    </div>
  );
}
