'use client';

import { useAdminAudienceQueue, useRecomputeAudience, useReviewAudience, type AdminAudienceQuality, type AudienceReviewStatus } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, PillButton, SegmentedPills, SkeletonList, StatusChip, cn, formatCount, formatRelative, toast, toneClass } from '@velvet/ui';
import { AlertTriangle, Check, RefreshCw, ShieldX } from 'lucide-react';
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { errorMessage } from '@/lib/errors';

const statuses = ['pending', 'cleared', 'confirmed', 'all'] as const;
const bandTone = { high: toneClass.success, medium: toneClass.warning, low: toneClass.danger } as const;
const sevTone: Record<string, string> = { high: toneClass.danger, medium: toneClass.warning, low: toneClass.neutral };

function Row({ r, onClear, onConfirm }: { r: AdminAudienceQuality; onClear: () => void; onConfirm: () => void }) {
  const recompute = useRecomputeAudience();
  return (
    <GlassCard className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn('flex size-14 shrink-0 items-center justify-center rounded-full text-h3 font-bold tabular ring-2', bandTone[r.band])}>{r.score}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-label font-semibold text-on-surface">{r.creatorName}</p>
          <p className="truncate text-caption text-on-surface-variant">
            {r.handle ? `@${r.handle} · ` : ''}
            {formatCount(r.followers)} followers{r.tier ? ` · ${r.tier}` : ''} · scored {formatRelative(r.computedAt)}
          </p>
        </div>
        <StatusChip status={r.reviewStatus === 'cleared' ? 'completed' : r.reviewStatus === 'confirmed' ? 'rejected' : 'pending'} label={r.reviewStatus} />
      </div>
      {r.flags.length ? (
        <ul className="flex flex-wrap gap-2">
          {r.flags.map((f) => (
            <li key={f.key} className={cn('inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-caption ring-1', sevTone[f.severity] ?? sevTone.low)}>
              <AlertTriangle className="size-3.5" aria-hidden />
              {f.label}
            </li>
          ))}
        </ul>
      ) : null}
      {r.reviewNote ? <p className="text-caption text-on-surface-variant">Note: {r.reviewNote}</p> : null}
      <div className="flex flex-wrap gap-2">
        {r.reviewStatus !== 'cleared' ? (
          <PillButton size="sm" trailingIcon={<Check />} onClick={onClear}>
            Clear
          </PillButton>
        ) : null}
        {r.reviewStatus !== 'confirmed' ? (
          <PillButton size="sm" variant="danger" trailingIcon={<ShieldX />} onClick={onConfirm}>
            Confirm fraud
          </PillButton>
        ) : null}
        <PillButton
          size="sm"
          variant="secondary"
          trailingIcon={<RefreshCw />}
          loading={recompute.isPending}
          onClick={() => recompute.mutate(r.creatorId, { onSuccess: (d) => toast.success(`Recomputed: ${d.score}/100`), onError: (e) => toast.error(errorMessage(e)) })}
        >
          Recompute
        </PillButton>
      </div>
    </GlassCard>
  );
}

export function AudienceQueue() {
  const [s, set] = useQueryStates({ status: parseAsStringLiteral(statuses).withDefault('pending'), page: parseAsInteger.withDefault(1) }, { history: 'replace' });
  const q = useAdminAudienceQueue(s.status as AudienceReviewStatus | 'all', s.page);
  const review = useReviewAudience();
  const [target, setTarget] = useState<{ r: AdminAudienceQuality; decision: 'cleared' | 'confirmed' } | null>(null);
  const items = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / (q.data?.meta.pageSize ?? 25)));
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Audience quality" subtitle="Creators whose follower or engagement patterns look suspicious." />
      <SegmentedPills ariaLabel="Review status" value={s.status} onChange={(v) => void set({ status: v, page: 1 })} options={statuses.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={3} />
      ) : items.length ? (
        <div className="stagger-in space-y-3">
          {items.map((r) => (
            <Row key={r.creatorId} r={r} onClear={() => setTarget({ r, decision: 'cleared' })} onConfirm={() => setTarget({ r, decision: 'confirmed' })} />
          ))}
        </div>
      ) : (
        <GlassCard>
          <EmptyState compact title="Queue is clear" description="No creators in this state." />
        </GlassCard>
      )}
      {pages > 1 ? (
        <div className="flex items-center justify-center gap-3">
          <PillButton size="sm" variant="secondary" trailingIcon={null} disabled={s.page <= 1} onClick={() => void set({ page: s.page - 1 })}>
            Previous
          </PillButton>
          <span className="text-caption tabular text-on-surface-variant">
            {s.page} / {pages}
          </span>
          <PillButton size="sm" variant="secondary" trailingIcon={null} disabled={s.page >= pages} onClick={() => void set({ page: s.page + 1 })}>
            Next
          </PillButton>
        </div>
      ) : null}
      <ReasonDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title={target?.decision === 'confirmed' ? `Confirm suspicious audience for ${target?.r.creatorName}?` : `Clear ${target?.r.creatorName ?? ''}?`}
        label="Note"
        required={false}
        minLength={0}
        destructive={target?.decision === 'confirmed'}
        confirmLabel={target?.decision === 'confirmed' ? 'Confirm' : 'Clear'}
        loading={review.isPending}
        onConfirm={(note) =>
          target &&
          review.mutate(
            { creatorId: target.r.creatorId, decision: target.decision, note: note || undefined },
            { onSuccess: () => { toast.success('Review saved'); setTarget(null); }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </div>
  );
}
