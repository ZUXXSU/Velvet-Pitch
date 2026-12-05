'use client';

import { useBrandDashboard, useCampaignReports, type CampaignReport, type ReportRange } from '@velvet/api-client';
import {
  VelvetAreaChart,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  SegmentedPills,
  StatTile,
  formatCount,
  formatPaise,
  formatPercent,
  type DataTableColumn,
} from '@velvet/ui';
import { Activity, Download, IndianRupee, Megaphone, TrendingUp, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { useState } from 'react';
import { CompetitorInsights } from '@/features/growth/competitor-insights';
import { ExportSheet, campaignExportFields } from '@/features/shared/export-sheet';
import { rangeOptions } from '@/lib/labels';
import { routes } from '@/lib/routes';

const rangeValues = ['7d', '30d', '90d', 'all'] as const satisfies readonly ReportRange[];
const PAGE_SIZE = 20;

const columns: DataTableColumn<CampaignReport>[] = [
  {
    id: 'title',
    header: 'Campaign',
    sortable: true,
    cell: (r) => <span className="font-medium text-on-surface">{r.title}</span>,
    className: 'max-w-[280px] truncate',
  },
  { id: 'reach', header: 'Reach', sortable: true, align: 'right', cell: (r) => <span className="tabular">{formatCount(r.reach)}</span> },
  {
    id: 'engagement',
    header: 'Engagement',
    sortable: true,
    align: 'right',
    cell: (r) => <span className="tabular">{formatCount(r.engagement)}</span>,
  },
  { id: 'ctr', header: 'CTR', sortable: true, align: 'right', hideOnMobile: true, cell: (r) => <span className="tabular">{formatPercent(r.ctr, 2)}</span> },
  { id: 'posts', header: 'Posts', sortable: true, align: 'right', hideOnMobile: true, cell: (r) => <span className="tabular">{r.posts}</span> },
  {
    id: 'cpePaise',
    header: 'Cost / engagement',
    sortable: true,
    align: 'right',
    cell: (r) => <span className="tabular">{formatPaise(r.cpePaise, { decimals: true })}</span>,
  },
];

export default function ReportsPage() {
  const router = useRouter();
  const [range, setRange] = useQueryState('range', parseAsStringLiteral(rangeValues).withDefault('30d'));
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [sort, setSort] = useQueryState('sort', parseAsString);
  const [exportOpen, setExportOpen] = useState(false);

  const dashboard = useBrandDashboard(range);
  const reports = useCampaignReports({ range, page, pageSize: PAGE_SIZE, sort: sort ?? undefined });
  const k = dashboard.data?.kpis;

  return (
    <div className="space-y-6">
      <PageHeader
        align="start"
        title="Reports"
        subtitle="Reach, engagement and spend across your campaigns."
        actions={
          <PillButton size="md" variant="secondary" trailingIcon={<Download />} onClick={() => setExportOpen(true)}>
            Export
          </PillButton>
        }
      />

      <SegmentedPills
        ariaLabel="Report range"
        value={range}
        onChange={(v) => {
          void setRange(v);
          void setPage(null);
        }}
        options={rangeOptions}
      />

      <section className="stagger-in grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Megaphone />} label="Live campaigns" value={formatCount(k?.liveCampaigns)} loading={dashboard.isPending} tone="live" />
        <StatTile icon={<Users />} label="Applicants" value={formatCount(k?.totalApplicants)} loading={dashboard.isPending} tone="info" />
        <StatTile icon={<Users />} label="Active creators" value={formatCount(k?.activeCreators)} loading={dashboard.isPending} tone="barter" />
        <StatTile icon={<TrendingUp />} label="Reach" value={formatCount(k?.totalReach)} loading={dashboard.isPending} tone="accent" />
        <StatTile icon={<Activity />} label="Engagement" value={formatCount(k?.totalEngagement)} loading={dashboard.isPending} tone="success" />
        <StatTile icon={<IndianRupee />} label="Spend (MTD)" value={formatPaise(k?.spendMtdPaise, { decimals: false })} loading={dashboard.isPending} tone="warning" />
      </section>

      <GlassCard title="Reach over time">
        {dashboard.isPending ? (
          <div className="h-64 rounded-media animate-shimmer" />
        ) : dashboard.isError ? (
          <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />
        ) : (
          <VelvetAreaChart
            data={(dashboard.data?.weeklyReach ?? []).map((d) => ({ day: d.day, reach: d.value }))}
            xKey="day"
            series={[{ key: 'reach', label: 'Reach' }]}
            height={260}
            emptyLabel="Reach appears once creators go live."
          />
        )}
      </GlassCard>

      <section>
        <h2 className="mb-3 px-1 text-title text-on-surface">Campaign performance</h2>
        {reports.isError ? (
          <GlassCard>
            <ErrorState error={reports.error} onRetry={() => void reports.refetch()} />
          </GlassCard>
        ) : (
          <DataTable
            caption="Per-campaign performance"
            columns={columns}
            data={reports.data?.data ?? []}
            getRowId={(r) => r.campaignId}
            loading={reports.isPending}
            sort={sort}
            onSortChange={(s) => {
              void setSort(s);
              void setPage(null);
            }}
            page={page}
            pageSize={PAGE_SIZE}
            total={reports.data?.meta.total}
            onPageChange={(p) => void setPage(p)}
            onRowClick={(r) => router.push(routes.campaign(r.campaignId))}
            emptyState={<EmptyState compact image="emptyCampaigns" title="No campaign data for this range" description="Try a longer date range." />}
          />
        )}
      </section>

      <CompetitorInsights />

      <ExportSheet
        open={exportOpen}
        onOpenChange={setExportOpen}
        scope="brand_campaign"
        title="Export campaign report"
        fields={campaignExportFields}
        defaultRange={range}
        filters={{ range }}
      />
    </div>
  );
}
