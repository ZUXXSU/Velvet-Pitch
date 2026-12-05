'use client';

import { useEvaluateVerification, useVerificationProgress } from '@velvet/api-client';
import { DrawCheck, GlassCard, PillButton, SectionTitle, SkeletonCard, cn } from '@velvet/ui';
import { Circle, RefreshCw } from 'lucide-react';
import { TierBadge, tierLabelOf } from './tier-badge';

function show(v: number | boolean | null): string {
  if (v === null) return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(Math.round(v * 100) / 100);
}

export function PathToVerified({ side }: { side: 'creator' | 'brand' }) {
  const q = useVerificationProgress(side);
  const evaluate = useEvaluateVerification(side);
  if (q.isPending) return <SkeletonCard lines={4} />;
  if (q.isError) return null;
  const p = q.data;
  const next = p.tiers.find((t) => t.tier === p.nextTier);
  const met = next ? next.criteria.filter((c) => c.met).length : 0;
  const pct = next && next.criteria.length ? Math.round((met / next.criteria.length) * 100) : 100;

  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-4" aria-label="Path to verified">
      <SectionTitle
        title={p.nextTier ? `Path to ${tierLabelOf(p.nextTier)}` : 'Top tier reached ✦'}
        action={
          <PillButton size="sm" variant="ghost" trailingIcon={null} leadingIcon={<RefreshCw />} loading={evaluate.isPending} onClick={() => evaluate.mutate()}>
            Check again
          </PillButton>
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-label text-on-surface-variant">
        Current: {p.currentTier ? <TierBadge tier={p.currentTier} /> : <span>No badge yet</span>}
        {p.pendingCandidate ? <span className="rounded-pill bg-warning-soft px-3 py-0.5 text-caption text-warning">{tierLabelOf(p.pendingCandidate.tier)} awaiting review</span> : null}
      </div>
      {next ? (
        <>
          <div className="h-2 overflow-hidden rounded-pill bg-surface-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
            <span className="block h-full rounded-pill bg-gradient-primary shadow-none transition-[width] duration-700" style={{ width: `${pct}%` }} />
          </div>
          <ul aria-label="Checklist" className="stagger-in space-y-2">
            {next.criteria.map((c) => (
              <li key={c.key} className="flex items-center gap-3">
                <span className={cn('flex size-6 items-center justify-center rounded-full', c.met ? 'bg-success-soft text-success' : 'bg-surface-muted text-on-surface-variant')}>
                  {c.met ? <DrawCheck size={14} /> : <Circle className="size-3" />}
                </span>
                <span className={cn('flex-1 text-body', c.met ? 'text-on-surface' : 'text-on-surface-variant')}>{c.label}</span>
                <span className="text-caption tabular text-on-surface-variant">
                  {show(c.actual)} / {show(c.required)}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </GlassCard>
  );
}
