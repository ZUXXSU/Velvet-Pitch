'use client';

import {
  adminTrustApi,
  isApiError,
  useAdminEnforcement,
  useAdminTrustMutation,
  type EnforcementAction,
  type EnforcementActionKind,
  type EnforcementStatus,
  type EnforcementTarget,
} from '@velvet/api-client';
import {
  Banner,
  CheckboxRow,
  DrawCheck,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  Pagination,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SectionTitle,
  SegmentedPills,
  SkeletonList,
  SparkleBurst,
  StatusChip,
  formatDateTime,
  toast,
} from '@velvet/ui';
import { Ban, ShieldCheck, Undo2, Users } from 'lucide-react';
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { errorMessage } from '@/lib/errors';
import { enforcementStatusLabel, enforcementTone } from './labels';

const PAGE_SIZE = 15;
const statuses = ['pending_approval', 'applied', 'cancelled', 'overturned'] as const;
const targets: { value: EnforcementTarget; label: string }[] = [
  { value: 'page', label: 'Page' },
  { value: 'brand', label: 'Brand' },
  { value: 'creator', label: 'Creator' },
  { value: 'user', label: 'User' },
];
const kinds: { value: EnforcementActionKind; label: string }[] = [
  { value: 'suspend', label: 'Suspend' },
  { value: 'terminate', label: 'Terminate' },
  { value: 'reinstate', label: 'Reinstate' },
];

export function validateEnforcement(v: { targetId: string; reason: string }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!/^[0-9a-f-]{36}$/i.test(v.targetId.trim())) e.targetId = 'Paste the target ID (UUID)';
  const n = v.reason.trim().length;
  if (n < 10 || n > 1000) e.reason = 'Use 10 to 1000 characters';
  return e;
}

export function EnforcementForm() {
  const [v, setV] = useState({ targetType: 'page' as EnforcementTarget, targetId: '', action: 'suspend' as EnforcementActionKind, reason: '', appealable: true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<EnforcementAction | null>(null);
  const [burst, setBurst] = useState(0);
  const create = useAdminTrustMutation(adminTrustApi.enforce);

  const submit = () => {
    const e = validateEnforcement(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    create.mutate(
      { ...v, targetId: v.targetId.trim(), reason: v.reason.trim() },
      {
        onSuccess: (a) => {
          setDone(a);
          setBurst((n) => n + 1);
          setV((s) => ({ ...s, targetId: '', reason: '' }));
        },
        onError: (err) => setErrors({ form: errorMessage(err) }),
      },
    );
  };

  return (
    <GlassCard radius="xl" padding="lg" className="fade-up relative space-y-4">
      <SectionTitle title="New action" />
      {errors.form ? <Banner tone="danger">{errors.form}</Banner> : null}
      {done ? (
        <Banner tone={done.status === 'pending_approval' ? 'warning' : 'success'}>
          <span className="inline-flex items-center gap-2">
            <DrawCheck size={16} />
            {done.status === 'pending_approval' ? `${done.targetName}: waiting for a second admin to approve.` : `${done.targetName}: ${done.action} applied.`}
          </span>
        </Banner>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <PillSelect label="Target type" value={v.targetType} onChange={(e) => setV({ ...v, targetType: e.target.value as EnforcementTarget })} options={targets} />
        <PillInput label="Target ID" containerClassName="sm:col-span-2" value={v.targetId} error={errors.targetId} onChange={(e) => setV({ ...v, targetId: e.target.value })} />
      </div>
      <SegmentedPills ariaLabel="Action" value={v.action} onChange={(a) => setV({ ...v, action: a })} options={kinds} />
      <PillTextarea label="Reason" required rows={4} maxLength={1000} value={v.reason} error={errors.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} hint={`${v.reason.trim().length}/1000 · recorded in the audit log`} />
      {v.action !== 'reinstate' ? (
        <CheckboxRow title="Allow appeal" description="The affected party can appeal once." checked={v.appealable} onCheckedChange={(c) => setV({ ...v, appealable: c })} />
      ) : null}
      <div className="relative flex justify-end">
        <SparkleBurst trigger={burst} />
        <PillButton variant={v.action === 'reinstate' ? 'ink' : 'danger'} loading={create.isPending} onClick={submit} trailingIcon={v.action === 'reinstate' ? <Undo2 /> : <Ban />}>
          {kinds.find((k) => k.value === v.action)?.label}
        </PillButton>
      </div>
    </GlassCard>
  );
}

export function EnforcementCard({
  a,
  onApprove,
  onCancel,
  onAppeal,
  approving,
  approveError,
}: {
  a: EnforcementAction;
  onApprove: () => void;
  onCancel: () => void;
  onAppeal: (d: 'uphold' | 'overturn') => void;
  approving?: boolean;
  approveError?: string | null;
}) {
  return (
    <GlassCard className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-label font-semibold capitalize text-on-surface">
            {a.action} · {a.targetName}
          </p>
          <p className="text-caption capitalize text-on-surface-variant">
            {a.targetType} · by {a.createdBy.name} · {formatDateTime(a.createdAt)}
            {a.approvedBy ? ` · approved by ${a.approvedBy.name}` : ''}
          </p>
        </div>
        {a.requiresSecondApproval ? <StatusChip status="pending" label="Two-admin" /> : null}
        <StatusChip status={enforcementTone[a.status]} label={enforcementStatusLabel[a.status]} />
      </div>
      <p className="whitespace-pre-wrap text-body text-on-surface">{a.reason}</p>
      {a.cascade ? (
        <div className="stagger-in grid grid-cols-3 gap-2 text-center" aria-label="Cascade">
          {[
            ['Campaigns paused', a.cascade.campaignsPaused],
            ['Applicants notified', a.cascade.applicationsNotified],
            ['Credits refunded', a.cascade.creditsRefunded],
          ].map(([l, n]) => (
            <div key={l as string} className="rounded-[18px] bg-surface-muted/70 p-2">
              <p className="text-title tabular text-on-surface">{n}</p>
              <p className="text-caption text-on-surface-variant">{l}</p>
            </div>
          ))}
        </div>
      ) : null}
      {a.appeal ? (
        <div className="space-y-2 rounded-[20px] bg-accent-soft/50 p-3">
          <p className="text-caption font-semibold text-on-surface">Appeal · {a.appeal.status}</p>
          <p className="whitespace-pre-wrap text-body text-on-surface">{a.appeal.text}</p>
          {a.appeal.decidedReason ? <p className="text-caption text-on-surface-variant">{a.appeal.decidedReason}</p> : null}
          {a.appeal.status === 'open' ? (
            <div className="flex gap-2">
              <PillButton size="sm" variant="secondary" trailingIcon={null} onClick={() => onAppeal('uphold')}>
                Uphold
              </PillButton>
              <PillButton size="sm" trailingIcon={<Undo2 />} onClick={() => onAppeal('overturn')}>
                Overturn
              </PillButton>
            </div>
          ) : null}
        </div>
      ) : null}
      {approveError ? <Banner tone="warning">{approveError}</Banner> : null}
      {a.status === 'pending_approval' ? (
        <div className="flex flex-wrap gap-2">
          <PillButton size="sm" variant="danger" trailingIcon={<ShieldCheck />} loading={approving} onClick={onApprove}>
            Approve as second admin
          </PillButton>
          <PillButton size="sm" variant="secondary" trailingIcon={null} onClick={onCancel}>
            Cancel
          </PillButton>
        </div>
      ) : null}
    </GlassCard>
  );
}

export function EnforcementConsole() {
  const [s, set] = useQueryStates({ status: parseAsStringLiteral(statuses).withDefault('pending_approval'), page: parseAsInteger.withDefault(1) }, { history: 'replace' });
  const q = useAdminEnforcement({ status: s.status as EnforcementStatus, page: s.page, pageSize: PAGE_SIZE });
  const approve = useAdminTrustMutation((id: string) => adminTrustApi.approveEnforcement(id));
  const cancel = useAdminTrustMutation(({ id, reason }: { id: string; reason: string }) => adminTrustApi.cancelEnforcement(id, reason));
  const appeal = useAdminTrustMutation(({ id, d, reason }: { id: string; d: 'uphold' | 'overturn'; reason: string }) => adminTrustApi.decideAppeal(id, d, reason));
  const [approveErr, setApproveErr] = useState<Record<string, string>>({});
  const [cancelling, setCancelling] = useState<EnforcementAction | null>(null);
  const [appealing, setAppealing] = useState<{ a: EnforcementAction; d: 'uphold' | 'overturn' } | null>(null);
  const items = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Enforcement" subtitle="Suspend, terminate or reinstate. Verified and high-volume targets need a second admin." />
      <EnforcementForm />
      <SegmentedPills ariaLabel="Enforcement status" value={s.status} onChange={(v) => void set({ status: v, page: null })} options={statuses.map((v) => ({ value: v, label: enforcementStatusLabel[v] }))} />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={3} />
      ) : items.length ? (
        <div className="space-y-3">
          <div className="stagger-in space-y-3">
            {items.map((a) => (
              <EnforcementCard
                key={a.id}
                a={a}
                approving={approve.isPending && approve.variables === a.id}
                approveError={approveErr[a.id] ?? null}
                onApprove={() =>
                  approve.mutate(a.id, {
                    onSuccess: () => toast.success('Action approved and applied'),
                    onError: (e) =>
                      setApproveErr((m) => ({ ...m, [a.id]: isApiError(e) && e.code === 'SAME_ADMIN' ? 'You created this action. A different admin must approve it.' : errorMessage(e) })),
                  })
                }
                onCancel={() => setCancelling(a)}
                onAppeal={(d) => setAppealing({ a, d })}
              />
            ))}
          </div>
          <Pagination page={s.page} pageSize={PAGE_SIZE} total={total} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} onPageChange={(p) => void set({ page: p })} />
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyNotifications" title="Nothing here" description={<span className="inline-flex items-center gap-1"><Users className="size-4" /> Actions appear here as admins take them.</span>} />
        </GlassCard>
      )}
      <ReasonDialog
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title="Cancel this action?"
        confirmLabel="Cancel action"
        loading={cancel.isPending}
        onConfirm={(reason) =>
          cancelling &&
          cancel.mutate(
            { id: cancelling.id, reason },
            { onSuccess: () => (toast.success('Action cancelled'), setCancelling(null)), onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
      <ReasonDialog
        open={!!appealing}
        onOpenChange={(o) => !o && setAppealing(null)}
        title={appealing?.d === 'overturn' ? 'Overturn and reinstate?' : 'Uphold the action?'}
        description={appealing?.d === 'overturn' ? 'The target is reinstated automatically.' : undefined}
        confirmLabel={appealing?.d === 'overturn' ? 'Overturn' : 'Uphold'}
        loading={appeal.isPending}
        onConfirm={(reason) =>
          appealing &&
          appeal.mutate(
            { id: appealing.a.id, d: appealing.d, reason },
            { onSuccess: () => (toast.success('Appeal decided'), setAppealing(null)), onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </div>
  );
}
