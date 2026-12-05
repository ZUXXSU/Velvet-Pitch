'use client';

import { adminTrustSafetyApi, useAdminVerifications, useDecideVerification, type AdminBrandVerification, type BrandVerificationStatus } from '@velvet/api-client';
import { Avatar, EmptyState, ErrorState, GlassCard, PageHeader, PillButton, SegmentedPills, SkeletonList, StatusChip, formatRelative, toast } from '@velvet/ui';
import { Check, CheckCircle2, ExternalLink, X, XCircle } from 'lucide-react';
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { errorMessage } from '@/lib/errors';

const statuses = ['pending', 'auto_approved', 'approved', 'rejected', 'all'] as const;
const label: Record<string, string> = { pending: 'Pending', auto_approved: 'Auto approved', approved: 'Approved', rejected: 'Rejected', all: 'All' };
const docLabel: Record<string, string> = { gst_certificate: 'GST certificate', cin: 'Incorporation', trade: 'Trade licence' };

function Checks({ checks }: { checks: Record<string, unknown> | null }) {
  if (!checks) return null;
  const entries = Object.entries(checks).filter(([, v]) => typeof v === 'boolean') as [string, boolean][];
  if (!entries.length) return null;
  return (
    <ul className="flex flex-wrap gap-3">
      {entries.map(([k, v]) => (
        <li key={k} className="inline-flex items-center gap-1 text-caption text-on-surface">
          {v ? <CheckCircle2 className="size-4 text-success" /> : <XCircle className="size-4 text-danger" />}
          {k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}
        </li>
      ))}
    </ul>
  );
}

function RequestCard({ r, onApprove, onReject, busy }: { r: AdminBrandVerification; onApprove: () => void; onReject: () => void; busy: boolean }) {
  const [opening, setOpening] = useState<number | null>(null);
  const open = async (index: number) => {
    setOpening(index);
    const w = window.open('', '_blank', 'noopener');
    try {
      const { url } = await adminTrustSafetyApi.documentUrl(r.id, index);
      if (w) w.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (e) {
      w?.close();
      toast.error(errorMessage(e));
    } finally {
      setOpening(null);
    }
  };
  return (
    <GlassCard className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar src={r.brandLogoUrl} name={r.brandName} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-label font-semibold text-on-surface">{r.brandName}</p>
          <p className="truncate text-caption text-on-surface-variant">
            GSTIN {r.gstin}
            {r.cin ? ` · CIN ${r.cin}` : ''}
            {r.legalName ? ` · ${r.legalName}` : ''} · {formatRelative(r.createdAt)}
          </p>
        </div>
        <StatusChip status={r.status === 'pending' ? 'pending' : r.status === 'rejected' ? 'rejected' : 'completed'} label={label[r.status]} />
      </div>
      <Checks checks={r.checks} />
      <div className="flex flex-wrap gap-2">
        {r.documents.map((d) => (
          <PillButton key={d.index} size="sm" variant="secondary" trailingIcon={<ExternalLink />} loading={opening === d.index} onClick={() => void open(d.index)}>
            <span className="max-w-[180px] truncate">{docLabel[d.type] ?? d.type}: {d.name}</span>
          </PillButton>
        ))}
      </div>
      {r.reason ? <p className="text-caption text-on-surface-variant">Reason: {r.reason}</p> : null}
      {r.status === 'pending' ? (
        <div className="flex gap-2">
          <PillButton size="sm" trailingIcon={<Check />} loading={busy} onClick={onApprove}>
            Approve
          </PillButton>
          <PillButton size="sm" variant="secondary" trailingIcon={<X />} onClick={onReject}>
            Reject
          </PillButton>
        </div>
      ) : null}
    </GlassCard>
  );
}

export function VerificationRequests() {
  const [s, set] = useQueryStates({ status: parseAsStringLiteral(statuses).withDefault('pending'), page: parseAsInteger.withDefault(1) }, { history: 'replace' });
  const q = useAdminVerifications(s.status === 'all' ? undefined : (s.status as BrandVerificationStatus), s.page);
  const decide = useDecideVerification();
  const [rejecting, setRejecting] = useState<AdminBrandVerification | null>(null);
  const items = q.data?.data ?? [];
  const pages = Math.max(1, Math.ceil((q.data?.meta.total ?? 0) / (q.data?.meta.pageSize ?? 25)));
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Business verification" subtitle="GSTIN / CIN requests that need a human check." />
      <div className="fade-up overflow-x-auto">
        <SegmentedPills ariaLabel="Status" size="sm" value={s.status} onChange={(v) => void set({ status: v, page: 1 })} options={statuses.map((v) => ({ value: v, label: label[v] ?? v }))} />
      </div>
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={3} />
      ) : items.length ? (
        <div className="stagger-in space-y-3">
          {items.map((r) => (
            <RequestCard
              key={r.id}
              r={r}
              busy={decide.isPending && decide.variables?.requestId === r.id}
              onApprove={() => decide.mutate({ requestId: r.id, decision: 'approve' }, { onSuccess: () => toast.success(`${r.brandName} verified`), onError: (e) => toast.error(errorMessage(e)) })}
              onReject={() => setRejecting(r)}
            />
          ))}
        </div>
      ) : (
        <GlassCard>
          <EmptyState compact title="No requests" description="Nothing in this state." />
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
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={`Reject ${rejecting?.brandName ?? ''}?`}
        destructive
        confirmLabel="Reject"
        loading={decide.isPending}
        onConfirm={(reason) =>
          rejecting &&
          decide.mutate(
            { requestId: rejecting.id, decision: 'reject', reason },
            { onSuccess: () => { toast.success('Request rejected'); setRejecting(null); }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </div>
  );
}
