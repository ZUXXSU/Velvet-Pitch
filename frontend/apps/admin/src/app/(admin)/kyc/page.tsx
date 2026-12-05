'use client';

import { useKycQueue, type KycQueueItem } from '@velvet/api-client';
import { Avatar, DataTable, EmptyState, ErrorState, GlassCard, PageHeader, SegmentedPills, StatusChip, formatDateTime, formatRelative, type DataTableColumn } from '@velvet/ui';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { RequirePermission } from '@/components/guards';
import { kycStatusOptions, labelFor } from '@/lib/labels';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 25;
const statuses = ['pending', 'rejected', 'verified', 'not_started'] as const;

function KycQueueView() {
  const router = useRouter();
  const [state, setState] = useQueryStates(
    { status: parseAsStringLiteral(statuses).withDefault('pending'), page: parseAsInteger.withDefault(1) },
    { history: 'replace' },
  );
  const queue = useKycQueue({ status: state.status, page: state.page, pageSize: PAGE_SIZE, sort: 'submittedAt' });

  const columns: DataTableColumn<KycQueueItem>[] = [
    {
      id: 'creator',
      header: 'Creator',
      cell: (k) => (
        <div className="flex items-center gap-3">
          <Avatar name={k.creatorName} size={40} />
          <span className="truncate text-label text-on-surface">{k.creatorName}</span>
        </div>
      ),
    },
    { id: 'status', header: 'Status', cell: (k) => <StatusChip status={k.overallStatus} label={labelFor(kycStatusOptions, k.overallStatus)} size="sm" /> },
    {
      id: 'submitted',
      header: 'Submitted',
      cell: (k) => (k.submittedAt ? <span title={formatDateTime(k.submittedAt)}>{formatRelative(k.submittedAt)}</span> : '—'),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="KYC queue" subtitle="Verify creator identity and bank details before first payout. Oldest first." />
      <div className="scrollbar-none -my-3 overflow-x-auto px-3 py-3">
        <SegmentedPills
          value={state.status}
          onChange={(v) => void setState({ status: v, page: null })}
          options={statuses.map((s) => ({ value: s, label: labelFor(kycStatusOptions, s) }))}
        />
      </div>
      {queue.isError && !queue.data ? (
        <GlassCard>
          <ErrorState error={queue.error} onRetry={() => void queue.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={queue.data?.data ?? []}
          getRowId={(k) => k.creatorId}
          loading={queue.isPending}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={queue.data?.meta.total ?? 0}
          onPageChange={(p) => void setState({ page: p })}
          onRowClick={(k) => router.push(routes.kycView(k.creatorId))}
          emptyState={<EmptyState image="emptyApplications" title="Nothing to review" description="New KYC submissions appear here." />}
          caption="KYC queue"
        />
      )}
    </div>
  );
}

export default function KycPage() {
  return (
    <RequirePermission permission={P.kycRead}>
      <KycQueueView />
    </RequirePermission>
  );
}
