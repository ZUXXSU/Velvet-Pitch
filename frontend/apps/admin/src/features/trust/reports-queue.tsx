'use client';

import { adminTrustApi, useAdminReports, useAdminTrustMutation, type ReportAdmin, type ReportResolution } from '@velvet/api-client';
import {
  Dialog,
  EmptyState,
  ErrorState,
  FilterChips,
  GlassCard,
  PageHeader,
  Pagination,
  PillButton,
  PillSelect,
  PillTextarea,
  SegmentedPills,
  SkeletonList,
  StatusChip,
  Switch,
  cn,
  formatRelative,
  toast,
} from '@velvet/ui';
import { Clock, Flag, UserCheck } from 'lucide-react';
import { parseAsBoolean, parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { reasonLabel, reportReasons, reportTargets, slaLabel } from './labels';

const PAGE_SIZE = 15;
const statuses = ['open', 'resolved'] as const;
const assignees = ['all', 'me', 'unassigned'] as const;
const actions: { value: ReportResolution; label: string }[] = [
  { value: 'dismiss', label: 'Dismiss' },
  { value: 'warn', label: 'Warn' },
  { value: 'suspend', label: 'Suspend' },
  { value: 'terminate', label: 'Terminate' },
];

export function ResolveDialog({ report, onOpenChange }: { report: ReportAdmin | null; onOpenChange: (o: boolean) => void }) {
  const [action, setAction] = useState<ReportResolution>('dismiss');
  const [note, setNote] = useState('');
  const resolve = useAdminTrustMutation(({ id, action, note }: { id: string; action: ReportResolution; note: string }) => adminTrustApi.resolveReport(id, { action, note }));
  const valid = note.trim().length >= 5;
  return (
    <Dialog
      open={!!report}
      onOpenChange={onOpenChange}
      title="Resolve report"
      description={report ? `${report.targetName} · ${reasonLabel(report.reason)}${report.sameTargetOpen > 1 ? ` · resolves ${report.sameTargetOpen} open reports on this target` : ''}` : undefined}
      footer={
        <PillButton
          fullWidth
          variant={action === 'suspend' || action === 'terminate' ? 'danger' : 'ink'}
          disabled={!valid}
          loading={resolve.isPending}
          onClick={() =>
            report &&
            resolve.mutate(
              { id: report.id, action, note: note.trim() },
              {
                onSuccess: () => {
                  toast.success(action === 'dismiss' ? 'Report dismissed' : `Resolved with ${action}`, {
                    description: action === 'suspend' || action === 'terminate' ? 'An enforcement action was created.' : undefined,
                  });
                  setNote('');
                  onOpenChange(false);
                },
                onError: (e) => toast.error(errorMessage(e)),
              },
            )
          }
        >
          Resolve
        </PillButton>
      }
    >
      <div className="space-y-4">
        <SegmentedPills ariaLabel="Resolution" value={action} onChange={setAction} options={actions} />
        <PillTextarea label="Note" required rows={4} value={note} onChange={(e) => setNote(e.target.value)} hint="At least 5 characters. Reporters are told the outcome." />
      </div>
    </Dialog>
  );
}

export function ReportCard({ r, onResolve, onAssign, busy }: { r: ReportAdmin; onResolve: () => void; onAssign: () => void; busy?: boolean }) {
  return (
    <GlassCard className={cn('space-y-3', r.priority === 'high' && 'ring-2 ring-danger/40')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-10 items-center justify-center rounded-full bg-danger-soft text-danger">
          <Flag className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-label font-semibold text-on-surface">{r.targetName}</p>
          <p className="text-caption capitalize text-on-surface-variant">
            {r.targetType} · {reasonLabel(r.reason)} · {formatRelative(r.createdAt)}
          </p>
        </div>
        {r.priority === 'high' ? <StatusChip status="failed" label="High priority" /> : null}
        {r.status === 'open' ? (
          <span
            data-testid="sla"
            className={cn('inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-caption font-semibold', r.overdue ? 'animate-pulse bg-danger-soft text-danger' : 'bg-warning-soft text-warning')}
          >
            <Clock className="size-3" /> {slaLabel(r.dueAt, r.overdue)}
          </span>
        ) : (
          <StatusChip status="completed" label={r.outcome ?? 'Resolved'} />
        )}
      </div>
      {r.details ? <p className="whitespace-pre-wrap rounded-[20px] bg-surface-solid p-3 text-body text-on-surface ring-1 ring-outline">{r.details}</p> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-on-surface-variant">
        <span>
          Reporter {r.reporter.name} · credibility {Math.round(r.reporter.credibility * 100)}%{r.credible ? '' : ' (low)'}
        </span>
        {r.sameTargetOpen > 1 ? <span>{r.sameTargetOpen} open on this target</span> : null}
        {r.assignee ? <span>Assigned to {r.assignee.name}</span> : null}
        {r.evidenceUrls.map((u, i) => (
          <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent-text hover:underline">
            Evidence {i + 1}
          </a>
        ))}
      </div>
      {r.status === 'open' ? (
        <div className="flex flex-wrap gap-2">
          {!r.assignee ? (
            <PillButton size="sm" variant="secondary" trailingIcon={<UserCheck />} loading={busy} onClick={onAssign}>
              Assign to me
            </PillButton>
          ) : null}
          <PillButton size="sm" onClick={onResolve}>
            Resolve
          </PillButton>
        </div>
      ) : null}
    </GlassCard>
  );
}

export function ReportsQueue() {
  const [s, set] = useQueryStates(
    {
      status: parseAsStringLiteral(statuses).withDefault('open'),
      target: parseAsString.withDefault(''),
      reason: parseAsString.withDefault(''),
      assignee: parseAsStringLiteral(assignees).withDefault('all'),
      overdue: parseAsBoolean.withDefault(false),
      page: parseAsInteger.withDefault(1),
    },
    { history: 'replace' },
  );
  const q = useAdminReports({
    status: s.status,
    targetType: (s.target || undefined) as never,
    reason: s.reason || undefined,
    assignee: s.assignee === 'all' ? undefined : s.assignee,
    overdue: s.overdue || undefined,
    page: s.page,
    pageSize: PAGE_SIZE,
  });
  const assign = useAdminTrustMutation((id: string) => adminTrustApi.assignReport(id));
  const [resolving, setResolving] = useState<ReportAdmin | null>(null);
  const items = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="User reports" subtitle="Reports from creators and brands, sorted by priority and SLA." />
      <div className="fade-up flex flex-wrap items-end gap-3">
        <SegmentedPills ariaLabel="Report status" value={s.status} onChange={(v) => void set({ status: v, page: null })} options={statuses.map((v) => ({ value: v, label: v === 'open' ? 'Open' : 'Resolved' }))} />
        <SegmentedPills
          ariaLabel="Assignee"
          size="sm"
          value={s.assignee}
          onChange={(v) => void set({ assignee: v, page: null })}
          options={[
            { value: 'all', label: 'Everyone' },
            { value: 'me', label: 'Mine' },
            { value: 'unassigned', label: 'Unassigned' },
          ]}
        />
        <PillSelect
          aria-label="Reason"
          containerClassName="w-48"
          placeholder="Any reason"
          value={s.reason}
          onChange={(e) => void set({ reason: e.target.value || null, page: null })}
          options={[{ value: '', label: 'Any reason' }, ...reportReasons]}
        />
        <label className="glass-strong flex h-12 items-center gap-2 rounded-pill px-4 text-label text-on-surface">
          <Switch checked={s.overdue} onCheckedChange={(c) => void set({ overdue: c || null, page: null })} label="Overdue only" />
          Overdue only
        </label>
      </div>
      <FilterChips
        ariaLabel="Target type"
        size="sm"
        options={reportTargets}
        selected={s.target ? [s.target as never] : []}
        onToggle={(v) => void set({ target: v === s.target ? null : v, page: null })}
      />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={4} />
      ) : items.length ? (
        <div className="space-y-3">
          <div className="stagger-in space-y-3">
            {items.map((r) => (
              <ReportCard
                key={r.id}
                r={r}
                busy={assign.isPending && assign.variables === r.id}
                onAssign={() => assign.mutate(r.id, { onSuccess: () => toast.success('Assigned to you'), onError: (e) => toast.error(errorMessage(e)) })}
                onResolve={() => setResolving(r)}
              />
            ))}
          </div>
          <Pagination page={s.page} pageSize={PAGE_SIZE} total={total} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} onPageChange={(p) => void set({ page: p })} />
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyNotifications" title={s.status === 'open' ? 'Inbox zero ✦' : 'Nothing resolved yet'} description="New reports appear here with their SLA." />
        </GlassCard>
      )}
      <ResolveDialog report={resolving} onOpenChange={(o) => !o && setResolving(null)} />
    </div>
  );
}
