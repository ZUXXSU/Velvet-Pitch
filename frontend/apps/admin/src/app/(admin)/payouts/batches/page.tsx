'use client';

import { usePayoutBatches, useReleasePayoutBatch, type PayoutBatch } from '@velvet/api-client';
import {
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  StatusChip,
  formatCount,
  formatDateTime,
  formatPaise,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { Send } from 'lucide-react';
import { parseAsInteger, useQueryState } from 'nuqs';
import { useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { useStepUpGate } from '@/components/step-up';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { providerLabels } from '@/lib/labels';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 20;

function BatchesView() {
  const can = useCan();
  const { withStepUp } = useStepUpGate();
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const batches = usePayoutBatches({ page, pageSize: PAGE_SIZE, sort: '-createdAt' });
  const release = useReleasePayoutBatch();
  const [target, setTarget] = useState<PayoutBatch | null>(null);

  const doRelease = async () => {
    if (!target) return;
    try {
      const r = await withStepUp(() => release.mutateAsync(target.id), {
        title: 'Verify to release payouts',
        description: `Releasing ${formatPaise(target.totalPaise)} to ${target.count} creators. This moves real money.`,
        force: true,
      });
      if (!r) return;
      toast.success('Batch released', { description: 'Transfers are being processed. UTRs appear as banks confirm.' });
      setTarget(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: DataTableColumn<PayoutBatch>[] = [
    { id: 'id', header: 'Batch', cell: (b) => <span className="font-mono text-caption">{b.id.slice(0, 8)}</span> },
    { id: 'count', header: 'Payouts', align: 'right', cell: (b) => <span className="tabular">{formatCount(b.count)}</span> },
    { id: 'total', header: 'Total', align: 'right', cell: (b) => <span className="tabular font-semibold">{formatPaise(b.totalPaise)}</span> },
    { id: 'provider', header: 'Provider', hideOnMobile: true, cell: (b) => (b.provider ? providerLabels[b.provider] ?? b.provider : '—') },
    { id: 'created', header: 'Created', hideOnMobile: true, cell: (b) => formatDateTime(b.createdAt) },
    { id: 'released', header: 'Released', hideOnMobile: true, cell: (b) => (b.releasedAt ? formatDateTime(b.releasedAt) : '—') },
    { id: 'status', header: 'Status', cell: (b) => <StatusChip status={b.status} size="sm" /> },
    {
      id: 'actions',
      header: '',
      align: 'right',
      cell: (b) =>
        can(P.payoutRelease) && !b.releasedAt && ['draft', 'pending', 'created', 'ready', 'queued'].includes(b.status) ? (
          <PillButton size="sm" trailingIcon={<Send />} onClick={() => setTarget(b)}>
            Release
          </PillButton>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader align="start" backHref={routes.payouts} title="Payout batches" subtitle="Create batches from the payouts list. Release requires step-up verification." />
      {batches.isError && !batches.data ? (
        <GlassCard>
          <ErrorState error={batches.error} onRetry={() => void batches.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={batches.data?.data ?? []}
          getRowId={(b) => b.id}
          loading={batches.isPending}
          page={page}
          pageSize={PAGE_SIZE}
          total={batches.data?.meta.total ?? 0}
          onPageChange={(p) => void setPage(p)}
          emptyState={<EmptyState image="emptyPayouts" title="No batches yet" description="Select due payouts and create a batch." />}
          caption="Payout batches"
        />
      )}
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => {
          if (!o) setTarget(null);
        }}
        title="Release this batch?"
        description={target ? `${target.count} payouts totalling ${formatPaise(target.totalPaise)} will be sent via ${target.provider ? providerLabels[target.provider] : 'the primary payouts provider'}.` : undefined}
        confirmLabel="Verify & release"
        destructive
        loading={release.isPending}
        onConfirm={() => void doRelease()}
      />
    </div>
  );
}

export default function PayoutBatchesPage() {
  return (
    <RequirePermission permission={P.payoutRead}>
      <BatchesView />
    </RequirePermission>
  );
}
