import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VelvetLoader } from '../velvet-loader';

describe('VelvetLoader', () => {
  it('renders an accessible status with the mark parts', () => {
    const { container } = render(<VelvetLoader label="Loading Velvet Pitch" size={48} />);
    expect(screen.getByRole('status', { name: 'Loading Velvet Pitch' })).toBeInTheDocument();
    expect(container.querySelector('circle')).not.toBeNull();
    expect(container.querySelector('[data-part="v-stroke"]')?.getAttribute('pathLength')).toBe('1');
    expect(container.querySelector('[data-part="star"]')).not.toBeNull();
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('48');
  });

  it('defaults the label and size', () => {
    const { container } = render(<VelvetLoader />);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('64');
  });
});
