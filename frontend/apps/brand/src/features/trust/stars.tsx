'use client';

import { cn } from '@velvet/ui';
import { Star } from 'lucide-react';

export function Stars({ value, size = 16, className }: { value: number | null | undefined; size?: number; className?: string }) {
  const v = value ?? 0;
  return (
    <span role="img" aria-label={value == null ? 'No rating' : `${v.toFixed(1)} out of 5`} className={cn('inline-flex items-center gap-0.5', className)}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, v - (i - 1)));
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <Star className="absolute inset-0 text-outline" style={{ width: size, height: size }} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className="fill-gold text-gold" style={{ width: size, height: size }} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function StarInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center justify-between gap-3">
      <span className="text-label text-on-surface">{label}</span>
      <span className="flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={`${i} star${i > 1 ? 's' : ''}`}
            onClick={() => onChange(i)}
            className="rounded-full p-1 transition-transform hover:scale-110 active:scale-90"
          >
            <Star className={cn('size-6 transition-colors', i <= value ? 'pop-in fill-gold text-gold' : 'text-outline')} />
          </button>
        ))}
      </span>
    </div>
  );
}

export function ratingBreakdown(overalls: number[]): { star: number; count: number; pct: number }[] {
  const total = overalls.length || 1;
  return [5, 4, 3, 2, 1].map((star) => {
    const count = overalls.filter((o) => Math.round(o) === star).length;
    return { star, count, pct: Math.round((count / total) * 100) };
  });
}
