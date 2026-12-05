'use client';

import { useEffect, useState } from 'react';

export function useCountdown(target: string | number | null | undefined): number {
  const end = target == null ? null : typeof target === 'number' ? target : Date.parse(target);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (end == null || !Number.isFinite(end)) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [end]);
  if (end == null || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.floor((end - now) / 1000));
}

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}
