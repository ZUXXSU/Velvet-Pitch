'use client';

import { useAdminReviews, useRemoveReview, type AdminReview } from '@velvet/api-client';
import { Dialog, EmptyState, ErrorState, GlassCard, PageHeader, Pagination, PillButton, PillTextarea, SegmentedPills, SkeletonList, StatusChip, formatRelative, toast } from '@velvet/ui';
import { Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const PAGE_SIZE = 15;
type View = 'flagged' | 'all' | 'removed';

function RemoveDialog({ review, onOpenChange }: { review: AdminReview | null; onOpenChange: (o: boolean) => void }) {
  const [reason, setReason] = useState('');
  const remove = useRemoveReview();
  const valid = reason.trim().length >= 5;
  return (
    <Dialog
      open={!!review}
      onOpenChange={onOpenChange}
      title="Remove review"
      description={review ? `${review.reviewer.name} · ${review.campaign.title}` : undefined}
      footer={
        <PillButton
          fullWidth
          variant="danger"
          disabled={!valid}
          loading={remove.isPending}
          onClick={() =>
            review &&
            remove.mutate(
              { id: review.id, reason: reason.trim() },
              {
                onSuccess: () => {
                  toast.success('Review removed');
                  setReason('');
                  onOpenChange(false);
                },
                onError: (e) => toast.error(errorMessage(e)),
              },
            )
          }
        >
          Remove
        </PillButton>
      }
    >
      <PillTextarea label="Reason" required rows={4} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} hint="At least 5 characters. Logged to the audit trail." />
    </Dialog>
  );
}

export function ReviewsQueue() {
  const [view, setView] = useState<View>('flagged');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminReview | null>(null);
  const q = useAdminReviews({ flagged: view === 'flagged' ? 'reciprocal' : undefined, removed: view === 'removed' ? true : undefined, page, pageSize: PAGE_SIZE });
  const rows = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Reviews" subtitle="Moderate creator and brand reviews. Reciprocal rating rings are flagged automatically." />
      <div className="max-w-full overflow-x-auto">
        <SegmentedPills
          ariaLabel="Reviews view"
          size="sm"
          value={view}
          onChange={(v) => {
            setView(v);
            setPage(1);
          }}
          options={[
            { value: 'flagged', label: 'Flagged' },
            { value: 'all', label: 'All' },
            { value: 'removed', label: 'Removed' },
          ]}
        />
      </div>
      {q.isPending ? (
        <SkeletonList rows={6} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : rows.length ? (
        <div className="space-y-4">
          <ul className="stagger-in space-y-3">
            {rows.map((r) => (
              <li key={r.id}>
                <GlassCard radius="xl" padding="md" className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 break-words text-label font-semibold text-on-surface">
                      {r.reviewer.name} · {r.campaign.title}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular text-label text-on-surface">
                      <Star className="size-4 text-gold" /> {r.overall.toFixed(1)}
                    </span>
                    {r.flagged ? <StatusChip status="pending" label="Reciprocal" /> : null}
                    {r.removedAt ? <StatusChip status="rejected" label="Removed" /> : null}
                  </div>
                  {r.text ? <p className="break-words text-body text-on-surface-variant">{r.text}</p> : null}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-caption text-on-surface-variant">
                      {r.direction.replace(/_/g, ' ')}
                      {r.removedAt ?? r.revealedAt ? ` · ${formatRelative((r.removedAt ?? r.revealedAt) as string)}` : ''}
                    </span>
                    {!r.removedAt ? (
                      <PillButton size="sm" variant="secondary" trailingIcon={null} leadingIcon={<Trash2 />} onClick={() => setTarget(r)}>
                        Remove
                      </PillButton>
                    ) : null}
                  </div>
                </GlassCard>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} onPageChange={setPage} />
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyNotifications" title="Nothing to moderate ✦" description="Flagged and reported reviews show up here." />
        </GlassCard>
      )}
      <RemoveDialog review={target} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  );
}
