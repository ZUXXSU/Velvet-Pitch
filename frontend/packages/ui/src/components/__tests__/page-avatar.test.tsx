import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandedCover } from '../branded-cover';
import { PageAvatar } from '../page-avatar';

describe('PageAvatar', () => {
  it('shows the category default image with a verified overlay', () => {
    const { container } = render(<PageAvatar page={{ id: 'p1', name: 'Kaya Glow', verified: true, categoryKey: 'beauty' }} size={48} />);
    expect(container.querySelector('[data-brand-default]')?.getAttribute('src')).toMatch(/brand_beauty\.png$/);
    expect(screen.getByLabelText('Verified')).toBeInTheDocument();
  });

  it('treats generic ui-avatars logos as missing', () => {
    const { container } = render(<PageAvatar page={{ id: 'p2', name: 'Mira', logoUrl: 'https://ui-avatars.com/api/?name=Mira' }} />);
    expect(container.querySelector('[data-brand-default]')).not.toBeNull();
    expect(container.querySelectorAll('img')).toHaveLength(1);
  });

  it('shows a real logo when present', () => {
    const { container } = render(<PageAvatar page={{ id: 'p3', name: 'Lux', logoUrl: '/logos/lux.png' }} />);
    expect(container.querySelector('img')?.getAttribute('src')).toContain('/logos/lux.png');
    expect(container.querySelector('[data-brand-default]')).toBeNull();
  });
});

describe('BrandedCover', () => {
  it('paints a gradient with a pattern and initials', () => {
    const { container } = render(<BrandedCover seed="p1" label="Kaya Glow" />);
    const c = container.querySelector('[data-branded-cover]') as HTMLElement;
    expect(c.style.background).toContain('linear-gradient');
    expect(c).toHaveTextContent('KG');
    expect(c.querySelector('.glitter')).not.toBeNull();
  });
});
