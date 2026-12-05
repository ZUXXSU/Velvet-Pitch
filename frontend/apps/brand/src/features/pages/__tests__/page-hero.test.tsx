import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { managedPage } from '@/test-fixtures';
import { PageHero, PageHeroSkeleton } from '../page-hero';

describe('PageHero', () => {
  it('shows cover, logo, bio and counts with entrance motion', () => {
    const { container } = render(<PageHero page={managedPage()} />);
    expect(screen.getByRole('heading', { name: /Kaya Glow/ })).toBeInTheDocument();
    expect(screen.getByText('Skin first.')).toBeInTheDocument();
    expect(screen.getByText(/followers/)).toHaveTextContent('1.2K');
    expect(container.querySelector('section')).toHaveClass('fade-up');
    expect(container.querySelector('.pop-in')).not.toBeNull();
  });

  it('toggles follow', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<PageHero page={managedPage()} following={false} onToggleFollow={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: /Follow/ }));
    expect(onToggle).toHaveBeenCalled();
    rerender(<PageHero page={managedPage()} following onToggleFollow={onToggle} />);
    expect(screen.getByRole('button', { name: /Following/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('skeleton shimmers', () => {
    render(<PageHeroSkeleton />);
    expect(screen.getByTestId('page-hero-skeleton').querySelectorAll('.shimmer').length).toBe(7);
  });
});
