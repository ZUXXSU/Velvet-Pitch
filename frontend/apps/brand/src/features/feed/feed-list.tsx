'use client';

import { isApiError, useToggleSave, type CursorList, type FeedItem, type Match } from '@velvet/api-client';
import { EmptyState, ErrorState, SparkleDivider, VelvetLoader, toast, useInView, type EmptyImageKey } from '@velvet/ui';
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { FeedCard, FeedCardSkeleton } from './feed-card';

export interface FeedListProps {
  query: UseInfiniteQueryResult<InfiniteData<CursorList<FeedItem>>>;
  emptyTitle: ReactNode;
  emptyDescription?: ReactNode;
  emptyImage?: EmptyImageKey;
  saveable?: boolean;
  hrefFor?: (item: FeedItem) => string;
  matches?: Record<string, Match>;
  onMatch?: (item: FeedItem, match: Match) => void;
  sortByMatch?: boolean;
  interleave?: (slot: number) => ReactNode;
}

export function FeedList({ query, emptyTitle, emptyDescription, emptyImage = 'emptyCampaigns', saveable = true, hrefFor, matches, onMatch, sortByMatch, interleave }: FeedListProps) {
  const sentinel = useRef<HTMLDivElement>(null);
  const near = useInView(sentinel, { once: false, rootMargin: '0px 0px 600px 0px' });
  const save = useToggleSave();
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  useEffect(() => {
    if (near && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [near, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (query.isPending) {
    return (
      <div aria-busy className="mx-auto grid max-w-2xl gap-5">
        <FeedCardSkeleton />
        <FeedCardSkeleton />
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const loaded = query.data.pages.flatMap((p) => p.data);
  const items = sortByMatch && matches ? [...loaded].sort((a, b) => (matches[b.id]?.score ?? -1) - (matches[a.id]?.score ?? -1)) : loaded;
  if (items.length === 0) {
    return (
      <div className="card-solid fade-up rounded-card-xl">
        <EmptyState image={emptyImage} title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }

  const onToggle = (item: FeedItem) =>
    save.mutate(
      { id: item.id, saved: !item.saved },
      {
        onError: (e) =>
          toast.error(isApiError(e) && (e.status === 401 || e.status === 403) ? 'Saving is available to creator accounts' : e),
      },
    );

  return (
    <div className="mx-auto max-w-2xl">
      <div className="stagger-in grid grid-cols-1 gap-5">
        {items.map((f, i) => (
          <Fragment key={f.id}>
            <FeedCard item={f} priority={i < 2} href={hrefFor?.(f)} onToggleSave={saveable ? onToggle : undefined} match={matches?.[f.id]} onMatch={onMatch} />
            {interleave && (i + 1) % 3 === 0 ? interleave((i + 1) / 3 - 1) : null}
          </Fragment>
        ))}
      </div>
      <div ref={sentinel} data-testid="feed-sentinel" className="flex min-h-16 items-center justify-center py-6">
        {isFetchingNextPage ? <VelvetLoader size={40} label="Loading more" /> : !hasNextPage ? <SparkleDivider /> : null}
      </div>
    </div>
  );
}
