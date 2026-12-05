'use client';

import { adminTrustApi, useAdminBranchRequests, useAdminTrustMutation, type BranchRequest } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, PillButton, SegmentedPills, SkeletonList, StatusChip, formatRelative, PageAvatar, toast } from '@velvet/ui';
import { ArrowRight, Check, X } from 'lucide-react';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useState } from 'react';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { errorMessage } from '@/lib/errors';

const statuses = ['pending', 'approved', 'rejected'] as const;

export function BranchRequestCard({ r, onApprove, onReject, busy }: { r: BranchRequest; onApprove: () => void; onReject: () => void; busy?: boolean }) {
  return (
    <GlassCard className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <PageAvatar page={r.page} size={44} />
        <span className="text-label font-semibold text-on-surface">{r.page.name}</span>
        <ArrowRight className="size-4 text-accent" aria-label="becomes a branch of" />
        <PageAvatar page={r.master} size={44} />
        <span className="text-label font-semibold text-on-surface">{r.master.name}</span>
        <span className="ml-auto text-caption text-on-surface-variant">
          by {r.requestedByBrand.name} · {formatRelative(r.createdAt)}
        </span>
      </div>
      {r.message ? <p className="rounded-[20px] bg-surface-solid p-3 text-body text-on-surface ring-1 ring-outline">{r.message}</p> : null}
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
      ) : (
        <StatusChip status={r.status === 'approved' ? 'completed' : 'rejected'} label={r.status} />
      )}
    </GlassCard>
  );
}

export function BranchRequests() {
  const [status, setStatus] = useQueryState('status', parseAsStringLiteral(statuses).withDefault('pending'));
  const q = useAdminBranchRequests(status);
  const decide = useAdminTrustMutation(({ id, d, reason }: { id: string; d: 'approve' | 'reject'; reason?: string }) => adminTrustApi.decideBranch(id, d, reason));
  const [rejecting, setRejecting] = useState<BranchRequest | null>(null);
  const items = q.data?.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Branch requests" subtitle="Brands asking to list their page under a master page." />
      <SegmentedPills ariaLabel="Request status" value={status} onChange={(v) => void setStatus(v === 'pending' ? null : v)} options={statuses.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={3} />
      ) : items.length ? (
        <div className="stagger-in space-y-3">
          {items.map((r) => (
            <BranchRequestCard
              key={r.id}
              r={r}
              busy={decide.isPending && decide.variables?.id === r.id}
              onApprove={() => decide.mutate({ id: r.id, d: 'approve' }, { onSuccess: () => toast.success(`${r.page.name} is now a branch ✦`), onError: (e) => toast.error(errorMessage(e)) })}
              onReject={() => setRejecting(r)}
            />
          ))}
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyNotifications" title="No requests" description="New branch requests show up here." />
        </GlassCard>
      )}
      <ReasonDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title="Reject this request?"
        confirmLabel="Reject"
        destructive
        loading={decide.isPending}
        onConfirm={(reason) =>
          rejecting && decide.mutate({ id: rejecting.id, d: 'reject', reason }, { onSuccess: () => (toast.success('Request rejected'), setRejecting(null)), onError: (e) => toast.error(errorMessage(e)) })
        }
      />
    </div>
  );
}
