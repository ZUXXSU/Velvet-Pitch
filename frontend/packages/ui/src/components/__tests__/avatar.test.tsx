import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar, isGenericAvatar } from '../avatar';

describe('Avatar brand default image', () => {
  it('shows the category default image for brands without a logo', () => {
    const { container } = render(<Avatar kind="brand" name="Kaya Glow" category="beauty" size={48} />);
    const img = container.querySelector('[data-brand-default]') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toMatch(/brand_beauty\.png$/);
    expect(screen.getByRole('img', { name: 'Kaya Glow avatar' })).toBe(img);
  });

  it('uses the generic default when the category is unknown', () => {
    const { container } = render(<Avatar kind="brand" name="Kaya" />);
    expect(container.querySelector('[data-brand-default]')?.getAttribute('src')).toMatch(/brand_default\.png$/);
  });

  it('treats ui-avatars logos as generic', () => {
    expect(isGenericAvatar('https://ui-avatars.com/api/?name=K')).toBe(true);
    expect(isGenericAvatar('/logos/kaya.png')).toBe(false);
  });

  it('falls back to the default image when the logo fails', () => {
    const { container } = render(<Avatar kind="brand" name="Kaya" category="fashion" src="https://x.test/broken.png" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('[data-brand-default]')?.getAttribute('src')).toMatch(/brand_fashion\.png$/);
  });

  it('keeps the photo fallback for creators', () => {
    const { container } = render(<Avatar name="Riya" />);
    expect(container.querySelector('[data-brand-default]')).toBeNull();
    expect(container.querySelector('img')).not.toBeNull();
  });
});
