'use client';

import { useBoostAnalytics, useBoosts, useCancelBoost, type Boost } from '@velvet/api-client';
import { EmptyState, GlassCard, PillButton, SectionTitle, SkeletonList, StatTile, StatusChip, VelvetAreaChart, cn, formatCount, formatDate, formatPercent } from '@velvet/ui';
import { Eye, Gem, MousePointerClick, Target } from 'lucide-react';
import { useState } from 'react';

function BoostAnalyticsPanel({ id }: { id: string }) {
  const q = useBoostAnalytics(id);
  if (q.isPending) return <SkeletonList rows={2} />;
  if (q.isError) return null;
  const t = q.data.totals;
  return (
    <div className="fade-up space-y-3" aria-label="Boost analytics">
      <div className="stagger-in grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={<Eye />} label="Impressions" value={formatCount(t.impressions)} />
        <StatTile icon={<MousePointerClick />} label="Clicks" value={`${formatCount(t.clicks)} · ${formatPercent(t.ctr)}`} />
        <StatTile icon={<Target />} tone="success" label="Conversions" value={`${formatCount(t.conversions)} · ${formatPercent(t.cvr)}`} />
        <StatTile icon={<Gem />} tone="warning" label="Gems spent" value={`${t.gemsSpent} · ${t.costPerClickGems}/click`} />
      </div>
      <GlassCard radius="xl" padding="lg">
        <VelvetAreaChart
          data={q.data.daily}
          xKey="date"
          series={[
            { key: 'impressions', label: 'Impressions' },
            { key: 'clicks', label: 'Clicks' },
            { key: 'conversions', label: 'Conversions' },
          ]}
          formatValue={formatCount}
          height={220}
          emptyLabel="Numbers appear once the boost is served"
        />
      </GlassCard>
    </div>
  );
}

export function BoostDashboard({ focus }: { focus?: string | null }) {
  const q = useBoosts();
  const cancel = useCancelBoost();
  const list = q.data ?? [];
  const [selected, setSelected] = useState<string | null>(focus ?? null);
  const current = selected ?? list.find((b) => b.status === 'active')?.id ?? list[0]?.id ?? null;

  if (q.isPending) return <SkeletonList rows={3} />;
  if (!list.length) {
    return (
      <div className="card-solid fade-up rounded-card-xl">
        <EmptyState compact image="emptyCampaigns" title="No boosts yet" description="Launch one above and watch it climb in real time." />
      </div>
    );
  }
  return (
    <section className="space-y-4" aria-label="Your boosts">
      <SectionTitle title="Your boosts" />
      <ul className="stagger-in grid grid-cols-1 gap-2">
        {list.map((b: Boost) => (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => setSelected(b.id)}
              aria-pressed={current === b.id}
              className={cn('glass press flex w-full flex-wrap items-center gap-3 rounded-card p-3 text-left', current === b.id && 'ring-2 ring-accent')}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-semibold text-on-surface">{b.target.name}</span>
                <span className="block text-caption text-on-surface-variant">
                  {b.kind.replace(/_/g, ' ')} · {formatDate(b.startsAt)} – {formatDate(b.endsAt)}
                </span>
              </span>
              <span className="text-caption tabular text-on-surface-variant">{formatCount(b.impressions)} views</span>
              <StatusChip status={b.status === 'active' ? 'live' : b.status} label={b.status} />
            </button>
          </li>
        ))}
      </ul>
      {current ? (
        <>
          <BoostAnalyticsPanel id={current} />
          {list.find((b) => b.id === current && (b.status === 'active' || b.status === 'queued' || b.status === 'scheduled')) ? (
            <div className="flex justify-end">
              <PillButton size="sm" variant="ghost" trailingIcon={null} loading={cancel.isPending} onClick={() => cancel.mutate(current)}>
                Stop boost and refund unused days
              </PillButton>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
