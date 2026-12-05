'use client';

import { isPaywallError, useMyPage, usePageAnalytics, type AnalyticsRange } from '@velvet/api-client';
import {
  Banner,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  SectionTitle,
  SegmentedPills,
  SkeletonCard,
  StatTile,
  StatusChip,
  VelvetAreaChart,
  formatCount,
  formatPercent,
} from '@velvet/ui';
import { Eye, Megaphone, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { routes } from '@/lib/routes';

export function PageAnalyticsView({ pageId }: { pageId: string | null }) {
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const page = useMyPage(pageId);
  const q = usePageAnalytics(pageId, range);
  const d = q.data;
  const gained = d?.followers.series.reduce((n, s) => n + s.gained, 0) ?? 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader align="start" backHref={pageId ? routes.editPage(pageId) : routes.myPages} title="Page analytics" subtitle={page.data?.name ?? 'Followers, views and campaign results.'} />
      <div className="min-w-0">
        <SegmentedPills<AnalyticsRange>
          ariaLabel="Range"
          size="sm"
          fullWidth
          className="sm:w-auto sm:inline-flex"
          value={range}
          onChange={setRange}
          options={[
            { value: '7d', label: '7 days' },
            { value: '30d', label: '30 days' },
            { value: '90d', label: '90 days' },
            { value: 'all', label: 'All time' },
          ]}
        />
      </div>
      {!pageId ? (
        <GlassCard>
          <EmptyState image="emptySearch" title="Page not found" description="This link is missing a page id." />
        </GlassCard>
      ) : q.isPending ? (
        <div aria-busy className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="shimmer h-28 rounded-card-xl bg-surface-muted" />
            ))}
          </div>
          <SkeletonCard lines={6} />
        </div>
      ) : q.isError || !d ? (
        isPaywallError(q.error) ? (
          <Banner tone="locked" title="Longer ranges need an upgrade" action={<Link href={routes.plans} className="text-label font-semibold text-accent-text">See plans</Link>}>
            Your plan includes up to 30 days of analytics.
          </Banner>
        ) : (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        )
      ) : (
        <>
          <div className="stagger-in grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile icon={<Users />} label="Followers" value={formatCount(d.followers.total)} />
            <StatTile icon={<UserPlus />} label="Gained" value={formatCount(gained)} />
            <StatTile icon={<Eye />} label="Page views" value={formatCount(d.views.total)} />
            <StatTile icon={<Megaphone />} label="Campaigns" value={formatCount(d.campaigns.length)} />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <GlassCard radius="xl" padding="lg" className="fade-up min-w-0 space-y-4">
              <SectionTitle title="Followers" />
              <VelvetAreaChart data={d.followers.series} xKey="date" series={[{ key: 'followers', label: 'Followers' }]} formatValue={formatCount} emptyLabel="No follower data yet" />
            </GlassCard>
            <GlassCard radius="xl" padding="lg" className="fade-up min-w-0 space-y-4">
              <SectionTitle title="Page views" />
              <VelvetAreaChart data={d.views.series} xKey="date" series={[{ key: 'views', label: 'Views' }]} formatValue={formatCount} emptyLabel="No views yet" />
            </GlassCard>
          </div>
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
            <SectionTitle title="Campaigns" />
            {d.campaigns.length ? (
              <ul className="stagger-in space-y-2">
                {d.campaigns.map((c) => (
                  <li key={c.id} className="min-w-0">
                    <Link href={routes.campaign(c.id)} className="press flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-card bg-surface-muted/60 p-4 transition-[transform,background-color] duration-200 hover:bg-surface-muted motion-safe:hover:-translate-y-0.5">
                      <span className="min-w-0 flex-1 basis-48">
                        <span className="block truncate text-label font-semibold text-on-surface">{c.title}</span>
                        <span className="block text-caption text-on-surface-variant">
                          {c.applicantsCount} applicants · {c.slotsFilled}/{c.slots} slots · {c.posts} posts
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-3 text-caption text-on-surface-variant">
                        <span className="tabular">{formatCount(c.views)} views</span>
                        <span className="tabular">{formatCount(c.reach)} reach</span>
                        <span className="tabular">{formatPercent(c.engagementRate)} ER</span>
                        <StatusChip status={c.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact image="emptySearch" title="No campaigns yet" description="Campaigns published from this page show up here." />
            )}
          </GlassCard>
        </>
      )}
    </div>
  );
}
