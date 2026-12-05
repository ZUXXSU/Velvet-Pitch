'use client';

import { useTrustSummary, type TrustSummary } from '@velvet/api-client';
import { GlassCard, cn } from '@velvet/ui';
import { ShieldCheck } from 'lucide-react';
import { Stars } from '@/features/trust/stars';

const bandTone: Record<TrustSummary['band'], string> = {
  excellent: 'text-success',
  good: 'text-accent-text',
  fair: 'text-on-surface',
  new: 'text-on-surface-variant',
};

function valueLabel(v: number | null, unit: 'stars' | 'pct' | 'bool'): string {
  if (v == null) return '—';
  if (unit === 'stars') return `${v.toFixed(1)}/5`;
  if (unit === 'pct') return `${Math.round(v)}%`;
  return v ? 'Yes' : 'No';
}

function pct(v: number | null, unit: 'stars' | 'pct' | 'bool'): number {
  if (v == null) return 0;
  return unit === 'stars' ? (v / 5) * 100 : unit === 'pct' ? v : v ? 100 : 0;
}

export function TrustCard({ kind, keyValue, className }: { kind: 'creator' | 'brand' | 'page'; keyValue: string | null | undefined; className?: string }) {
  const q = useTrustSummary(kind, keyValue);
  if (!q.data) return null;
  const t = q.data;
  return (
    <GlassCard radius="xl" padding="lg" className={cn('fade-up space-y-4', className)}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative flex size-20 shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(var(--accent) ${(t.score ?? 0) * 3.6}deg, var(--surface-muted) 0deg)` }}>
          <div className="flex size-16 flex-col items-center justify-center rounded-full bg-surface">
            <span className="text-title font-semibold tabular text-on-surface">{t.score ?? '—'}</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex items-center gap-1.5 text-label font-semibold text-on-surface">
            <ShieldCheck className="size-4 text-accent" /> Trust score
          </p>
          <p className={cn('text-caption font-semibold capitalize', bandTone[t.band])}>{t.band === 'new' ? 'New — no ratings yet' : t.band}</p>
          <span className="flex flex-wrap items-center gap-2 text-caption text-on-surface-variant">
            <Stars value={t.rating.average} size={14} /> {t.rating.count} {t.rating.count === 1 ? 'rating' : 'ratings'} · {t.completedCollabs} collabs
          </span>
        </div>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {t.breakdown.map((b) => (
          <li key={b.key} className="space-y-1">
            <div className="flex justify-between gap-2 text-caption">
              <span className="truncate text-on-surface">{b.label}</span>
              <span className="shrink-0 tabular text-on-surface-variant">{valueLabel(b.value, b.unit)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-pill bg-surface-muted">
              <div className="h-full rounded-pill transition-[width] duration-700" style={{ width: `${pct(b.value, b.unit)}%`, background: 'var(--accent)' }} />
            </div>
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}
