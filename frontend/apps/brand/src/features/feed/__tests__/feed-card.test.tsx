import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { feedItem } from '@/test-fixtures';
import { FeedCard, FeedCardSkeleton, feedValue } from '../feed-card';

describe('FeedCard', () => {
  it('renders the post like a social card', () => {
    render(<FeedCard item={feedItem()} />);
    const card = screen.getByRole('article', { name: 'Glow serum launch' });
    expect(card).toHaveClass('press');
    expect(screen.getByText('Kaya Glow')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Verified').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Kaya Glow/ }).getAttribute('href')).toMatch(/\/p\/?\?slug=kaya-glow/);
    expect(screen.getByRole('list', { name: 'Deliverables' }).children).toHaveLength(2);
    expect(screen.getByText('1h')).toBeInTheDocument();
  });

  it('falls back to the brand when there is no page', () => {
    render(<FeedCard item={feedItem({ page: null })} />);
    expect(screen.getByText('Kaya')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('toggles save with a pop animation', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<FeedCard item={feedItem()} onToggleSave={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save opportunity' }));
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
    rerender(<FeedCard item={feedItem({ saved: true })} onToggleSave={onToggle} />);
    const btn = screen.getByRole('button', { name: 'Unsave opportunity' });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(btn.querySelector('svg')).toHaveClass('pop-in');
  });

  it('formats barter value', () => {
    expect(feedValue({ type: 'barter', productValuePaise: 100000 })).toMatch(/value \/ creator/);
    expect(feedValue({ type: 'paid' })).toBe('—');
  });

  it('skeleton shimmers', () => {
    const { container } = render(<FeedCardSkeleton />);
    expect(container.querySelectorAll('.shimmer').length).toBeGreaterThan(2);
  });
});
