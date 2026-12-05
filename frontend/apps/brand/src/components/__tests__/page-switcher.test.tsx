import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { managedPage } from '@/test-fixtures';
import { PageSwitcher } from '../page-switcher';

const state = vi.hoisted(() => ({ pages: [] as unknown[] }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/active-page', () => ({
  useActivePage: () => ({ page: state.pages[0] ?? null, pages: state.pages, isPending: false, setActive: vi.fn() }),
}));

describe('PageSwitcher', () => {
  it('renders nothing without pages', () => {
    state.pages = [];
    const { container } = render(<PageSwitcher />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the active page', () => {
    state.pages = [managedPage(), managedPage({ id: 'p2', name: 'Kaya Men' })];
    render(<PageSwitcher />);
    expect(screen.getByRole('button', { name: 'Active page: Kaya Glow' })).toBeInTheDocument();
  });
});
