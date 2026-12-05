'use client';

import { useMyPages, type BrandPageManaged } from '@velvet/api-client';
import { useCallback, useEffect, useState } from 'react';

const KEY = 'velvet-active-page';
const EVENT = 'velvet-active-page';

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function useActivePage(): { page: BrandPageManaged | null; pages: BrandPageManaged[]; isPending: boolean; setActive: (id: string) => void } {
  const query = useMyPages();
  const [id, setId] = useState<string | null>(null);

  useEffect(() => {
    setId(read());
    const on = () => setId(read());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener('storage', on);
    };
  }, []);

  const setActive = useCallback((next: string) => {
    try {
      window.localStorage.setItem(KEY, next);
    } catch {}
    setId(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const pages = query.data ?? [];
  const page = pages.find((p) => p.id === id) ?? pages[0] ?? null;
  return { page, pages, isPending: query.isPending, setActive };
}
