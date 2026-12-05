'use client';

import {
  useCreateIncident,
  useIncidents,
  useUpdateIncident,
  type IncidentPatchInput,
  type IncidentSeverity,
  type IncidentStatus,
  type SecurityIncident,
} from '@velvet/api-client';
import {
  ActionMenu,
  Dialog,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  Pagination,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SegmentedPills,
  SkeletonList,
  StatusChip,
  cn,
  formatDateTime,
  formatRelative,
  toast,
} from '@velvet/ui';
import { Check, Plus, Siren, Timer } from 'lucide-react';
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useEffect, useState } from 'react';
import { RequirePermission } from '@/components/guards';
import { formatDuration, useCountdown } from '@/features/shared/use-countdown';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';

const PAGE_SIZE = 10;
const tabs = ['active', 'open', 'contained', 'notified', 'closed'] as const;
const tabLabel: Record<(typeof tabs)[number], string> = { active: 'Active', open: 'Open', contained: 'Contained', notified: 'Notified', closed: 'Closed' };
const severities: { value: IncidentSeverity; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];
const sevTone: Record<IncidentSeverity, string> = { low: 'void', medium: 'pending', high: 'on_hold', critical: 'failed' };
const HOUR = 3_600_000;

function Deadline({ label, due, doneAt, onMark, markLabel, busy }: { label: string; due: number; doneAt?: string | null; onMark: () => void; markLabel: string; busy: boolean }) {
  const remaining = useCountdown(doneAt ? null : due);
  const overdue = !doneAt && Date.now() > due;
  const urgent = !doneAt && !overdue && remaining < 2 * 3600;
  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-[20px] p-3 ring-1',
        doneAt ? 'bg-success-soft ring-success/30' : overdue ? 'bg-danger-soft ring-danger/40' : urgent ? 'bg-warning-soft ring-warning/40' : 'bg-surface-solid ring-outline',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-label text-on-surface">
          <Timer className="size-4" /> {label}
        </span>
        {doneAt ? <Check className="size-4 text-success" /> : null}
      </div>
      <p className={cn('text-title tabular', overdue ? 'text-danger' : 'text-on-surface')}>
        {doneAt ? `Filed ${formatRelative(doneAt)}` : overdue ? `Overdue ${formatDuration((Date.now() - due) / 1000)}` : formatDuration(remaining)}
      </p>
      <p className="text-caption text-on-surface-variant">Due {formatDateTime(new Date(due))}</p>
      {!doneAt ? (
        <PillButton size="sm" variant={overdue || urgent ? 'danger' : 'secondary'} trailingIcon={null} loading={busy} onClick={onMark}>
          {markLabel}
        </PillButton>
      ) : null}
    </div>
  );
}

function IncidentCard({ incident }: { incident: SecurityIncident }) {
  const update = useUpdateIncident();
  const detected = Date.parse(incident.detectedAt);
  const certDue = incident.certInDueAt ? Date.parse(incident.certInDueAt) : detected + 6 * HOUR;
  const boardDue = incident.boardDueAt ? Date.parse(incident.boardDueAt) : detected + 72 * HOUR;
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const patch = (key: string, body: IncidentPatchInput, msg: string) => {
    setBusyKey(key);
    update.mutate(
      { id: incident.id, body },
      { onSuccess: () => toast.success(msg), onError: (e) => toast.error(errorMessage(e)), onSettled: () => setBusyKey(null) },
    );
  };
  const now = () => new Date().toISOString();

  const nextStatuses: IncidentStatus[] = (['open', 'contained', 'notified', 'closed'] as IncidentStatus[]).filter((s) => s !== incident.status);

  return (
    <GlassCard className="space-y-4">
      <div className="flex items-start gap-3">
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', incident.status === 'closed' ? 'bg-surface-muted text-on-surface-variant' : 'bg-danger-soft text-danger')}>
          <Siren className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-title text-on-surface">{incident.title}</h3>
            <StatusChip status={sevTone[incident.severity]} label={incident.severity} size="sm" />
            <StatusChip status={incident.status === 'closed' ? 'completed' : 'processing'} label={incident.status} size="sm" />
          </div>
          <p className="text-caption text-on-surface-variant">
            Detected {formatDateTime(incident.detectedAt)}
            {incident.principalsAffected != null ? ` · ${incident.principalsAffected} principals affected` : ''}
          </p>
        </div>
        <ActionMenu
          size="sm"
          items={nextStatuses.map((s) => ({ key: s, label: `Mark ${s}`, onSelect: () => patch(`status-${s}`, { status: s }, `Incident ${s}`) }))}
        />
      </div>
      <p className="whitespace-pre-line text-body text-on-surface">{incident.summary}</p>
      {incident.dataCategories?.length ? (
        <div className="flex flex-wrap gap-1.5">
          {incident.dataCategories.map((c) => (
            <span key={c} className="rounded-pill bg-chip px-2.5 py-0.5 text-caption text-on-surface">
              {c}
            </span>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Deadline
          label="CERT-In (6h)"
          due={certDue}
          doneAt={incident.certInReportedAt}
          markLabel="Mark reported to CERT-In"
          busy={busyKey === 'cert'}
          onMark={() => patch('cert', { certInReportedAt: now() }, 'CERT-In report recorded')}
        />
        <Deadline
          label="Board intimation (without delay)"
          due={certDue}
          doneAt={incident.boardInitialAt}
          markLabel="Mark Board intimated"
          busy={busyKey === 'boardInitial'}
          onMark={() => patch('boardInitial', { boardInitialAt: now() }, 'Board intimation recorded')}
        />
        <Deadline
          label="Board report (72h)"
          due={boardDue}
          doneAt={incident.boardReportedAt}
          markLabel="Mark Board report filed"
          busy={busyKey === 'board'}
          onMark={() => patch('board', { boardReportedAt: now() }, 'Board report recorded')}
        />
      </div>
      {incident.mitigation ? (
        <div>
          <p className="text-caption font-semibold text-on-surface-variant">Mitigation</p>
          <p className="whitespace-pre-line text-body text-on-surface">{incident.mitigation}</p>
        </div>
      ) : null}
    </GlassCard>
  );
}

function CreateIncident({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateIncident();
  const [form, setForm] = useState({ title: '', summary: '', severity: 'high' as IncidentSeverity, detectedAt: '', categories: '', principals: '', mitigation: '' });
  useEffect(() => {
    if (open) {
      const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
      setForm({ title: '', summary: '', severity: 'high', detectedAt: d, categories: '', principals: '', mitigation: '' });
    }
  }, [open]);
  const valid = form.title.trim().length >= 3 && form.summary.trim().length >= 3 && !!form.detectedAt;
  const submit = () =>
    create.mutate(
      {
        title: form.title.trim(),
        summary: form.summary.trim(),
        severity: form.severity,
        detectedAt: new Date(form.detectedAt).toISOString(),
        dataCategories: form.categories.split(',').map((c) => c.trim()).filter((c) => c.length >= 2),
        principalsAffected: form.principals.trim() ? Number(form.principals) : undefined,
        mitigation: form.mitigation.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success('Incident logged', { description: 'CERT-In and Board timers have started from detection time.' });
          onOpenChange(false);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Log a security incident"
      description="Timers run from the detection time, not the time you log it."
      size="lg"
      footer={
        <PillButton fullWidth disabled={!valid} loading={create.isPending} onClick={submit}>
          Log incident
        </PillButton>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PillInput label="Title" containerClassName="md:col-span-2" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        <PillSelect label="Severity" options={severities} value={form.severity} onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value as IncidentSeverity }))} />
        <PillInput label="Detected at (local time)" type="datetime-local" value={form.detectedAt} onChange={(e) => setForm((f) => ({ ...f, detectedAt: e.target.value }))} />
        <PillTextarea label="Summary" containerClassName="md:col-span-2" rows={4} value={form.summary} onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))} />
        <PillInput label="Data categories" placeholder="email, phone, kyc" value={form.categories} onChange={(e) => setForm((f) => ({ ...f, categories: e.target.value }))} />
        <PillInput label="Principals affected" inputMode="numeric" value={form.principals} onChange={(e) => setForm((f) => ({ ...f, principals: e.target.value.replace(/\D/g, '') }))} />
        <PillTextarea label="Mitigation" containerClassName="md:col-span-2" rows={3} value={form.mitigation} onChange={(e) => setForm((f) => ({ ...f, mitigation: e.target.value }))} />
      </div>
    </Dialog>
  );
}

function IncidentsView() {
  const [state, setState] = useQueryStates({ tab: parseAsStringLiteral(tabs).withDefault('active'), page: parseAsInteger.withDefault(1) }, { history: 'replace' });
  const q = useIncidents({ status: state.tab === 'active' ? undefined : state.tab, page: state.page, pageSize: PAGE_SIZE, sort: '-detectedAt' });
  const [createOpen, setCreateOpen] = useState(false);
  const all = q.data?.data ?? [];
  const items = state.tab === 'active' ? all.filter((i) => i.status !== 'closed') : all;
  const total = q.data?.meta.total ?? 0;
  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Security incidents"
        subtitle="CERT-In within 6 hours; Data Protection Board intimation and detailed report within 72 hours."
        actions={
          <PillButton size="md" variant="danger" trailingIcon={<Plus />} onClick={() => setCreateOpen(true)}>
            Log incident
          </PillButton>
        }
      />
      <SegmentedPills value={state.tab} onChange={(v) => void setState({ tab: v, page: null })} options={tabs.map((t) => ({ value: t, label: tabLabel[t] }))} />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={3} />
      ) : items.length ? (
        <div className="space-y-4">
          {items.map((i) => (
            <IncidentCard key={i.id} incident={i} />
          ))}
          <Pagination page={state.page} pageSize={PAGE_SIZE} total={total} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} onPageChange={(p) => void setState({ page: p })} />
        </div>
      ) : (
        <GlassCard>
          <EmptyState image="emptyNotifications" title="No incidents" description="Nothing to report. Log an incident as soon as one is detected." />
        </GlassCard>
      )}
      <CreateIncident open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

export default function IncidentsPage() {
  return (
    <RequirePermission permission={P.dsrManage}>
      <IncidentsView />
    </RequirePermission>
  );
}
