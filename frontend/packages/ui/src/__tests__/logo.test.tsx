import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VelvetLogo, VelvetMark } from '../components/logo';
import { SparkleDivider } from '../components/ornaments';

describe('VelvetLogo', () => {
  it('renders the brand wordmark in the brand font with the icon mark', () => {
    const { container } = render(<VelvetLogo />);
    expect(screen.getByText('Velvet')).toBeInTheDocument();
    expect(screen.getByText('Pitch')).toBeInTheDocument();
    expect(container.querySelector('.font-brand')).not.toBeNull();
    expect(container.textContent).not.toContain('✦');
    expect(container.querySelector('svg circle')?.getAttribute('fill')).toBe('#D6277F');
    expect(container.querySelector('svg circle')?.getAttribute('style')).toContain('--brand-logo');
    const paths = container.querySelectorAll('svg path');
    expect(paths).toHaveLength(2);
    expect(paths[0]?.getAttribute('fill')).toBe('#FFFFFF');
    expect(paths[1]?.getAttribute('fill')).toBe('#FFD76A');
    expect(paths[1]?.getAttribute('style')).toContain('--brand-star');
  });

  it('renders only the mark with an accessible name when showText is false', () => {
    render(<VelvetLogo showText={false} />);
    expect(screen.getByText('Velvet Pitch')).toHaveClass('sr-only');
  });

  it('shows the suffix', () => {
    render(<VelvetLogo suffix="Admin" />);
    expect(screen.getByText('Admin')).toBeInTheDocument();
  });
});

describe('SparkleDivider', () => {
  it('is decorative', () => {
    const { container } = render(<SparkleDivider />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('VelvetMark', () => {
  it('scales to the requested size', () => {
    const { container } = render(<VelvetMark size={64} />);
    const svg = container.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('width')).toBe('64');
    expect(svg.getAttribute('height')).toBe('64');
  });
});

describe('VelvetLogo clipping safety', () => {
  it('keeps the wordmark free of clipping classes and with generous line height', () => {
    const { container } = render(<VelvetLogo />);
    const word = container.querySelector('.font-brand.items-baseline') as HTMLElement;
    expect(word.className).not.toMatch(/overflow-hidden|truncate|leading-none/);
    expect(word.style.lineHeight).toBe('1.35');
    const mark = container.querySelector('svg') as SVGElement;
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    expect(mark.className.baseVal).toContain('shrink-0');
  });

  it('hides the wordmark on narrow screens when compact', () => {
    const { container } = render(<VelvetLogo compact />);
    const word = container.querySelector('.font-brand.items-baseline') as HTMLElement;
    expect(word.className).toContain('hidden');
  });
});
