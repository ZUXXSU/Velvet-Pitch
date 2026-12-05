'use client';

import type { CSSProperties } from 'react';
import { useReducedMotion } from './use-reduced-motion';

const ANGLES = [0, 60, 120, 180, 240, 300];

export function SparkleBurst({ trigger }: { trigger: number }) {
  const reduced = useReducedMotion();
  if (!trigger || reduced) return null;
  return (
    <span key={trigger} aria-hidden className="vp-burst" data-testid="sparkle-burst">
      {ANGLES.map((a) => (
        <span key={a} style={{ '--a': `${a}deg` } as CSSProperties} />
      ))}
    </span>
  );
}
