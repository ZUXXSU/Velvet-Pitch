'use client';

import { isApiError, useReplyReview, type CursorList, type RatingSummary, type Review } from '@velvet/api-client';
import { Avatar, EmptyState, ErrorState, GlassCard, PillButton, PillTextarea, SkeletonList, formatDate, toast } from '@velvet/ui';
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { ReportButton } from './report-sheet';
import { Stars, ratingBreakdown } from './stars';

export function RatingSummaryCard({ rating, reviews }: { rating?: RatingSummary | null; reviews: Review[] }) {
  const rows = ratingBreakdown(reviews.map((r) => r.overall));
  return (
    <GlassCard radius="xl" padding="lg" className="fade-up flex flex-wrap items-center gap-6">
      <div className="text-center">
        <p className="text-display tabular text-on-surface">{rating?.average != null ? rating.average.toFixed(1) : '—'}</p>
        <Stars value={rating?.average ?? null} size={18} />
        <p className="mt-1 text-caption text-on-surface-variant">{rating?.count ?? 0} ratings</p>
      </div>
      <ul aria-label="Star breakdown" className="min-w-48 flex-1 space-y-1.5">
        {rows.map((r) => (
          <li key={r.star} className="flex items-center gap-2 text-caption text-on-surface-variant">
            <span className="w-3 tabular">{r.star}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-pill bg-surface-muted">
              <span className="block h-full origin-left rounded-pill bg-gradient-primary transition-[width] duration-700" style={{ width: `${r.pct}%` }} />
            </span>
            <span className="w-8 text-right tabular">{r.count}</span>
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}

function ReviewItem({ review, canReply }: { review: Review; canReply: boolean }) {
  const reply = useReplyReview();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  return (
    <li className="glass min-w-0 space-y-3 rounded-card p-4">
      <div className="flex items-center gap-3">
        <Avatar src={review.reviewer.avatarUrl} name={review.reviewer.name} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-label font-semibold text-on-surface">{review.reviewer.name}</p>
          <p className="truncate text-caption text-on-surface-variant">
            {review.campaign.title} · {formatDate(review.revealedAt ?? review.createdAt)}
          </p>
        </div>
        <Stars value={review.overall} />
        <ReportButton targetType="review" targetId={review.id} targetName="this review" size="sm" />
      </div>
      {review.text ? <p className="text-body text-on-surface">{review.text}</p> : null}
      {review.reply ? (
        <div className="ml-4 rounded-card bg-accent-soft/50 p-3">
          <p className="text-caption font-semibold text-accent-text">Reply</p>
          <p className="text-body text-on-surface">{review.reply.text}</p>
        </div>
      ) : canReply ? (
        open ? (
          <div className="space-y-2">
            <PillTextarea label="Your reply" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex justify-end gap-2">
              <PillButton size="sm" variant="ghost" trailingIcon={null} onClick={() => setOpen(false)}>
                Cancel
              </PillButton>
              <PillButton
                size="sm"
                trailingIcon={null}
                disabled={!text.trim()}
                loading={reply.isPending}
                onClick={() =>
                  reply.mutate(
                    { reviewId: review.id, text: text.trim() },
                    {
                      onSuccess: () => toast.success('Reply posted'),
                      onError: (e) => toast.error(isApiError(e) && e.code === 'REPLY_EXISTS' ? 'You have already replied' : e),
                    },
                  )
                }
              >
                Post reply
              </PillButton>
            </div>
          </div>
        ) : (
          <PillButton size="sm" variant="ghost" trailingIcon={null} onClick={() => setOpen(true)}>
            Reply
          </PillButton>
        )
      ) : null}
    </li>
  );
}

export function ReviewsList({
  query,
  rating,
  canReply = false,
}: {
  query: UseInfiniteQueryResult<InfiniteData<CursorList<Review>>>;
  rating?: RatingSummary | null;
  canReply?: boolean;
}) {
  if (query.isPending) return <SkeletonList rows={3} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const reviews = query.data.pages.flatMap((p) => p.data);
  return (
    <div className="space-y-4">
      <RatingSummaryCard rating={rating ?? { average: null, count: reviews.length }} reviews={reviews} />
      {reviews.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState compact image="emptySearch" title="No reviews yet" description="Reviews appear after both sides rate a completed collab." />
        </div>
      ) : (
        <ul aria-label="Reviews" className="stagger-in grid grid-cols-1 gap-3">
          {reviews.map((r) => (
            <ReviewItem key={r.id} review={r} canReply={canReply} />
          ))}
        </ul>
      )}
      {query.hasNextPage ? (
        <div className="flex justify-center">
          <PillButton size="sm" variant="secondary" trailingIcon={null} loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            More reviews
          </PillButton>
        </div>
      ) : null}
    </div>
  );
}
