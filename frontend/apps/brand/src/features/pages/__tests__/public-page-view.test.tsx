import { fireEvent, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { managedPage } from '@/test-fixtures';
import { PublicPageView } from '../public-page-view';

const state = vi.hoisted(() => ({ page: {} as Record<string, unknown>, follow: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@velvet/api-client', async (orig) => ({
  ...(await orig<typeof import('@velvet/api-client')>()),
  usePublicPage: () => state.page,
  usePageCampaigns: () => ({ isPending: false, isError: false, data: { pages: [{ data: [], meta: { nextCursor: null, limit: 20 } }] }, fetchNextPage: vi.fn() }),
  useFollowPage: () => ({ mutate: state.follow, isPending: false }),
}));

function view(slug: string | null = 'kaya-glow') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <NuqsTestingAdapter>
        <PublicPageView slug={slug} />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
}

describe('PublicPageView', () => {
  it('shows a skeleton while loading', () => {
    state.page = { isPending: true };
    view();
    expect(screen.getByTestId('page-hero-skeleton')).toBeInTheDocument();
  });

  it('renders tabs: opportunities, about, managed by', () => {
    state.page = { isPending: false, isError: false, data: managedPage() };
    view();
    expect(screen.getByText('No live opportunities')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /About/ }));
    expect(screen.getByRole('list', { name: 'Social profiles' })).toHaveTextContent('Instagram · @kaya');
    fireEvent.click(screen.getByRole('tab', { name: /Managed by/ }));
    expect(screen.getByRole('list', { name: 'Managed by' })).toHaveTextContent('Kaya');
  });

  it('follows the page', () => {
    state.page = { isPending: false, isError: false, data: managedPage() };
    view();
    fireEvent.click(screen.getByRole('button', { name: /Follow/ }));
    expect(state.follow).toHaveBeenCalledWith({ slug: 'kaya-glow', follow: true }, expect.anything());
  });

  it('handles a missing slug', () => {
    view(null);
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });
});
