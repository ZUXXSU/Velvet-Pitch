'use client';

import { isApiError, useReviewState, useSubmitReview, type Review } from '@velvet/api-client';
import { Banner, DrawCheck, GlassCard, PillButton, PillTextarea, SectionTitle, SkeletonCard, SparkleBurst, VelvetLoader } from '@velvet/ui';
import { useState } from 'react';
import { Stars, StarInput } from './stars';

const criteria = {
  creator: [
    { key: 'paymentTimeliness', label: 'Paid on time' },
    { key: 'communication', label: 'Communication' },
    { key: 'briefClarity', label: 'Clear brief' },
  ],
  brand: [
    { key: 'quality', label: 'Content quality' },
    { key: 'timeliness', label: 'On time' },
    { key: 'professionalism', label: 'Professionalism' },
  ],
} as const;

function ReviewCard({ review, title }: { review: Review; title: string }) {
  return (
    <div className="fade-up space-y-2 rounded-card bg-surface-muted/60 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-label font-semibold text-on-surface">{title}</span>
        <Stars value={review.overall} />
      </div>
      {review.text ? <p className="text-body text-on-surface">{review.text}</p> : null}
    </div>
  );
}

export function ReviewPanel({ side, applicationId, counterpart }: { side: 'creator' | 'brand'; applicationId: string; counterpart: string }) {
  const state = useReviewState(side, applicationId);
  const submit = useSubmitReview(side);
  const fields = criteria[side];
  const [scores, setScores] = useState<Record<string, number>>({});
  const [text, setText] = useState('');
  const [burst, setBurst] = useState(0);

  if (state.isPending) return <SkeletonCard lines={3} />;
  if (state.isError || !state.data.eligible) return null;
  const { mine, theirs } = state.data;
  const theirsRevealed = theirs && 'id' in theirs && theirs.revealed ? theirs : null;
  const theirsWaiting = theirs && !('id' in theirs && theirs.revealed);
  const complete = fields.every((f) => (scores[f.key] ?? 0) > 0);

  const send = () =>
    submit.mutate(
      { applicationId, body: { ...Object.fromEntries(fields.map((f) => [f.key, scores[f.key]!])), text: text.trim() || undefined } as never },
      { onSuccess: () => setBurst((n) => n + 1) },
    );

  return (
    <GlassCard radius="xl" padding="lg" className="fade-up relative space-y-4" aria-label="Rating">
      <SparkleBurst trigger={burst} />
      <SectionTitle title={mine ? 'Your rating' : `Rate ${counterpart}`} />
      {mine ? (
        <>
          <ReviewCard review={mine} title="You rated" />
          {theirsRevealed ? (
            <ReviewCard review={theirsRevealed} title={`${counterpart} rated you`} />
          ) : (
            <div role="status" className="flex items-center gap-3 rounded-card bg-accent-soft/50 p-4 text-label text-on-surface">
              {theirsWaiting ? <DrawCheck size={18} className="text-success" /> : <VelvetLoader size={28} label="Waiting" />}
              <span>
                {theirsWaiting
                  ? `${counterpart} has rated too. Both reviews unlock together shortly.`
                  : `Waiting for the other side. Ratings stay hidden until ${counterpart} rates or 14 days pass.`}
              </span>
            </div>
          )}
        </>
      ) : (
        <>
          {theirsWaiting ? <Banner tone="info">{counterpart} has already rated. Rate back to reveal both reviews.</Banner> : null}
          <div className="space-y-2">
            {fields.map((f) => (
              <StarInput key={f.key} label={f.label} value={scores[f.key] ?? 0} onChange={(v) => setScores((s) => ({ ...s, [f.key]: v }))} />
            ))}
          </div>
          <PillTextarea label="Review" hint="Optional. Shown publicly after both sides rate." rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          {submit.isError ? (
            <Banner tone="danger">
              {isApiError(submit.error) && submit.error.code === 'ALREADY_REVIEWED' ? 'You have already rated this collab.' : isApiError(submit.error) ? submit.error.message : 'Could not send your rating'}
            </Banner>
          ) : null}
          <div className="flex justify-end">
            <PillButton disabled={!complete} loading={submit.isPending} onClick={send}>
              Submit rating
            </PillButton>
          </div>
        </>
      )}
    </GlassCard>
  );
}
