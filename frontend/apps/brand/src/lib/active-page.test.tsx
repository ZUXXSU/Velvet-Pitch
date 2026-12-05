import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { managedPage } from '@/test-fixtures';
import { useActivePage } from './active-page';

vi.mock('@velvet/api-client', () => ({
  useMyPages: () => ({ isPending: false, data: [managedPage(), managedPage({ id: 'p2', name: 'Kaya Men' })] }),
}));

describe('useActivePage', () => {
  it('defaults to the first page and persists the switch', () => {
    window.localStorage.clear();
    const { result } = renderHook(() => useActivePage());
    expect(result.current.page?.id).toBe('p1');
    act(() => result.current.setActive('p2'));
    expect(result.current.page?.name).toBe('Kaya Men');
    expect(window.localStorage.getItem('velvet-active-page')).toBe('p2');
  });
});
