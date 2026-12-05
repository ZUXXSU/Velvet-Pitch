'use client';

import { brandToolsApi, isApiError, type RoiBenchmark, type RoiContent, type RoiCreator, type RoiPoint, type RoiRange, type RoiTotals } from '@velvet/api-client';
import { ActionMenu, Avatar, DataTable, EmptyState, GlassCard, StatTile, VelvetAreaChart, formatCount, formatPaise, formatPercent, toast, type DataTableColumn } from '@velvet/ui';
import { Activity, Download, Eye, FileSpreadsheet, FileText, IndianRupee, Target, TrendingUp, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

export function RoiTiles({ totals, loading }: { totals?: RoiTotals; loading: boolean }) {
  return (
    <section className="stagger-in grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <StatTile icon={<IndianRupee />} label="Spend" value={formatPaise(totals?.spendPaise, { decimals: false })} loading={loading} tone="warning" />
      <StatTile icon={<TrendingUp />} label="Reach" value={formatCount(totals?.reach)} loading={loading} tone="accent" />
      <StatTile icon={<Eye />} label="Impressions" value={formatCount(totals?.impressions)} loading={loading} tone="info" />
      <StatTile icon={<Activity />} label="Engagement" value={formatCount(totals?.engagement)} hint={totals ? `${formatPercent(totals.engagementRate, 2)} rate` : undefined} loading={loading} tone="success" />
      <StatTile icon={<Target />} label="Cost / engagement" value={totals?.cpePaise == null ? '—' : formatPaise(totals.cpePaise, { decimals: true })} loading={loading} tone="barter" />
      <StatTile icon={<Users />} label="Cost / 1k reach" value={totals?.cpmReachPaise == null ? '—' : formatPaise(totals.cpmReachPaise, { decimals: true })} loading={loading} tone="live" />
    </section>
  );
}

export function RoiTimeline({ points, loading }: { points: RoiPoint[]; loading: boolean }) {
  return (
    <GlassCard title="Timeline">
      {loading ? (
        <div className="h-64 rounded-media animate-shimmer" />
      ) : (
        <VelvetAreaChart data={points.map((p) => ({ day: p.date.slice(5), reach: p.reach, engagement: p.engagement }))} xKey="day" series={[{ key: 'reach', label: 'Reach' }, { key: 'engagement', label: 'Engagement' }]} height={260} emptyLabel="Metrics appear once creators go live." />
      )}
    </GlassCard>
  );
}

function deltaText(v: number | null, unit: 'pct' | 'paise', lowerIsBetter: boolean) {
  if (v == null) return null;
  const better = lowerIsBetter ? v < 0 : v > 0;
  const text = unit === 'pct' ? `${v > 0 ? '+' : ''}${v.toFixed(2)} pts` : `${v > 0 ? '+' : '−'}${formatPaise(Math.abs(v), { decimals: true })}`;
  return <span className={better ? 'text-success' : 'text-danger'}>{text} vs category</span>;
}

export function BenchmarkCard({ b, totals }: { b?: RoiBenchmark; totals?: RoiTotals }) {
  return (
    <GlassCard title="Category benchmark" description={b ? `Anonymized medians across ${b.available ? b.sampleBrands : 'other'} brands in ${b.categoryKey}. No brand is ever identified.` : undefined}>
      {!b ? (
        <div className="h-24 rounded-media animate-shimmer" />
      ) : !b.available ? (
        <p className="text-body-sm text-on-surface-variant">Not enough brands in this category yet for a private benchmark.</p>
      ) : (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { k: 'Engagement rate', you: formatPercent(totals?.engagementRate, 2), cat: formatPercent(b.engagementRate, 2), d: deltaText(b.delta.engagementRate, 'pct', false) },
            { k: 'Cost / engagement', you: totals?.cpePaise == null ? '—' : formatPaise(totals.cpePaise, { decimals: true }), cat: formatPaise(b.cpePaise, { decimals: true }), d: deltaText(b.delta.cpePaise, 'paise', true) },
            { k: 'Cost / 1k reach', you: totals?.cpmReachPaise == null ? '—' : formatPaise(totals.cpmReachPaise, { decimals: true }), cat: formatPaise(b.cpmReachPaise, { decimals: true }), d: deltaText(b.delta.cpmReachPaise, 'paise', true) },
          ].map((r) => (
            <div key={r.k} className="rounded-card bg-surface-container p-3">
              <dt className="text-caption text-on-surface-variant">{r.k}</dt>
              <dd className="tabular text-title text-on-surface">{r.you}</dd>
              <dd className="text-caption text-on-surface-variant">Category {r.cat}</dd>
              <dd className="text-caption">{r.d}</dd>
            </div>
          ))}
        </dl>
      )}
    </GlassCard>
  );
}

const creatorCols: DataTableColumn<RoiCreator>[] = [
  { id: 'name', header: 'Creator', cell: (r) => (<span className="flex min-w-0 items-center gap-2"><Avatar src={r.avatarUrl} name={r.name} size={28} /><span className="truncate font-medium">{r.name}</span></span>), className: 'max-w-[220px]' },
  { id: 'posts', header: 'Posts', align: 'right', hideOnMobile: true, cell: (r) => <span className="tabular">{r.posts}</span> },
  { id: 'reach', header: 'Reach', align: 'right', cell: (r) => <span className="tabular">{formatCount(r.reach)}</span> },
  { id: 'engagement', header: 'Engagement', align: 'right', cell: (r) => <span className="tabular">{formatCount(r.engagement)}</span> },
  { id: 'cpe', header: 'Cost / eng.', align: 'right', hideOnMobile: true, cell: (r) => <span className="tabular">{r.cpePaise == null ? '—' : formatPaise(r.cpePaise, { decimals: true })}</span> },
];

const contentCols: DataTableColumn<RoiContent>[] = [
  { id: 'creator', header: 'Content', cell: (r) => (<a href={r.url} target="_blank" rel="noreferrer noopener" className="truncate font-medium underline-offset-2 hover:underline">{r.creatorName} · {r.platform}</a>), className: 'max-w-[240px] truncate' },
  { id: 'reach', header: 'Reach', align: 'right', cell: (r) => <span className="tabular">{formatCount(r.reach)}</span> },
  { id: 'impressions', header: 'Impressions', align: 'right', hideOnMobile: true, cell: (r) => <span className="tabular">{formatCount(r.impressions)}</span> },
  { id: 'er', header: 'ER', align: 'right', cell: (r) => <span className="tabular">{formatPercent(r.engagementRate, 2)}</span> },
];

export function RoiLeaders({ creators, content, loading }: { creators: RoiCreator[]; content: RoiContent[]; loading: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <section>
        <h2 className="mb-3 px-1 text-title text-on-surface">Best-performing creators</h2>
        <DataTable caption="Top creators" columns={creatorCols} data={creators} getRowId={(r) => r.creatorId} loading={loading} emptyState={<EmptyState compact image="emptyCampaigns" title="No tracked posts yet" />} />
      </section>
      <section>
        <h2 className="mb-3 px-1 text-title text-on-surface">Best-performing content</h2>
        <DataTable caption="Top content" columns={contentCols} data={content} getRowId={(r) => r.trackedPostId} loading={loading} emptyState={<EmptyState compact image="emptyCampaigns" title="No tracked posts yet" />} />
      </section>
    </div>
  );
}

export function RoiExportMenu({ campaignId, range }: { campaignId?: string; range?: RoiRange }) {
  const router = useRouter();
  const run = async (format: 'csv' | 'pdf') => {
    try {
      await brandToolsApi.exportRoi({ format, campaignId, range });
    } catch (e) {
      if (isApiError(e) && e.status === 402) {
        toast.error(errorMessage(e));
        router.push(routes.plans);
        return;
      }
      toast.error(errorMessage(e));
    }
  };
  return (
    <ActionMenu
      label="Export"
      icon={<Download />}
      items={[
        { key: 'csv', label: 'Export CSV', icon: <FileSpreadsheet />, onSelect: () => void run('csv') },
        { key: 'pdf', label: 'Export PDF', icon: <FileText />, onSelect: () => void run('pdf') },
      ]}
    />
  );
}
