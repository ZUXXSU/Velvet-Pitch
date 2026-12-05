'use client';

import { useCreatorApplications, useCreatorDashboard } from '@velvet/api-client';
import {
  CountUp,
  ErrorState,
  GlassCard,
  PageHeader,
  SectionTitle,
  StatTile,
  VelvetAreaChart,
  VelvetBarChart,
  formatCount,
  formatDateTime,
  formatPaise,
  formatPercent,
} from '@velvet/ui';
import { BriefcaseBusiness, Eye, Heart, IndianRupee, ShieldCheck, Sparkles, Timer, TrendingUp } from 'lucide-react';
import { useMemo } from 'react';
import { aggregateReach, monthLabel } from '@/features/creator/analytics';
import { MyAudienceQualityCard } from '@/features/trustsafety/audience-quality-card';

export default function CreatorAnalyticsPage() {
  const dash = useCreatorDashboard();
  const apps = useCreatorApplications({ pageSize: 50 });
  const reach = useMemo(() => aggregateReach(apps.data?.data ?? []), [apps.data]);
  const d = dash.data;
  const earnings = (d?.monthlyEarnings ?? []).map((m) => ({ month: monthLabel(m.month), value: m.valuePaise / 100 }));

  if (dash.isError) return <ErrorState error={dash.error} onRetry={() => void dash.refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Analytics" subtitle="Your reach, engagement and earnings in one place." />
      <div className="stagger-in grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile loading={!d} icon={<IndianRupee />} label="Lifetime earnings" value={d ? formatPaise(d.totalRevenuePaise) : '—'} tone="success" />
        <StatTile loading={!d} icon={<BriefcaseBusiness />} label="Campaigns" value={d ? <CountUp value={d.lifetimeCampaigns} /> : '—'} />
        <StatTile loading={!d} icon={<ShieldCheck />} label="Trust score" value={d ? <CountUp value={d.trustScore} /> : '—'} tone="info" />
        <StatTile loading={!d} icon={<Timer />} label="Hours saved" value={d ? <CountUp value={d.timeSavedHours} /> : '—'} tone="warning" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Monthly earnings" />
          <VelvetBarChart data={earnings} xKey="month" series={[{ key: 'value', label: 'Earnings' }]} highlightLast formatValue={(v) => `₹${formatCount(v)}`} emptyLabel="No payouts yet" />
        </GlassCard>
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Views by campaign" />
          <VelvetAreaChart data={reach.perCampaign} xKey="name" series={[{ key: 'views', label: 'Views' }]} formatValue={formatCount} emptyLabel="Your tracked posts appear here" />
        </GlassCard>
      </div>

      <MyAudienceQualityCard />

      <section aria-label="Reach and engagement" className="space-y-3">
        <SectionTitle title="Reach & engagement" />
        <div className="stagger-in grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile loading={apps.isPending} icon={<Eye />} label="Views" value={formatCount(reach.totalViews)} />
          <StatTile loading={apps.isPending} icon={<TrendingUp />} label="Reach" value={formatCount(reach.totalReach)} />
          <StatTile loading={apps.isPending} icon={<Heart />} label="Engagements" value={formatCount(reach.totalEngagements)} />
          <StatTile loading={apps.isPending} icon={<Sparkles />} label="Avg engagement" value={formatPercent(reach.avgEngagementRate)} />
        </div>
        <GlassCard radius="xl" padding="lg" className="fade-up">
          <VelvetBarChart data={reach.perCampaign} xKey="name" series={[{ key: 'engagement', label: 'Engagement %' }]} formatValue={(v) => `${v}%`} emptyLabel="No engagement data yet" />
        </GlassCard>
      </section>

      {d?.activity.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Recent activity" />
          <ul className="stagger-in space-y-2">
            {d.activity.slice(0, 8).map((a, i) => (
              <li key={`${a.at}-${i}`} className="flex justify-between gap-3 text-body">
                <span className="min-w-0 break-words text-on-surface">{a.text}</span>
                <span className="shrink-0 text-caption text-on-surface-variant">{formatDateTime(a.at)}</span>
              </li>
            ))}
          </ul>
        </GlassCard>
      ) : null}
    </div>
  );
}
