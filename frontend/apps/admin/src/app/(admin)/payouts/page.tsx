'use client';

import { useAdminPayouts, useCreatePayoutBatch, type Payout, type PayoutStatus } from '@velvet/api-client';
import {
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  SegmentedPills,
  StatTile,
  StatusChip,
  daysUntil,
  formatDate,
  formatPaise,
  pillButtonClass,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { CalendarClock, Download, Layers, Wallet } from 'lucide-react';
import Link from 'next/link';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { ExportSheet, payoutExportFields } from '@/features/shared/export-sheet';
import { errorMessage } from '@/lib/errors';
import { labelFor, payoutStatusOptions } from '@/lib/labels';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 50;
const statusTabs = ['queued', 'on_hold', 'processing', 'paid', 'failed', 'reversed'] as const;

type AdminPayout = Payout & { creatorName?: string; creatorId?: string; batchId?: string; provider?: string };

function PayoutsView() {
  const can = useCan();
  const [state, setState] = useQueryStates(
    {
      status: parseAsStringLiteral(statusTabs).withDefault('queued'),
      page: parseAsInteger.withDefault(1),
      sort: parseAsString.withDefault('expectedAt'),
    },
    { history: 'replace' },
  );
  const payouts = useAdminPayouts({ status: state.status as PayoutStatus, page: state.page, pageSize: PAGE_SIZE, sort: state.sort });
  const createBatch = useCreatePayoutBatch();
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const rows = (payouts.data?.data ?? []) as AdminPayout[];
  const selectedRows = rows.filter((p) => selected.includes(p.id));
  const selectedNet = selectedRows.reduce((s, p) => s + p.netPaise, 0);
  const pageNet = rows.reduce((s, p) => s + p.netPaise, 0);
  const overdue = rows.filter((p) => (daysUntil(p.expectedAt) ?? 1) < 0).length;
  const batchable = can(P.payoutBatch) && (state.status === 'queued' || state.status === 'on_hold');

  const columns: DataTableColumn<AdminPayout>[] = [
    {
      id: 'campaign',
      header: 'Payout',
      cell: (p) => (
        <div className="min-w-0">
          {p.creatorId ? (
            <Link href={routes.creator(p.creatorId)} onClick={(e) => e.stopPropagation()} className="truncate text-label text-on-surface hover:underline">
              {p.creatorName ?? 'Creator'}
            </Link>
          ) : (
            <p className="truncate text-label text-on-surface">{p.creatorName ?? 'Creator'}</p>
          )}
          <Link href={routes.campaign(p.campaignId)} onClick={(e) => e.stopPropagation()} className="block truncate text-caption text-on-surface-variant hover:underline">
            {p.campaignTitle}
          </Link>
        </div>
      ),
    },
    { id: 'gross', header: 'Gross', align: 'right', hideOnMobile: true, cell: (p) => <span className="tabular">{formatPaise(p.grossPaise)}</span> },
    { id: 'commission', header: 'Commission', align: 'right', hideOnMobile: true, cell: (p) => <span className="tabular text-on-surface-variant">−{formatPaise(p.commissionPaise)}</span> },
    { id: 'tds', header: 'TDS', align: 'right', hideOnMobile: true, cell: (p) => <span className="tabular text-on-surface-variant">−{formatPaise(p.tdsPaise)}</span> },
    { id: 'net', header: 'Net', align: 'right', sortable: true, sortKey: 'netPaise', cell: (p) => <span className="tabular font-semibold">{formatPaise(p.netPaise)}</span> },
    {
      id: 'expected',
      header: 'Due',
      sortable: true,
      sortKey: 'expectedAt',
      cell: (p) => {
        const d = daysUntil(p.expectedAt);
        return (
          <span className={d !== null && d < 0 && state.status !== 'paid' ? 'text-danger' : undefined}>
            {p.paidAt ? formatDate(p.paidAt) : p.expectedAt ? formatDate(p.expectedAt) : '—'}
          </span>
        );
      },
    },
    { id: 'status', header: 'Status', cell: (p) => <StatusChip status={p.status} label={labelFor(payoutStatusOptions, p.status)} size="sm" /> },
    { id: 'utr', header: 'UTR', hideOnMobile: true, cell: (p) => <span className="font-mono text-caption">{p.utr ?? '—'}</span> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Payouts"
        subtitle="Creator payouts due, in flight and settled."
        actions={
          <div className="flex gap-2">
            <PillButton size="md" variant="secondary" trailingIcon={<Download />} onClick={() => setExportOpen(true)}>
              Export
            </PillButton>
            <Link href={routes.payoutBatches} className={pillButtonClass({ size: 'md', variant: 'secondary' })}>
              <Layers className="mr-1.5 size-4" /> Batches
            </Link>
          </div>
        }
      />
      <div className="stagger-in grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatTile icon={<Wallet />} label={`${labelFor(payoutStatusOptions, state.status)} on this page`} value={formatPaise(pageNet)} loading={payouts.isPending} />
        <StatTile icon={<CalendarClock />} label="Overdue" value={String(overdue)} tone={overdue ? 'danger' : 'success'} loading={payouts.isPending} />
        <StatTile icon={<Layers />} label="Selected" value={formatPaise(selectedNet)} hint={`${selected.length} payouts`} tone="info" className="col-span-2 md:col-span-1" />
      </div>
      <div className="scrollbar-none -my-3 overflow-x-auto px-3 py-3">
        <SegmentedPills
          size="sm"
          value={state.status}
          onChange={(v) => {
            setSelected([]);
            void setState({ status: v, page: null });
          }}
          options={statusTabs.map((s) => ({ value: s, label: labelFor(payoutStatusOptions, s) }))}
        />
      </div>
      {payouts.isError && !payouts.data ? (
        <GlassCard>
          <ErrorState error={payouts.error} onRetry={() => void payouts.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          getRowId={(p) => p.id}
          loading={payouts.isPending}
          sort={state.sort}
          onSortChange={(s) => void setState({ sort: s, page: null })}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={payouts.data?.meta.total ?? 0}
          onPageChange={(p) => void setState({ page: p })}
          selectable={batchable}
          selectedIds={selected}
          onSelectedIdsChange={setSelected}
          bulkActions={(ids) => (
            <PillButton size="sm" trailingIcon={<Layers />} onClick={() => setConfirm(true)}>
              Create batch ({ids.length})
            </PillButton>
          )}
          emptyState={<EmptyState image="emptyPayouts" title="No payouts here" description="Nothing matches this status." />}
          caption="Payouts"
        />
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Create payout batch?"
        description={`${selected.length} payouts · ${formatPaise(selectedNet)} net. The batch must be released separately by someone with release permission.`}
        confirmLabel="Create batch"
        loading={createBatch.isPending}
        onConfirm={() =>
          createBatch.mutate(
            { payoutIds: selected },
            {
              onSuccess: (b) => {
                toast.success('Batch created', { description: `${b.count} payouts · ${formatPaise(b.totalPaise)}` });
                setSelected([]);
                setConfirm(false);
              },
              onError: (e) => toast.error(errorMessage(e)),
            },
          )
        }
      />
      <ExportSheet open={exportOpen} onOpenChange={setExportOpen} scope="admin_payouts" title="Export payouts" fields={payoutExportFields} filters={{ status: state.status }} selectedIds={selected} />
    </div>
  );
}

export default function PayoutsPage() {
  return (
    <RequirePermission permission={P.payoutRead}>
      <PayoutsView />
    </RequirePermission>
  );
}
