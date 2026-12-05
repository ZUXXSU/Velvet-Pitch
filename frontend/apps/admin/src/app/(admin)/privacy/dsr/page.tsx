'use client';

import { useCompleteDsr, useDsr, type DsrRequest } from '@velvet/api-client';
import {
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  SegmentedPills,
  StatusChip,
  daysUntil,
  formatDate,
  formatDateTime,
  pillButtonClass,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { CircleCheck, ScrollText, Siren } from 'lucide-react';
import Link from 'next/link';
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 25;
const statuses = ['open', 'in_progress', 'completed', 'rejected'] as const;
const statusLabel: Record<(typeof statuses)[number], string> = { open: 'Open', in_progress: 'In progress', completed: 'Completed', rejected: 'Rejected' };
const typeLabel: Record<DsrRequest['type'], string> = { access: 'Access', correction: 'Correction', erasure: 'Erasure', grievance: 'Grievance' };

type Dsr = DsrRequest & { slaDueAt?: string; user?: { id: string; name?: string; kind?: string }; completedAt?: string };

function DueCell({ r }: { r: Dsr }) {
  const due = r.dueAt ?? r.slaDueAt;
  if (!due) return <span>—</span>;
  const d = daysUntil(due);
  const done = r.status === 'completed' || r.status === 'rejected';
  const tone = done ? 'text-on-surface-variant' : d !== null && d < 0 ? 'text-danger font-semibold' : d !== null && d <= 7 ? 'text-warning font-semibold' : 'text-on-surface';
  return (
    <span className={tone} title={formatDateTime(due)}>
      {formatDate(due)}
      {!done && d !== null ? ` · ${d < 0 ? `${-d}d overdue` : `${d}d left`}` : ''}
    </span>
  );
}

function DsrView() {
  const can = useCan();
  const [state, setState] = useQueryStates(
    { status: parseAsStringLiteral(statuses).withDefault('open'), page: parseAsInteger.withDefault(1) },
    { history: 'replace' },
  );
  const q = useDsr({ status: state.status, page: state.page, pageSize: PAGE_SIZE, sort: 'dueAt' });
  const complete = useCompleteDsr();
  const [target, setTarget] = useState<Dsr | null>(null);

  const columns: DataTableColumn<Dsr>[] = [
    { id: 'type', header: 'Type', cell: (r) => <StatusChip status={r.type === 'erasure' ? 'on_hold' : 'processing'} label={typeLabel[r.type] ?? r.type} size="sm" /> },
    {
      id: 'principal',
      header: 'Data principal',
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-label text-on-surface">{r.user?.name ?? (r.user?.id ?? r.userId ?? '').slice(0, 8)}</p>
          <p className="truncate text-caption text-on-surface-variant">{r.user?.kind?.replace(/_/g, ' ') ?? 'user'}</p>
        </div>
      ),
    },
    { id: 'details', header: 'Details', hideOnMobile: true, cell: (r) => <span className="line-clamp-2 text-caption text-on-surface-variant">{r.details}</span> },
    { id: 'created', header: 'Received', hideOnMobile: true, cell: (r) => formatDate(r.createdAt) },
    { id: 'due', header: 'Due', cell: (r) => <DueCell r={r} /> },
    {
      id: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          {can(P.auditRead) ? (
            <Link href={routes.auditFor('dsr_request', r.id)} aria-label="Audit trail" className="inline-flex size-9 items-center justify-center rounded-full hover:bg-surface-muted">
              <ScrollText className="size-4" />
            </Link>
          ) : null}
          {r.status === 'open' || r.status === 'in_progress' ? (
            <PillButton size="sm" variant="secondary" trailingIcon={<CircleCheck />} onClick={() => setTarget(r)}>
              Complete
            </PillButton>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Data subject requests"
        subtitle="DPDP rights requests. Statutory deadline 90 days; internal SLA 30 days."
        actions={
          <Link href={routes.incidents} className={pillButtonClass({ size: 'md', variant: 'secondary' })}>
            <Siren className="mr-1.5 size-4" /> Incidents
          </Link>
        }
      />
      <SegmentedPills value={state.status} onChange={(v) => void setState({ status: v, page: null })} options={statuses.map((s) => ({ value: s, label: statusLabel[s] }))} />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={(q.data?.data ?? []) as Dsr[]}
          getRowId={(r) => r.id}
          loading={q.isPending}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={q.data?.meta.total ?? 0}
          onPageChange={(p) => void setState({ page: p })}
          emptyState={<EmptyState image="emptyNotifications" title="No requests" description="Requests from creators and brands appear here." />}
          caption="Data subject requests"
        />
      )}
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => {
          if (!o) setTarget(null);
        }}
        title={`Complete ${target ? typeLabel[target.type].toLowerCase() : ''} request?`}
        description={
          target?.type === 'erasure'
            ? 'Erasure runs the deletion workflow (retaining only what law requires) and notifies the principal. This cannot be undone.'
            : 'The principal is notified that their request has been fulfilled.'
        }
        confirmLabel="Mark complete"
        destructive={target?.type === 'erasure'}
        loading={complete.isPending}
        onConfirm={() =>
          target &&
          complete.mutate(target.id, {
            onSuccess: () => {
              toast.success('Request completed');
              setTarget(null);
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
    </div>
  );
}

export default function DsrPage() {
  return (
    <RequirePermission permission={P.dsrManage}>
      <DsrView />
    </RequirePermission>
  );
}
