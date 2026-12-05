'use client';

import { adminTrustApi, useAdminCandidates, useAdminTrustMutation, type VerificationCandidate } from '@velvet/api-client';
import { useQuery } from '@tanstack/react-query';
import {
  Banner,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillTextarea,
  SectionTitle,
  SegmentedPills,
  SkeletonList,
  StatusChip,
  formatRelative,
  toast,
} from '@velvet/ui';
import { Check, CircleDashed, Play, X } from 'lucide-react';
import { parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useEffect, useState } from 'react';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { errorMessage } from '@/lib/errors';

const statuses = ['pending', 'approved', 'rejected'] as const;
const subjects = ['all', 'brand', 'creator'] as const;
const tierLabel: Record<string, string> = { verified: 'Verified', trusted: 'Trusted', top_brand: 'Top Brand', rising: 'Rising', pro: 'Pro' };

export function parseThresholds(text: string): { value?: Record<string, Record<string, number | boolean>>; error?: string } {
  try {
    const v = JSON.parse(text) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { error: 'Thresholds must be a JSON object' };
    return { value: v as Record<string, Record<string, number | boolean>> };
  } catch {
    return { error: 'That is not valid JSON' };
  }
}

export function CandidateCard({ c, onApprove, onReject, busy }: { c: VerificationCandidate; onApprove: () => void; onReject: () => void; busy?: boolean }) {
  return (
    <GlassCard className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-label font-semibold text-on-surface">{c.subjectName}</p>
          <p className="text-caption capitalize text-on-surface-variant">
            {c.subjectType} · {formatRelative(c.createdAt)}
          </p>
        </div>
        <span className="pearl rounded-pill bg-gradient-primary px-3 py-1 text-caption font-semibold text-on-primary">✦ {tierLabel[c.tier] ?? c.tier}</span>
        {c.status !== 'pending' ? <StatusChip status={c.status === 'approved' ? 'completed' : 'rejected'} label={c.status} /> : null}
      </div>
      <ul aria-label="Criteria" className="stagger-in grid gap-1 sm:grid-cols-2">
        {c.snapshot.criteria.map((k) => (
          <li key={k.key} className="flex items-center gap-2 text-caption text-on-surface">
            {k.met ? <Check className="size-4 text-success" /> : <CircleDashed className="size-4 text-on-surface-variant" />}
            {k.label}
            <span className="ml-auto tabular text-on-surface-variant">
              {String(k.actual ?? '—')} / {String(k.required)}
            </span>
          </li>
        ))}
      </ul>
      {c.status === 'pending' ? (
        <div className="flex gap-2">
          <PillButton size="sm" trailingIcon={<Check />} loading={busy} onClick={onApprove}>
            Confirm tier
          </PillButton>
          <PillButton size="sm" variant="secondary" trailingIcon={<X />} onClick={onReject}>
            Reject
          </PillButton>
        </div>
      ) : null}
    </GlassCard>
  );
}

function Thresholds() {
  const q = useQuery({ queryKey: ['admin', 'trust', 'thresholds'], queryFn: adminTrustApi.thresholds });
  const save = useAdminTrustMutation(adminTrustApi.updateThresholds);
  const run = useAdminTrustMutation(() => adminTrustApi.runVerification());
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (q.data) setText(JSON.stringify(q.data, null, 2));
  }, [q.data]);

  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
      <SectionTitle
        title="Thresholds"
        action={
          <PillButton size="sm" variant="secondary" trailingIcon={<Play />} loading={run.isPending} onClick={() => run.mutate(undefined, { onSuccess: () => toast.success('Evaluation queued'), onError: (e) => toast.error(errorMessage(e)) })}>
            Run now
          </PillButton>
        }
      />
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {q.isPending ? (
        <SkeletonList rows={2} />
      ) : (
        <PillTextarea aria-label="Thresholds JSON" rows={14} className="font-mono text-caption" value={text} onChange={(e) => setText(e.target.value)} />
      )}
      <div className="flex justify-end">
        <PillButton
          size="sm"
          loading={save.isPending}
          onClick={() => {
            const p = parseThresholds(text);
            setError(p.error ?? null);
            if (p.value) save.mutate(p.value, { onSuccess: () => toast.success('Thresholds saved'), onError: (e) => setError(errorMessage(e)) });
          }}
        >
          Save thresholds
        </PillButton>
      </div>
    </GlassCard>
  );
}

export function VerificationQueue() {
  const [s, set] = useQueryStates({ status: parseAsStringLiteral(statuses).withDefault('pending'), subject: parseAsStringLiteral(subjects).withDefault('all') }, { history: 'replace' });
  const q = useAdminCandidates({ status: s.status, subjectType: s.subject === 'all' ? undefined : s.subject });
  const decide = useAdminTrustMutation(({ id, d, reason }: { id: string; d: 'approve' | 'reject'; reason?: string }) => adminTrustApi.decideCandidate(id, d, reason));
  const [rejecting, setRejecting] = useState<VerificationCandidate | null>(null);
  const items = q.data?.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Verification" subtitle="Confirm badge tiers the nightly engine found eligible." />
      <div className="fade-up flex flex-wrap gap-3">
        <SegmentedPills ariaLabel="Candidate status" value={s.status} onChange={(v) => void set({ status: v })} options={statuses.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} />
        <SegmentedPills ariaLabel="Subject" size="sm" value={s.subject} onChange={(v) => void set({ subject: v })} options={subjects.map((v) => ({ value: v, label: v === 'all' ? 'All' : v[0]!.toUpperCase() + v.slice(1) }))} />
      </div>
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={3} />
      ) : items.length ? (
        <div className="stagger-in space-y-3">
          {items.map((c) => (
            <CandidateCard
              key={c.id}
              c={c}
              busy={decide.isPending && decide.variables?.id === c.id}
              onApprove={() => decide.mutate({ id: c.id, d: 'approve' }, { onSuccess: () => toast.success(`${c.subjectName} is now ${tierLabel[c.tier] ?? c.tier} ✦`), onError: (e) => toast.error(errorMessage(e)) })}
              onReject={() => setRejecting(c)}
            />
          ))}
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyNotifications" title="No candidates" description="Eligible brands and creators appear after each evaluation." />
        </GlassCard>
      )}
      <Thresholds />
      <ReasonDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title="Reject this tier?"
        required={false}
        confirmLabel="Reject"
        destructive
        loading={decide.isPending}
        onConfirm={(reason) =>
          rejecting && decide.mutate({ id: rejecting.id, d: 'reject', reason: reason || undefined }, { onSuccess: () => (toast.success('Candidate rejected'), setRejecting(null)), onError: (e) => toast.error(errorMessage(e)) })
        }
      />
    </div>
  );
}
