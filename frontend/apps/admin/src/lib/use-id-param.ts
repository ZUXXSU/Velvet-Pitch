'use client';

import { useSearchParams } from 'next/navigation';

export function useIdParam(name = 'id'): string | null {
  const sp = useSearchParams();
  const v = sp.get(name);
  return v && v.trim() !== '' ? v : null;
}
