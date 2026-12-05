'use client';

import { useBrandRoi, type RoiRange } from '@velvet/api-client';
import { DataTable, ErrorState, GlassCard, PageHeader, SegmentedPills, StatusChip, formatCount, formatPaise, type DataTableColumn } from '@velvet/ui';
import { useRouter } from 'next/navigation';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { BenchmarkCard, RoiExportMenu, RoiLeaders, RoiTiles, RoiTimeline } from '@/features/brand-tools/roi-view';
import { routes } from '@/lib/routes';

const ranges = ['30d', '90d', '12m'] as const satisfies readonly RoiRange[];
type Row = { id: string; title: string; status: string; totals: { spendPaise: number; reach: number; engagement: number; cpePaise: number | null } };

const cols: DataTableColumn<Row>[] = [
  { id: 'title', header: 'Campaign', cell: (r) => <span className="font-medium">{r.title}</span>, className: 'max-w-[260px] truncate' },
  { id: 'status', header: 'Status', hideOnMobile: true, cell: (r) => <StatusChip status={r.status} /> },
  { id: 'spend', header: 'Spend', align: 'right', cell: (r) => <span className="tabular">{formatPaise(r.totals.spendPaise, { decimals: false })}</span> },
  { id: 'reach', header: 'Reach', align: 'right', cell: (r) => <span className="tabular">{formatCount(r.totals.reach)}</span> },
  { id: 'cpe', header: 'Cost / eng.', align: 'right', hideOnMobile: true, cell: (r) => <span className="tabular">{r.totals.cpePaise == null ? '—' : formatPaise(r.totals.cpePaise, { decimals: true })}</span> },
];

export default function RoiPage() {
  const router = useRouter();
  const [range, setRange] = useQueryState('range', parseAsStringLiteral(ranges).withDefault('30d'));
  const q = useBrandRoi(range);
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="ROI analytics" subtitle="What your creator spend returns, compared privately with your category." actions={<RoiExportMenu range={range} />} />
      <SegmentedPills ariaLabel="Range" value={range} onChange={(v) => void setRange(v)} options={[{ value: '30d', label: '30 days' }, { value: '90d', label: '90 days' }, { value: '12m', label: '12 months' }]} />
      {q.isError ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : (
        <>
          <RoiTiles totals={q.data?.totals} loading={q.isPending} />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <RoiTimeline points={q.data?.timeline ?? []} loading={q.isPending} />
            </div>
            <BenchmarkCard b={q.data?.benchmark} totals={q.data?.totals} />
          </div>
          <section>
            <h2 className="mb-3 px-1 text-title text-on-surface">By campaign</h2>
            <DataTable caption="ROI by campaign" columns={cols} data={q.data?.campaigns ?? []} getRowId={(r) => r.id} loading={q.isPending} onRowClick={(r) => router.push(routes.campaignRoi(r.id))} />
          </section>
          <RoiLeaders creators={q.data?.topCreators ?? []} content={q.data?.topContent ?? []} loading={q.isPending} />
        </>
      )}
    </div>
  );
}
