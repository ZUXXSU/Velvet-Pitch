'use client';

import { isApiError, useAppeal, useMyEnforcement, type EnforcementAction } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillTextarea, SkeletonList, StatusChip, formatDate, toast } from '@velvet/ui';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';

const verbs: Record<string, string> = { suspend: 'suspended', terminate: 'terminated', reinstate: 'reinstated', warn: 'warned' };

function ActionCard({ a }: { a: EnforcementAction }) {
  const appeal = useAppeal();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const send = () =>
    appeal.mutate(
      { id: a.id, text: text.trim() },
      {
        onSuccess: () => {
          setOpen(false);
          setText('');
          toast.success('Appeal sent. A different admin will review it.');
        },
        onError: (e) => toast.error(isApiError(e) && e.code === 'APPEAL_EXISTS' ? 'You have already appealed this decision.' : 'Could not send the appeal.'),
      },
    );

  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-label font-semibold text-on-surface">
            {a.targetName || a.targetType} {verbs[a.action] ?? a.action}
          </p>
          <p className="text-caption text-on-surface-variant">{formatDate(a.appliedAt ?? a.createdAt)}</p>
        </div>
        <StatusChip status={a.status} label={a.status === 'pending_approval' ? 'Pending' : a.status.replace(/_/g, ' ')} />
      </div>
      <div>
        <p className="text-caption font-semibold text-on-surface-variant">Reason</p>
        <p className="whitespace-pre-line break-words text-body text-on-surface">{a.reason}</p>
      </div>
      {a.appeal ? (
        <div className="space-y-1 rounded-card bg-surface-muted/60 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-label font-semibold text-on-surface">Your appeal</p>
            <StatusChip status={a.appeal.status} label={a.appeal.status === 'open' ? 'Under review' : a.appeal.status} />
          </div>
          <p className="break-words text-caption text-on-surface">{a.appeal.text}</p>
          {a.appeal.decidedReason ? <p className="break-words text-caption text-on-surface-variant">{a.appeal.decidedReason}</p> : null}
        </div>
      ) : a.appealable ? (
        open ? (
          <div className="space-y-3">
            <PillTextarea label="Why should we reconsider?" hint="At least 20 characters." rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex flex-wrap justify-end gap-2">
              <PillButton size="sm" variant="ghost" trailingIcon={null} onClick={() => setOpen(false)}>
                Cancel
              </PillButton>
              <PillButton size="sm" disabled={text.trim().length < 20} loading={appeal.isPending} onClick={send}>
                Send appeal
              </PillButton>
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            <PillButton size="sm" variant="secondary" trailingIcon={null} onClick={() => setOpen(true)}>
              Appeal this decision
            </PillButton>
          </div>
        )
      ) : null}
    </GlassCard>
  );
}

export function AccountStatusView() {
  const q = useMyEnforcement();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader align="start" title="Account status" subtitle="Any actions taken on your account or pages, and your appeals." />
      {q.isPending ? (
        <SkeletonList rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data?.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up flex flex-col items-center gap-3 text-center">
          <span className="pop-in flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
            <ShieldCheck className="size-7" />
          </span>
          <EmptyState compact title="All good" description="There are no actions on your account." />
        </GlassCard>
      ) : (
        <div className="stagger-in space-y-3">
          {q.data.map((a) => (
            <ActionCard key={a.id} a={a} />
          ))}
        </div>
      )}
    </div>
  );
}
