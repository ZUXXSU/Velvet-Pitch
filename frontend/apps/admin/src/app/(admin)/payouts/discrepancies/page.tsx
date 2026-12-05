'use client';

import { useCreateDiscrepancy, useDiscrepancies, useResolveDiscrepancy, type Discrepancy } from '@velvet/api-client';
import {
  Banner,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillTextarea,
  StatusChip,
  formatDateTime,
  formatPaise,
  paiseToRupees,
  rupeesToPaise,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { Gavel, Plus } from 'lucide-react';
import Link from 'next/link';
import { parseAsInteger, useQueryState } from 'nuqs';
import { useEffect, useState } from 'react';
import { RequirePermission } from '@/components/guards';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 20;

type AdminDiscrepancy = Discrepancy & {
  note?: string;
  creatorName?: string;
  campaignTitle?: string;
  campaignId?: string;
  differencePaise?: number;
  penaltyPaise?: number;
  resolvedAt?: string;
};

function DiscrepanciesView() {
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const list = useDiscrepancies({ page, pageSize: PAGE_SIZE, sort: '-createdAt' });
  const [createOpen, setCreateOpen] = useState(false);
  const [resolving, setResolving] = useState<AdminDiscrepancy | null>(null);

  const columns: DataTableColumn<AdminDiscrepancy>[] = [
    {
      id: 'app',
      header: 'Application',
      cell: (d) => (
        <div className="min-w-0">
          <p className="truncate text-label text-on-surface">{d.creatorName ?? `App ${d.applicationId.slice(0, 8)}`}</p>
          {d.campaignId ? (
            <Link href={routes.campaign(d.campaignId)} className="truncate text-caption text-on-surface-variant hover:underline">
              {d.campaignTitle ?? 'Campaign'}
            </Link>
          ) : (
            <p className="truncate text-caption text-on-surface-variant">{d.note ?? '—'}</p>
          )}
        </div>
      ),
    },
    { id: 'creatorRate', header: 'Creator rate', align: 'right', cell: (d) => <span className="tabular">{d.creatorRatePaise != null ? formatPaise(d.creatorRatePaise) : '—'}</span> },
    { id: 'declaredRate', header: 'Declared', align: 'right', cell: (d) => <span className="tabular">{d.declaredRatePaise != null ? formatPaise(d.declaredRatePaise) : '—'}</span> },
    {
      id: 'penalty',
      header: 'Penalty',
      align: 'right',
      hideOnMobile: true,
      cell: (d) => <span className="tabular text-danger">{d.penaltyPaise != null ? formatPaise(d.penaltyPaise) : '—'}</span>,
    },
    { id: 'created', header: 'Opened', hideOnMobile: true, cell: (d) => formatDateTime(d.createdAt) },
    { id: 'status', header: 'Status', cell: (d) => <StatusChip status={d.status === 'open' ? 'pending' : d.status === 'resolved' ? 'completed' : d.status} label={d.status} size="sm" /> },
    {
      id: 'actions',
      header: '',
      align: 'right',
      cell: (d) =>
        d.status !== 'resolved' && d.status !== 'closed' ? (
          <PillButton size="sm" variant="secondary" trailingIcon={<Gavel />} onClick={() => setResolving(d)}>
            Resolve
          </PillButton>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        backHref={routes.payouts}
        title="Discrepancies"
        subtitle="Rate mismatches between what creators charged and what was declared to brands."
        actions={
          <PillButton size="md" trailingIcon={<Plus />} onClick={() => setCreateOpen(true)}>
            New discrepancy
          </PillButton>
        }
      />
      {list.isError && !list.data ? (
        <GlassCard>
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={(list.data?.data ?? []) as AdminDiscrepancy[]}
          getRowId={(d) => d.id}
          loading={list.isPending}
          page={page}
          pageSize={PAGE_SIZE}
          total={list.data?.meta.total ?? 0}
          onPageChange={(p) => void setPage(p)}
          emptyState={<EmptyState image="emptyInvoices" title="No discrepancies" description="Raise one when a creator’s actual rate differs from the declared rate." />}
          caption="Discrepancies"
        />
      )}
      <CreateDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ResolveDialog discrepancy={resolving} onClose={() => setResolving(null)} />
    </div>
  );
}

function CreateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateDiscrepancy();
  const [applicationId, setApplicationId] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (open) {
      setApplicationId('');
      setNote('');
    }
  }, [open]);
  const valid = /^[0-9a-f-]{36}$/i.test(applicationId.trim());
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Raise a discrepancy"
      description="Payout for this application is withheld until the discrepancy is resolved."
      footer={
        <PillButton
          fullWidth
          disabled={!valid}
          loading={create.isPending}
          onClick={() =>
            create.mutate(
              { applicationId: applicationId.trim(), note: note.trim() || undefined },
              {
                onSuccess: () => {
                  toast.success('Discrepancy raised');
                  onOpenChange(false);
                },
                onError: (e) => toast.error(errorMessage(e)),
              },
            )
          }
        >
          Raise discrepancy
        </PillButton>
      }
    >
      <div className="space-y-4">
        <PillInput label="Application ID" placeholder="uuid" value={applicationId} onChange={(e) => setApplicationId(e.target.value)} error={applicationId && !valid ? 'Enter a valid application ID' : null} />
        <PillTextarea label="Note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was reported and by whom" />
      </div>
    </Dialog>
  );
}

function ResolveDialog({ discrepancy, onClose }: { discrepancy: AdminDiscrepancy | null; onClose: () => void }) {
  const resolve = useResolveDiscrepancy();
  const [creatorRate, setCreatorRate] = useState('');
  const [declaredRate, setDeclaredRate] = useState('');

  useEffect(() => {
    if (discrepancy) {
      setCreatorRate(discrepancy.creatorRatePaise != null ? String(paiseToRupees(discrepancy.creatorRatePaise)) : '');
      setDeclaredRate(discrepancy.declaredRatePaise != null ? String(paiseToRupees(discrepancy.declaredRatePaise)) : '');
    }
  }, [discrepancy]);

  const c = rupeesToPaise(creatorRate);
  const d = rupeesToPaise(declaredRate);
  const valid = c !== null && d !== null && c > 0 && d > 0;
  const diff = valid ? Math.abs((d as number) - (c as number)) : 0;
  const penalty = diff * 2;

  return (
    <Dialog
      open={!!discrepancy}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title="Resolve discrepancy"
      description="Enter both rates per creator. The preview follows policy §8.1."
      footer={
        <PillButton
          fullWidth
          disabled={!valid}
          loading={resolve.isPending}
          onClick={() =>
            discrepancy &&
            valid &&
            resolve.mutate(
              { id: discrepancy.id, creatorRatePaise: c as number, declaredRatePaise: d as number },
              {
                onSuccess: () => {
                  toast.success('Discrepancy resolved', { description: 'Withheld amount and penalty were recorded.' });
                  onClose();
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <PillInput label="Creator rate (₹)" prefix="₹" inputMode="decimal" value={creatorRate} onChange={(e) => setCreatorRate(e.target.value)} />
          <PillInput label="Declared rate (₹)" prefix="₹" inputMode="decimal" value={declaredRate} onChange={(e) => setDeclaredRate(e.target.value)} />
        </div>
        {valid ? (
          <div className="space-y-2 rounded-[24px] bg-surface-solid p-4 ring-1 ring-outline">
            <Line label="Difference" value={formatPaise(diff)} />
            <Line label="Withheld difference paid to creator" value={formatPaise(diff)} />
            <Line label="Penalty owed to brand (2×)" value={formatPaise(penalty)} strong />
          </div>
        ) : null}
        {valid && diff === 0 ? <Banner tone="success">Rates match. Resolving closes the discrepancy with no penalty.</Banner> : null}
      </div>
    </Dialog>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-label text-on-surface-variant">{label}</span>
      <span className={strong ? 'text-title tabular text-danger' : 'text-label tabular text-on-surface'}>{value}</span>
    </div>
  );
}

export default function DiscrepanciesPage() {
  return (
    <RequirePermission permission={P.discrepancyManage}>
      <DiscrepanciesView />
    </RequirePermission>
  );
}
