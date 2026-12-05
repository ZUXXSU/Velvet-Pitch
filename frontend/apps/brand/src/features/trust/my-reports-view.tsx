'use client';

import { useMyReports } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, SkeletonList, StatusChip, formatDate } from '@velvet/ui';
import { Flag } from 'lucide-react';

const label = (v: string) => v.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function MyReportsView() {
  const q = useMyReports();
  if (q.isPending) return <SkeletonList rows={4} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data.length)
    return (
      <div className="card-solid fade-up rounded-card-xl">
        <EmptyState image="emptySearch" title="No reports filed" description="Reports you send to our trust team show up here with their outcome." />
      </div>
    );
  return (
    <ul className="stagger-in space-y-3">
      {q.data.map((r) => (
        <li key={r.id}>
          <GlassCard radius="xl" padding="md" className="flex flex-wrap items-center gap-3">
            <span className="icon-3d flex size-10 shrink-0 items-center justify-center rounded-full bg-chip text-accent">
              <Flag className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="break-words text-label font-semibold text-on-surface">
                {label(r.reason)} · {label(r.targetType)}
              </p>
              <p className="text-caption text-on-surface-variant">
                Filed {formatDate(r.createdAt)}
                {r.resolvedAt ? ` · resolved ${formatDate(r.resolvedAt)}` : ''}
              </p>
              {r.outcome ? <p className="mt-1 break-words text-body text-on-surface-variant">{label(r.outcome)}</p> : null}
            </div>
            <StatusChip status={r.status === 'open' ? 'pending' : 'completed'} label={r.status === 'open' ? 'Under review' : 'Resolved'} />
          </GlassCard>
        </li>
      ))}
    </ul>
  );
}
