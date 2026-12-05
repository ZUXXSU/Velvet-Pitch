import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { feedItem } from '@/test-fixtures';
import { FeedList, type FeedListProps } from '../feed-list';

function wrap(ui: ReactNode) {
  return render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
}

function q(over: Record<string, unknown>): FeedListProps['query'] {
  return {
    isPending: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
    data: { pages: [], pageParams: [] },
    ...over,
  } as unknown as FeedListProps['query'];
}

describe('FeedList', () => {
  it('shows shimmer skeletons while loading', () => {
    wrap(<FeedList query={q({ isPending: true })} emptyTitle="Empty" />);
    expect(screen.getAllByTestId('feed-skeleton')).toHaveLength(2);
  });

  it('animates the empty state in', () => {
    const { container } = wrap(<FeedList query={q({ data: { pages: [{ data: [], meta: { nextCursor: null, limit: 20 } }], pageParams: [null] } })} emptyTitle="Nothing here" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(container.querySelector('.fade-up')).not.toBeNull();
  });

  it('staggers cards and loads the next page when the sentinel is visible', () => {
    const fetchNextPage = vi.fn();
    const pages = [{ data: [feedItem(), feedItem({ id: 'c2', title: 'Second drop' })], meta: { nextCursor: 'n', limit: 20 } }];
    const { container } = wrap(<FeedList query={q({ data: { pages, pageParams: [null] }, hasNextPage: true, fetchNextPage })} emptyTitle="x" />);
    expect(container.querySelector('.stagger-in')?.children).toHaveLength(2);
    expect(screen.getByTestId('feed-sentinel')).toBeInTheDocument();
    expect(fetchNextPage).toHaveBeenCalled();
  });

  it('shows the loader while fetching more', () => {
    const pages = [{ data: [feedItem()], meta: { nextCursor: 'n', limit: 20 } }];
    wrap(<FeedList query={q({ data: { pages, pageParams: [null] }, hasNextPage: true, isFetchingNextPage: true })} emptyTitle="x" />);
    expect(screen.getByRole('status', { name: 'Loading more' })).toBeInTheDocument();
  });
});
