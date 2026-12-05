'use client';

import { useAdminEscrow, useAdminEscrows, useResolveEscrow, type Escrow, type EscrowStatus } from '@velvet/api-client';
import {
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  SegmentedPills,
  Sheet,
  SkeletonList,
  StatTile,
  cn,
  formatDateTime,
  formatPaise,
  formatRelative,
  rupeesToPaise,
  toast,
  toneClass,
  type Tone,
} from '@velvet/ui';
import { Gavel, IndianRupee, ShieldCheck, Undo2 } from 'lucide-react';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { errorMessage } from '@/lib/errors';

const filters = ['all', 'disputed', 'funded', 'awaiting_funding', 'released', 'refunded', 'split', 'cancelled'] as const;
const label: Record<string, string> = { all: 'All', awaiting_funding: 'Awaiting funding', funded: 'Funded', disputed: 'Disputed', resolving: 'Resolving', released: 'Released', refunded: 'Refunded', split: 'Split', cancelled: 'Cancelled' };
const tone: Record<string, Tone> = { awaiting_funding: 'neutral', funded: 'info', disputed: 'danger', resolving: 'warning', released: 'success', refunded: 'warning', split: 'accent', cancelled: 'neutral' };

function Chip({ status }: { status: string }) {
  return <span className={cn('inline-flex shrink-0 items-center rounded-pill px-2.5 py-0.5 text-caption font-semibold ring-1', toneClass[tone[status] ?? 'neutral'])}>{label[status] ?? status}</span>;
}

function Detail({ id, onResolve }: { id: string; onResolve: (e: Escrow) => void }) {
  const q = useAdminEscrow(id);
  if (q.isPending) return <SkeletonList rows={4} />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const e = q.data;
  const held = e.amountPaise - e.releasedPaise - e.refundedPaise;
  const resolvable = e.status === 'disputed' || e.status === 'funded';
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-title text-on-surface">{e.campaignTitle}</p>
          <p className="truncate text-caption text-on-surface-variant">
            {e.brandName} → {e.creatorName}
          </p>
        </div>
        <Chip status={e.status} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile icon={<IndianRupee />} label="Amount" value={formatPaise(e.amountPaise)} />
        <StatTile icon={<ShieldCheck />} label="Held" value={formatPaise(Math.max(0, held))} />
        <StatTile icon={<Undo2 />} label="Released / refunded" value={`${formatPaise(e.releasedPaise)} / ${formatPaise(e.refundedPaise)}`} />
      </div>
      {e.dispute ? (
        <GlassCard title="Dispute">
          <p className="text-label text-on-surface">{e.dispute.reason}</p>
          {e.dispute.details ? <p className="mt-1 whitespace-pre-line text-caption text-on-surface-variant">{e.dispute.details}</p> : null}
          <p className="mt-2 text-caption text-on-surface-variant">
            Raised by {e.dispute.raisedBy} · {formatDateTime(e.dispute.createdAt)} · {e.dispute.status}
          </p>
          {e.dispute.resolution ? (
            <p className="mt-2 text-caption text-on-surface">
              Resolution: {e.dispute.resolution}
              {e.dispute.creatorSharePaise !== null ? ` · creator ${formatPaise(e.dispute.creatorSharePaise)}` : ''}
              {e.dispute.note ? ` · ${e.dispute.note}` : ''}
            </p>
          ) : null}
        </GlassCard>
      ) : null}
      <GlassCard title="Timeline">
        <ol className="stagger-in relative space-y-4 border-l-2 border-outline pl-5">
          {[...e.timeline].reverse().map((ev, i) => (
            <li key={`${ev.kind}-${ev.at}-${i}`} className="relative">
              <span aria-hidden className="absolute -left-[27px] top-1 size-3 rounded-full bg-accent ring-4 ring-surface-solid" />
              <p className="text-label text-on-surface">
                {ev.label}
                {ev.amountPaise !== null ? <span className="ml-2 tabular text-on-surface-variant">{formatPaise(ev.amountPaise)}</span> : null}
              </p>
              <p className="text-caption text-on-surface-variant">
                {formatDateTime(ev.at)} · {ev.actorType}
              </p>
              {ev.note ? <p className="text-caption text-on-surface">{ev.note}</p> : null}
            </li>
          ))}
        </ol>
      </GlassCard>
      {resolvable ? (
        <PillButton size="md" trailingIcon={<Gavel />} onClick={() => onResolve(e)}>
          Resolve
        </PillButton>
      ) : null}
    </div>
  );
}

export function EscrowConsole() {
  const [s, set] = useQueryStates({ status: parseAsStringLiteral(filters).withDefault('all'), page: parseAsInteger.withDefault(1), id: parseAsString }, { history: 'replace' });
  const q = useAdminEscrows(s.status === 'all' ? undefined : (s.status as EscrowStatus), s.page);
  const resolve = useResolveEscrow();
  const [target, setTarget] = useState<Escrow | null>(null);
  const [resolution, setResolution] = useState<'refund' | 'release' | 'split'>('release');
  const [share, setShare] = useState('');
  const items = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / (q.data?.meta.pageSize ?? 25)));
  const held = target ? target.amountPaise - target.releasedPaise - target.refundedPaise : 0;
  const sharePaise = rupeesToPaise(share);
  const shareError = resolution === 'split' && (sharePaise === null || sharePaise < 0 || sharePaise > held) ? `Enter ₹0 – ${formatPaise(held)}` : undefined;
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Payment protection" subtitle="Escrow holds, disputes and resolutions." />
      <div className="fade-up overflow-x-auto">
        <SegmentedPills ariaLabel="Status" size="sm" value={s.status} onChange={(v) => void set({ status: v, page: 1 })} options={filters.map((v) => ({ value: v, label: label[v] ?? v }))} />
      </div>
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={4} />
      ) : items.length ? (
        <ul className="stagger-in space-y-3">
          {items.map((e) => (
            <li key={e.id}>
              <button type="button" className="block w-full rounded-card-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" onClick={() => void set({ id: e.id })}>
                <GlassCard interactive padding="md" className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-label font-semibold text-on-surface">{e.campaignTitle}</p>
                    <p className="truncate text-caption text-on-surface-variant">
                      {e.brandName} → {e.creatorName} · {formatRelative(e.createdAt)}
                    </p>
                  </div>
                  <span className="text-label tabular text-on-surface">{formatPaise(e.amountPaise)}</span>
                  <Chip status={e.status} />
                </GlassCard>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <GlassCard>
          <EmptyState compact title="No escrows" description="Nothing matches this filter." />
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
      <Sheet open={!!s.id} onOpenChange={(o) => !o && void set({ id: null })} title="Escrow" size="lg">
        {s.id ? (
          <Detail
            id={s.id}
            onResolve={(e) => {
              setResolution(e.dispute?.raisedBy === 'brand' ? 'refund' : 'release');
              setShare('');
              setTarget(e);
            }}
          />
        ) : null}
      </Sheet>
      <ReasonDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title="Resolve escrow"
        description={target ? `${formatPaise(held)} on hold for ${target.creatorName}.` : undefined}
        label="Resolution note"
        minLength={3}
        confirmLabel="Resolve"
        loading={resolve.isPending}
        onConfirm={(note) => {
          if (!target || shareError) return;
          resolve.mutate(
            { escrowId: target.id, resolution, note, creatorSharePaise: resolution === 'split' ? (sharePaise ?? 0) : undefined },
            { onSuccess: () => { toast.success('Escrow resolved'); setTarget(null); }, onError: (e) => toast.error(errorMessage(e)) },
          );
        }}
      >
        <SegmentedPills
          ariaLabel="Resolution"
          fullWidth
          value={resolution}
          onChange={setResolution}
          options={[
            { value: 'release', label: 'Release' },
            { value: 'refund', label: 'Refund' },
            { value: 'split', label: 'Split' },
          ]}
        />
        {resolution === 'split' ? <PillInput label="Creator share (₹)" inputMode="decimal" value={share} onChange={(e) => setShare(e.target.value)} error={shareError} placeholder="e.g. 2500" /> : null}
      </ReasonDialog>
    </div>
  );
}
