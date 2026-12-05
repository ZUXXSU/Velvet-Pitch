'use client';

import { adminStoreApi, type RevenueReport } from '@velvet/api-client';
import {
  CountUp,
  ErrorState,
  GlassCard,
  PageHeader,
  SectionTitle,
  SegmentedPills,
  StatTile,
  VelvetAreaChart,
  VelvetBarChart,
  formatCount,
  formatPaise,
} from '@velvet/ui';
import { useQuery } from '@tanstack/react-query';
import { Coins, Gem, IndianRupee, Repeat, TrendingDown, TrendingUp, UserCheck, Users } from 'lucide-react';
import { parseAsStringLiteral, useQueryState } from 'nuqs';

const ranges = ['30d', '90d', '12m'] as const;

export function RevenueKpis({ r }: { r?: RevenueReport }) {
  const tiles = [
    { label: 'MRR', icon: <IndianRupee />, v: r ? formatPaise(r.mrrPaise) : '—', tone: 'success' as const },
    { label: 'ARR', icon: <TrendingUp />, v: r ? formatPaise(r.arrPaise) : '—', tone: 'accent' as const },
    { label: 'Active subscriptions', icon: <UserCheck />, v: r ? <CountUp value={r.activeSubscriptions} /> : '—', tone: 'info' as const },
    { label: 'Trialing', icon: <Users />, v: r ? <CountUp value={r.trialing} /> : '—', tone: 'accent' as const },
    { label: 'Churn', icon: <TrendingDown />, v: r ? `${r.churnRatePct.toFixed(1)}%` : '—', tone: 'warning' as const },
    { label: 'ARPU', icon: <Coins />, v: r ? formatPaise(r.arpuPaise) : '—', tone: 'info' as const },
    { label: 'LTV', icon: <Repeat />, v: r ? formatPaise(r.ltvPaise) : '—', tone: 'success' as const },
    { label: 'Gem liability', icon: <Gem />, v: r ? formatPaise(r.gemLiability.valuePaise) : '—', tone: 'warning' as const },
  ];
  return (
    <div className="stagger-in grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Revenue KPIs">
      {tiles.map((t) => (
        <StatTile key={t.label} loading={!r} icon={t.icon} label={t.label} value={t.v} tone={t.tone} />
      ))}
    </div>
  );
}

export function RevenueDashboard() {
  const [range, setRange] = useQueryState('range', parseAsStringLiteral(ranges).withDefault('30d'));
  const q = useQuery({ queryKey: ['admin', 'store', 'revenue', range], queryFn: () => adminStoreApi.revenue(range) });
  const r = q.data;

  return (
    <div className="space-y-6">
      <PageHeader
        align="start"
        title="Revenue"
        subtitle="Subscriptions, gems and boosts at a glance."
        actions={
          <SegmentedPills
            ariaLabel="Range"
            size="sm"
            value={range}
            onChange={(v) => void setRange(v === '30d' ? null : v)}
            options={ranges.map((v) => ({ value: v, label: v }))}
          />
        }
      />
      {q.isError && !r ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : (
        <>
          <RevenueKpis r={r} />
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <GlassCard className="fade-up space-y-3">
              <SectionTitle title="Daily revenue" />
              <VelvetAreaChart
                data={(r?.daily ?? []).map((d) => ({ date: d.date.slice(5), revenue: d.revenuePaise / 100 }))}
                xKey="date"
                series={[{ key: 'revenue', label: 'Revenue ₹' }]}
                formatValue={(v) => `₹${formatCount(v)}`}
                emptyLabel="No revenue yet"
              />
            </GlassCard>
            <GlassCard className="fade-up space-y-3" aria-label="Revenue split">
              <SectionTitle title="Revenue split" />
              {r ? (
                <ul className="stagger-in space-y-2 text-body">
                  {[
                    ['Subscriptions', r.revenue.subscriptionsPaise],
                    ['Gems', r.revenue.gemsPaise],
                    ['Refunds', -r.revenue.refundsPaise],
                    ['Total', r.revenue.totalPaise],
                  ].map(([k, v]) => (
                    <li key={k as string} className="flex justify-between gap-3">
                      <span className="text-on-surface-variant">{k}</span>
                      <span className="tabular font-semibold text-on-surface">{formatPaise(v as number)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between gap-3 border-t border-outline pt-2 text-caption">
                    <span className="text-on-surface-variant">Outstanding gems (paid / promo)</span>
                    <span className="tabular">
                      {formatCount(r.gemLiability.paidOutstanding)} / {formatCount(r.gemLiability.promoOutstanding)}
                    </span>
                  </li>
                </ul>
              ) : null}
            </GlassCard>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <GlassCard className="fade-up space-y-3">
              <SectionTitle title="MRR by plan" />
              <VelvetBarChart
                data={(r?.byPlan ?? []).map((p) => ({ plan: p.planKey, mrr: p.mrrPaise / 100 }))}
                xKey="plan"
                series={[{ key: 'mrr', label: 'MRR ₹' }]}
                formatValue={(v) => `₹${formatCount(v)}`}
                emptyLabel="No paying plans yet"
              />
            </GlassCard>
            <GlassCard className="fade-up space-y-3">
              <SectionTitle title="New vs churned" />
              <VelvetBarChart
                data={(r?.daily ?? []).map((d) => ({ date: d.date.slice(5), newSubs: d.newSubs, churned: d.churned }))}
                xKey="date"
                series={[
                  { key: 'newSubs', label: 'New' },
                  { key: 'churned', label: 'Churned', color: 'var(--warning)' },
                ]}
                emptyLabel="No subscription changes"
              />
            </GlassCard>
          </div>
        </>
      )}
    </div>
  );
}
