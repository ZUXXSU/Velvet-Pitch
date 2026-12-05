'use client';

import { useSponsoredInventory, useSponsoredResults, type SponsoredKind } from '@velvet/api-client';
import { DataTable, EmptyState, ErrorState, GlassCard, SectionTitle, SegmentedPills, SkeletonCard, StatTile, StatusChip, VelvetAreaChart, formatCount, formatDate, pillButtonClass } from '@velvet/ui';
import { Eye, Gem, MousePointerClick, Target } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { SponsoredLabel } from './sponsored-strip';

const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
const placementLabel: Record<string, string> = { feed: 'Creator feed', search: 'Search', suggested: 'Suggested' };

export function SponsoredResults({ boostsHref }: { boostsHref: string }) {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [kind, setKind] = useState<SponsoredKind>('campaign_boost');
  const q = useSponsoredResults(range);
  const inv = useSponsoredInventory(kind, 14);
  const d = q.data;
  return (
    <div className="space-y-6">
      <div className="fade-up flex flex-wrap items-center justify-between gap-3">
        <SegmentedPills
          ariaLabel="Range"
          value={range}
          onChange={setRange}
          options={[
            { value: '7d', label: '7 days' },
            { value: '30d', label: '30 days' },
            { value: '90d', label: '90 days' },
          ]}
        />
        <Link href={boostsHref} className={pillButtonClass({ size: 'sm' })}>
          Buy a sponsored slot
        </Link>
      </div>
      {q.isPending ? (
        <SkeletonCard />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <div className="stagger-in grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile icon={<Eye />} label="Impressions" value={formatCount(d!.totals.impressions)} />
            <StatTile icon={<MousePointerClick />} label="Clicks" value={formatCount(d!.totals.clicks)} hint={`CTR ${pct(d!.totals.ctr)}`} />
            <StatTile icon={<Target />} label="Conversions" value={formatCount(d!.totals.conversions)} hint={`CVR ${pct(d!.totals.cvr)}`} />
            <StatTile icon={<Gem />} label="Gems spent" value={formatCount(d!.totals.gemsSpent)} />
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <GlassCard radius="xl" padding="md" className="fade-up min-w-0">
              <SectionTitle className="mt-0" title="Daily performance" />
              <VelvetAreaChart
                data={d!.daily}
                xKey="date"
                series={[
                  { key: 'impressions', label: 'Impressions' },
                  { key: 'clicks', label: 'Clicks' },
                ]}
                height={240}
                emptyLabel="No sponsored activity in this range"
              />
            </GlassCard>
            <GlassCard radius="xl" padding="md" className="fade-up min-w-0">
              <SectionTitle className="mt-0" title="By placement" />
              {d!.byPlacement.length === 0 ? (
                <p className="text-caption text-on-surface-variant">No impressions yet.</p>
              ) : (
                <ul className="space-y-3">
                  {d!.byPlacement.map((p) => {
                    const max = Math.max(1, ...d!.byPlacement.map((x) => x.impressions));
                    return (
                      <li key={p.placement}>
                        <div className="flex justify-between text-label">
                          <span>{placementLabel[p.placement] ?? p.placement}</span>
                          <span className="tabular">{formatCount(p.impressions)} · {formatCount(p.clicks)} clicks</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-pill bg-surface-muted">
                          <div className="h-full rounded-pill bg-gradient-primary transition-[width] duration-700" style={{ width: `${(p.impressions / max) * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </GlassCard>
          </div>
          <div className="fade-up">
            <SectionTitle title="Sponsored boosts" />
            <DataTable
              data={d!.boosts}
              getRowId={(r) => r.id}
              emptyState={<EmptyState image="emptyCampaigns" title="No sponsored slots yet" description="Boost a campaign or page to appear in the feed and search." />}
              columns={[
                {
                  id: 'target',
                  header: 'Placement',
                  cell: (r) => (
                    <span className="flex min-w-0 items-center gap-2">
                      <SponsoredLabel />
                      <span className="truncate font-semibold">{r.targetName}</span>
                    </span>
                  ),
                },
                { id: 'status', header: 'Status', cell: (r) => <StatusChip status={r.status} /> },
                { id: 'imp', header: 'Impressions', align: 'right', cell: (r) => formatCount(r.impressions) },
                { id: 'clk', header: 'Clicks', align: 'right', cell: (r) => formatCount(r.clicks) },
                { id: 'ctr', header: 'CTR', align: 'right', hideOnMobile: true, cell: (r) => pct(r.ctr) },
                { id: 'gems', header: 'Gems', align: 'right', hideOnMobile: true, cell: (r) => formatCount(r.gemsSpent) },
                { id: 'dates', header: 'Runs', hideOnMobile: true, cell: (r) => `${formatDate(r.startsAt)} – ${formatDate(r.endsAt)}` },
              ]}
            />
          </div>
        </>
      )}
      <GlassCard radius="xl" padding="md" className="fade-up">
        <SectionTitle
          className="mt-0"
          title="Available inventory"
          action={
            <SegmentedPills
              ariaLabel="Slot type"
              size="sm"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'campaign_boost', label: 'Feed' },
                { value: 'page_boost', label: 'Search' },
              ]}
            />
          }
        />
        {inv.data ? (
          <>
            <p className="mb-3 text-caption text-on-surface-variant">
              {inv.data.slotsPerDay} slots a day · up to {formatCount(inv.data.impressionsPerSlotPerDay)} impressions per slot · each viewer sees a slot at most {inv.data.perViewerDailyCap}× a day
            </p>
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {inv.data.days.map((day) => (
                <div key={day.date} className={`rounded-card p-2 text-center ${day.remaining === 0 ? 'bg-surface-muted opacity-60' : 'glass'}`}>
                  <p className="text-caption text-on-surface-variant">{new Date(day.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>
                  <p className="text-label font-semibold tabular">{day.remaining === 0 ? 'Sold out' : `${day.remaining} left`}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <SkeletonCard />
        )}
      </GlassCard>
    </div>
  );
}
