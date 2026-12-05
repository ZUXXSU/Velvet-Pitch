'use client';

import { useCompetitorInsights } from '@velvet/api-client';
import { GlassCard, SectionTitle, SkeletonList, StatTile, formatPaise } from '@velvet/ui';
import { BarChart3, Users, Wallet } from 'lucide-react';
import { paywallFromError } from './paywall-host';

const label = (v: string) => v.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function CompetitorInsights({ category, title = 'Competitor insights' }: { category?: string; title?: string }) {
  const q = useCompetitorInsights(category);
  if (q.isPending)
    return (
      <GlassCard radius="xl" padding="lg" className="space-y-3">
        <SectionTitle title={title} />
        <SkeletonList rows={3} />
      </GlassCard>
    );
  if (q.isError) {
    const locked = !!paywallFromError(q.error);
    return (
      <GlassCard radius="xl" padding="lg" className="fade-up space-y-2">
        <SectionTitle title={title} />
        <p className="text-body text-on-surface-variant">{locked ? 'Upgrade your plan to see what similar brands spend and post.' : 'Insights are unavailable right now.'}</p>
      </GlassCard>
    );
  }
  const d = q.data;
  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-4" aria-label={title}>
      <SectionTitle title={title} />
      <p className="text-caption text-on-surface-variant">
        {label(d.category)} · last {d.windowDays} days
      </p>
      <div className="stagger-in grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile icon={<BarChart3 />} label="Campaigns" value={d.campaigns} />
        <StatTile icon={<Wallet />} tone="success" label="Median budget" value={formatPaise(d.medianBudgetPaise)} />
        <StatTile icon={<Users />} tone="warning" label="Avg applicants" value={Math.round(d.avgApplicantsPerCampaign)} />
      </div>
      {d.contentMix.length ? (
        <div className="space-y-2">
          <p className="text-label text-on-surface">Content mix</p>
          <ul className="space-y-2">
            {d.contentMix.map((m) => (
              <li key={m.contentType} className="space-y-1">
                <div className="flex justify-between gap-3 text-caption text-on-surface-variant">
                  <span>{label(m.contentType)}</span>
                  <span className="tabular">{Math.round(m.sharePct)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-pill bg-surface-muted">
                  <div className="h-full rounded-pill bg-gradient-primary shadow-none" style={{ width: `${Math.min(100, Math.max(0, m.sharePct))}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {d.topBrands.length ? (
        <div className="space-y-2">
          <p className="text-label text-on-surface">Most active brands</p>
          <ul className="stagger-in space-y-2">
            {d.topBrands.map((b) => (
              <li key={b.name} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-card bg-surface-muted/60 p-3 text-body">
                <span className="min-w-0 break-words text-on-surface">{b.name}</span>
                <span className="tabular text-caption text-on-surface-variant">
                  {b.campaigns} campaigns · {formatPaise(b.avgBudgetPaise)} avg · {b.applicants} applicants
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </GlassCard>
  );
}
