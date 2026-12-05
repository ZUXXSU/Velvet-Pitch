'use client';

import {
  isApiError,
  useApplicationEscrow,
  useBrandEscrow,
  useBrandEscrows,
  useCampaignProtection,
  useCreatorEscrow,
  useCreatorEscrows,
  useEscrowDispute,
  useFundEscrow,
  useReleaseEscrow,
  type Escrow,
} from '@velvet/api-client';
import {
  Avatar,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  GlassCard,
  PillButton,
  SegmentedPills,
  SkeletonList,
  StatTile,
  StatusChip,
  cn,
  formatDate,
  formatDateTime,
  formatPaise,
  pillButtonClass,
  toast,
  toneClass,
  type Tone,
} from '@velvet/ui';
import { CheckCircle2, Clock, IndianRupee, ShieldAlert, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { errorMessage } from '@/lib/errors';

export const escrowTone: Record<string, Tone> = {
  awaiting_funding: 'neutral',
  funded: 'info',
  disputed: 'danger',
  resolving: 'warning',
  released: 'success',
  refunded: 'warning',
  split: 'accent',
  cancelled: 'neutral',
};
export const escrowLabel: Record<string, string> = {
  awaiting_funding: 'Awaiting funding',
  funded: 'Protected',
  disputed: 'Disputed',
  resolving: 'Resolving',
  released: 'Released',
  refunded: 'Refunded',
  split: 'Split',
  cancelled: 'Cancelled',
};

export function EscrowStatusChip({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center rounded-pill px-2.5 py-0.5 text-caption font-semibold ring-1', toneClass[escrowTone[status] ?? 'neutral'])}>
      {escrowLabel[status] ?? status}
    </span>
  );
}

export function PaymentProtectedBadge({ className }: { className?: string }) {
  return (
    <span className={cn('pop-in inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-label font-semibold ring-1', toneClass.success, className)}>
      <ShieldCheck className="size-4" aria-hidden />
      Payment protected
    </span>
  );
}

export function CampaignProtectionBadge({ campaignId }: { campaignId: string }) {
  const q = useCampaignProtection(campaignId);
  if (!q.data?.protected) return null;
  return <PaymentProtectedBadge />;
}

type Filter = 'all' | 'active' | 'disputed' | 'closed';
const ACTIVE = new Set(['awaiting_funding', 'funded', 'resolving']);
const CLOSED = new Set(['released', 'refunded', 'split', 'cancelled']);

export function EscrowList({ side, hrefFor }: { side: 'brand' | 'creator'; hrefFor: (id: string) => string }) {
  const brand = useBrandEscrows();
  const creator = useCreatorEscrows();
  const q = side === 'brand' ? brand : creator;
  const [filter, setFilter] = useState<Filter>('all');
  const rows = useMemo(() => {
    const all = q.data?.data ?? [];
    if (filter === 'active') return all.filter((e) => ACTIVE.has(e.status));
    if (filter === 'disputed') return all.filter((e) => e.status === 'disputed');
    if (filter === 'closed') return all.filter((e) => CLOSED.has(e.status));
    return all;
  }, [q.data, filter]);
  const all = q.data?.data ?? [];
  const held = all.filter((e) => e.status === 'funded' || e.status === 'disputed' || e.status === 'resolving').reduce((s, e) => s + e.amountPaise - e.releasedPaise - e.refundedPaise, 0);
  const released = all.reduce((s, e) => s + e.releasedPaise, 0);
  if (q.isPending) return <SkeletonList rows={4} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <div className="space-y-5">
      <div className="stagger-in grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile icon={<ShieldCheck />} label="In protection" value={formatPaise(held)} />
        <StatTile icon={<CheckCircle2 />} label="Released" value={formatPaise(released)} />
        <StatTile icon={<ShieldAlert />} label="Disputes" value={String(all.filter((e) => e.status === 'disputed').length)} />
      </div>
      <SegmentedPills
        ariaLabel="Filter"
        value={filter}
        onChange={setFilter}
        size="sm"
        options={[
          { value: 'all', label: 'All' },
          { value: 'active', label: 'Active' },
          { value: 'disputed', label: 'Disputed' },
          { value: 'closed', label: 'Closed' },
        ]}
      />
      {rows.length === 0 ? (
        <GlassCard>
          <EmptyState
            compact
            title="No protected payments yet"
            description={side === 'brand' ? 'Fund escrow for a hired creator to hold the fee safely until you approve their content.' : 'When a brand funds escrow for your collab, it shows up here.'}
          />
        </GlassCard>
      ) : (
        <ul className="stagger-in space-y-3">
          {rows.map((e) => (
            <li key={e.id}>
              <Link href={hrefFor(e.id)} className="block rounded-card-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <GlassCard interactive padding="md" className="flex flex-wrap items-center gap-3">
                  {side === 'brand' ? <Avatar src={e.creatorAvatarUrl} name={e.creatorName} size={44} /> : <Avatar src={e.brandLogoUrl} name={e.brandName} size={44} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-title text-on-surface">{side === 'brand' ? e.creatorName : e.brandName}</p>
                    <p className="truncate text-caption text-on-surface-variant">{e.campaignTitle}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-title tabular text-on-surface">{formatPaise(e.amountPaise)}</span>
                    <EscrowStatusChip status={e.status} />
                  </div>
                </GlassCard>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EscrowTimeline({ escrow }: { escrow: Escrow }) {
  if (!escrow.timeline.length) return <p className="text-caption text-on-surface-variant">No activity yet.</p>;
  return (
    <ol className="stagger-in relative space-y-4 border-l-2 border-outline pl-5">
      {[...escrow.timeline].reverse().map((ev, i) => (
        <li key={`${ev.kind}-${ev.at}-${i}`} className="relative">
          <span aria-hidden className="absolute -left-[27px] top-1 size-3 rounded-full bg-accent ring-4 ring-surface-solid" />
          <p className="text-label text-on-surface">
            {ev.label}
            {ev.amountPaise !== null ? <span className="ml-2 tabular text-on-surface-variant">{formatPaise(ev.amountPaise)}</span> : null}
          </p>
          <p className="text-caption text-on-surface-variant">
            {formatDateTime(ev.at)} · {ev.actorType}
          </p>
          {ev.note ? <p className="mt-1 text-caption text-on-surface">{ev.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}

export function DisputeDialog({ open, onOpenChange, escrowId, side }: { open: boolean; onOpenChange: (v: boolean) => void; escrowId: string; side: 'brand' | 'creator' }) {
  const m = useEscrowDispute(side);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const submit = () =>
    m.mutate(
      { escrowId, reason: reason.trim(), details: details.trim() || undefined },
      {
        onSuccess: () => {
          toast.success('Dispute raised', { description: 'Payment stays on hold while our team reviews it.' });
          onOpenChange(false);
          setReason('');
          setDetails('');
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Raise a dispute"
      description="Funds stay locked until an admin resolves the dispute."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <PillButton variant="ghost" size="md" trailingIcon={null} onClick={() => onOpenChange(false)}>
            Cancel
          </PillButton>
          <PillButton variant="danger" size="md" trailingIcon={null} loading={m.isPending} disabled={reason.trim().length < 3} onClick={submit}>
            Raise dispute
          </PillButton>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Reason" htmlFor="dispute-reason" required>
          <input
            id="dispute-reason"
            value={reason}
            maxLength={120}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Deliverables not as agreed"
            className="w-full rounded-field bg-surface-muted px-3 py-2.5 text-body text-on-surface outline-none focus:ring-2 focus:ring-accent"
          />
        </Field>
        <Field label="Details" htmlFor="dispute-details">
          <textarea
            id="dispute-details"
            value={details}
            maxLength={2000}
            rows={4}
            onChange={(e) => setDetails(e.target.value)}
            className="w-full rounded-field bg-surface-muted px-3 py-2.5 text-body text-on-surface outline-none focus:ring-2 focus:ring-accent"
          />
        </Field>
      </div>
    </Dialog>
  );
}

function fundError(e: unknown) {
  if (isApiError(e) && e.code === 'PAYMENT_CANCELLED') toast.info('Payment cancelled');
  else toast.error(errorMessage(e));
}

export function EscrowDetail({ id, side }: { id: string; side: 'brand' | 'creator' }) {
  const brand = useBrandEscrow(side === 'brand' ? id : null);
  const creator = useCreatorEscrow(side === 'creator' ? id : null);
  const q = side === 'brand' ? brand : creator;
  const fund = useFundEscrow();
  const release = useReleaseEscrow();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);
  if (q.isPending) return <SkeletonList rows={4} />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const e = q.data;
  const held = e.amountPaise - e.releasedPaise - e.refundedPaise;
  const canDispute = e.status === 'funded';
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <GlassCard className="fade-up">
          <div className="flex flex-wrap items-center gap-3">
            {side === 'brand' ? <Avatar src={e.creatorAvatarUrl} name={e.creatorName} size={56} /> : <Avatar src={e.brandLogoUrl} name={e.brandName} size={56} />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-h3 text-on-surface">{side === 'brand' ? e.creatorName : e.brandName}</p>
              <p className="truncate text-caption text-on-surface-variant">{e.campaignTitle}</p>
            </div>
            <EscrowStatusChip status={e.status} />
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile icon={<IndianRupee />} label="Escrow amount" value={formatPaise(e.amountPaise)} />
            <StatTile icon={<ShieldCheck />} label="On hold" value={formatPaise(Math.max(0, held))} />
            <StatTile icon={<CheckCircle2 />} label="Released" value={formatPaise(e.releasedPaise)} hint={e.refundedPaise ? `Refunded ${formatPaise(e.refundedPaise)}` : undefined} />
          </div>
          {e.autoReleaseAt && e.status === 'funded' ? (
            <p className="mt-4 flex items-center gap-2 text-caption text-on-surface-variant">
              <Clock className="size-4" aria-hidden />
              Auto-releases {formatDate(e.autoReleaseAt)} unless disputed.
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            {side === 'brand' && e.status === 'awaiting_funding' ? (
              <PillButton size="md" loading={fund.isPending} onClick={() => fund.mutate({ applicationId: e.applicationId }, { onSuccess: () => toast.success('Escrow funded', { description: 'The creator can now see the payment is protected.' }), onError: fundError })}>
                Fund escrow
              </PillButton>
            ) : null}
            {side === 'brand' && e.status === 'funded' ? (
              <PillButton size="md" trailingIcon={null} onClick={() => setReleaseOpen(true)}>
                Release payment
              </PillButton>
            ) : null}
            {canDispute ? (
              <PillButton variant="secondary" size="md" trailingIcon={null} onClick={() => setDisputeOpen(true)}>
                Raise dispute
              </PillButton>
            ) : null}
          </div>
        </GlassCard>
        {e.dispute ? (
          <GlassCard title="Dispute" className="fade-up">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-title text-on-surface">{e.dispute.reason}</p>
              <StatusChip status={e.dispute.status} />
            </div>
            {e.dispute.details ? <p className="mt-2 whitespace-pre-line text-body text-on-surface-variant">{e.dispute.details}</p> : null}
            <p className="mt-2 text-caption text-on-surface-variant">
              Raised by {e.dispute.raisedBy} · {formatDateTime(e.dispute.createdAt)}
            </p>
            {e.dispute.resolution ? (
              <div className="mt-3 rounded-[16px] bg-surface-muted p-3 text-caption text-on-surface">
                Resolved: <span className="font-semibold">{e.dispute.resolution}</span>
                {e.dispute.creatorSharePaise !== null ? ` · creator share ${formatPaise(e.dispute.creatorSharePaise)}` : ''}
                {e.dispute.note ? <p className="mt-1 text-on-surface-variant">{e.dispute.note}</p> : null}
              </div>
            ) : null}
          </GlassCard>
        ) : null}
      </div>
      <GlassCard title="Timeline" className="fade-up">
        <EscrowTimeline escrow={e} />
      </GlassCard>
      <DisputeDialog open={disputeOpen} onOpenChange={setDisputeOpen} escrowId={e.id} side={side} />
      <ConfirmDialog
        open={releaseOpen}
        onOpenChange={setReleaseOpen}
        title="Release payment?"
        description={`${formatPaise(held)} will be paid out to ${e.creatorName} in the next payout cycle.`}
        confirmLabel="Release"
        loading={release.isPending}
        onConfirm={() =>
          release.mutate(e.id, {
            onSuccess: () => {
              toast.success('Payment released');
              setReleaseOpen(false);
            },
            onError: (err) => toast.error(errorMessage(err)),
          })
        }
      />
    </div>
  );
}

export function ApplicationEscrowCard({ applicationId, hired, detailHref }: { applicationId: string; hired: boolean; detailHref: (id: string) => string }) {
  const q = useApplicationEscrow(applicationId);
  const fund = useFundEscrow();
  const e = q.data?.escrow ?? null;
  if (!hired && !e) return null;
  if (q.isPending) return null;
  return (
    <GlassCard title="Payment protection" className="fade-up">
      {e && e.status !== 'awaiting_funding' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PaymentProtectedBadge />
            <EscrowStatusChip status={e.status} />
          </div>
          <p className="text-h3 tabular text-on-surface">{formatPaise(e.amountPaise)}</p>
          <Link href={detailHref(e.id)} className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
            View escrow
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-body text-on-surface-variant">Hold the creator fee in escrow. It’s released when you approve the draft, or automatically after the review window.</p>
          <PillButton
            size="md"
            loading={fund.isPending}
            onClick={() => fund.mutate({ applicationId }, { onSuccess: () => toast.success('Escrow funded', { description: 'Payment is now protected.' }), onError: fundError })}
          >
            Fund escrow
          </PillButton>
        </div>
      )}
    </GlassCard>
  );
}
