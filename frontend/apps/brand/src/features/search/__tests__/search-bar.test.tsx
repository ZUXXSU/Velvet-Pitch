import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SearchBar } from '../search-bar';

describe('SearchBar', () => {
  it('debounces changes and submits', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    render(<SearchBar value="" label="Search everything" onChange={onChange} onSubmit={onSubmit} />);
    const input = screen.getByRole('searchbox', { name: 'Search everything' });
    fireEvent.change(input, { target: { value: ' kaya ' } });
    expect(onChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(350));
    expect(onChange).toHaveBeenCalledWith('kaya');
    fireEvent.submit(screen.getByRole('search'));
    expect(onSubmit).toHaveBeenCalledWith('kaya');
    vi.useRealTimers();
  });

  it('clears the draft', () => {
    render(<SearchBar value="glow" />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });
});
