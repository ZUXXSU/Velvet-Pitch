import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Bell, Home } from 'lucide-react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Avatar } from '../components/avatar';
import { ImageWithFallback } from '../components/image-with-fallback';
import { FloatingPillNav, type NavLinkComponent, type PillNavItem } from '../components/floating-pill-nav';
import { PillButton, pillButtonClass } from '../components/pill-button';
import { StatusChip, statusTone, TypeBadge } from '../components/status-chip';

describe('PillButton', () => {
  it('renders children as a button of type button and fires onClick', async () => {
    const onClick = vi.fn();
    render(<PillButton onClick={onClick}>Save</PillButton>);
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toHaveAttribute('type', 'button');
    await userEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled and aria-busy while loading and ignores clicks', async () => {
    const onClick = vi.fn();
    render(
      <PillButton loading onClick={onClick}>
        Pay
      </PillButton>,
    );
    const btn = screen.getByRole('button', { name: 'Pay' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('respects disabled and submit type', () => {
    render(
      <PillButton disabled type="submit">
        Go
      </PillButton>,
    );
    const btn = screen.getByRole('button', { name: 'Go' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('type', 'submit');
  });

  it('applies variant, full width and extra classes', () => {
    render(
      <PillButton variant="danger" fullWidth className="extra">
        Delete
      </PillButton>,
    );
    const btn = screen.getByRole('button', { name: 'Delete' });
    expect(btn.className).toContain('glass-danger');
    expect(btn.className).toContain('w-full');
    expect(btn.className).toContain('extra');
    expect(btn.className).toContain('rounded-pill');
  });

  it('hides the trailing chip for the sm size and when trailingIcon is null', () => {
    const { container, rerender } = render(<PillButton size="sm">Tiny</PillButton>);
    expect(container.querySelector('[aria-hidden].rounded-full')).toBeNull();
    rerender(<PillButton trailingIcon={null}>Plain</PillButton>);
    expect(container.querySelector('[aria-hidden].rounded-full')).toBeNull();
    rerender(<PillButton>Chip</PillButton>);
    expect(container.querySelector('[aria-hidden].rounded-full')).not.toBeNull();
  });

  it('pillButtonClass produces size specific heights', () => {
    expect(pillButtonClass({ size: 'sm' })).toContain('h-10');
    expect(pillButtonClass({ size: 'md' })).toContain('h-12');
    expect(pillButtonClass({ size: 'lg' })).toContain('h-cta');
  });
});

describe('StatusChip', () => {
  it('title-cases unknown statuses and uses neutral tone', () => {
    render(<StatusChip status="some_new_state" />);
    const chip = screen.getByText('Some New State');
    expect(chip.className).toContain('bg-neutral-soft');
  });

  it('uses label overrides and mapped tones', () => {
    render(<StatusChip status="under_review" />);
    expect(screen.getByText('Under review').className).toContain('bg-info-soft');
    expect(statusTone.paid).toBe('success');
    expect(statusTone.failed).toBe('danger');
  });

  it('is case-insensitive and honours explicit label and size', () => {
    render(<StatusChip status="LIVE" label="On air" size="md" />);
    const chip = screen.getByText('On air');
    expect(chip.className).toContain('bg-success-soft');
    expect(chip.className).toContain('h-8');
  });

  it('TypeBadge distinguishes paid and barter', () => {
    const { rerender } = render(<TypeBadge type="paid" />);
    expect(screen.getByText('Paid')).toBeInTheDocument();
    rerender(<TypeBadge type="barter" />);
    expect(screen.getByText('Barter')).toBeInTheDocument();
  });
});

const Anchor: NavLinkComponent = ({ href, children, ...rest }: ComponentProps<NavLinkComponent>) => (
  <a href={href} {...rest}>
    {children}
  </a>
);

const items: PillNavItem[] = [
  { key: 'home', href: '/dashboard/', label: 'Home', icon: Home },
  { key: 'alerts', href: '/notifications/', label: 'Alerts', icon: Bell, badge: 3 },
  { key: 'rail', href: '/settings/', label: 'Settings', icon: Home, railOnly: true },
];

describe('FloatingPillNav', () => {
  it('renders mobile bar and rail navs, excluding railOnly items from mobile', () => {
    render(<FloatingPillNav items={items} activeKey="home" linkComponent={Anchor} />);
    const navs = screen.getAllByRole('navigation', { hidden: true });
    expect(navs).toHaveLength(2);
    expect(navs[0]!.querySelectorAll('a')).toHaveLength(2);
    expect(navs[1]!.querySelectorAll('a')).toHaveLength(3);
  });

  it('marks only the active item with aria-current', () => {
    render(<FloatingPillNav items={items} activeKey="alerts" linkComponent={Anchor} />);
    const current = screen.getAllByRole('link', { hidden: true }).filter((a) => a.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(2);
    for (const a of current) expect(a).toHaveAttribute('aria-label', 'Alerts');
  });

  it('links to the item href and shows the badge count', () => {
    render(<FloatingPillNav items={items} activeKey={null} linkComponent={Anchor} />);
    const links = screen.getAllByRole('link', { name: 'Alerts', hidden: true });
    expect(links[0]).toHaveAttribute('href', '/notifications/');
    expect(screen.getAllByText('3').length).toBeGreaterThan(0);
  });

  it('limits the mobile bar to five items and renders rail header and footer', () => {
    const many: PillNavItem[] = Array.from({ length: 7 }, (_, i) => ({ key: `k${i}`, href: `/p${i}/`, label: `Item ${i}`, icon: Home }));
    render(<FloatingPillNav items={many} activeKey="k0" linkComponent={Anchor} railHeader={<span>HDR</span>} railFooter={<span>FTR</span>} />);
    const navs = screen.getAllByRole('navigation', { hidden: true });
    expect(navs[0]!.querySelectorAll('a')).toHaveLength(5);
    expect(navs[1]!.querySelectorAll('a')).toHaveLength(7);
    expect(screen.getByText('HDR')).toBeInTheDocument();
    expect(screen.getByText('FTR')).toBeInTheDocument();
  });
});

describe('Avatar and ImageWithFallback fallbacks', () => {
  it('renders initials and a square box with no src', () => {
    const { container } = render(<Avatar name="Ananya Rao" size={48} />);
    expect(container.textContent).toContain('AR');
    expect(container.firstElementChild).toHaveClass('aspect-square', 'rounded-full');
    expect(container.querySelector('img')).toHaveClass('object-top');
  });

  it('uses contain for brand avatars', () => {
    const { container } = render(<Avatar kind="brand" name="Kaya" src="/logo.png" />);
    expect(container.querySelector('img')).toHaveClass('object-contain');
  });

  it('swaps to the fallback when the image errors', () => {
    const { container } = render(<ImageWithFallback src="/broken.png" fallback="/fallback.png" alt="x" />);
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('/broken.png');
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe('/fallback.png');
  });

  it('uses the fallback for a null src', () => {
    const { container } = render(<ImageWithFallback src={null} fallback="/fallback.png" alt="x" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/fallback.png');
  });
});
