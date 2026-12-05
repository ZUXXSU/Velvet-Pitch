'use client';

import { useEffect, useState } from 'react';
import { remaining } from './money';

export function Countdown({ endsAt, className }: { endsAt: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const r = remaining(endsAt, now);
  if (r.done) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <span role="timer" aria-label="Sale ends in" className={className}>
      {r.d > 0 ? `${r.d}d ` : ''}
      {pad(r.h)}:{pad(r.m)}:{pad(r.s)}
    </span>
  );
}
