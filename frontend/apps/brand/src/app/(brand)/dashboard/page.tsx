'use client';

import { useApplications, useBrandDashboard, useCampaigns } from '@velvet/api-client';
import {
  AvatarListTile,
  VelvetBarChart,
  EmptyState,
  GlassCard,
  MediaCard,
  SectionTitle,
  SegmentedPills,
  SkeletonCard,
  SkeletonList,
  StatTile,
  StatusChip,
  categoryCover,
  formatCount,
  formatDate,
  formatPaise,
  formatRelative,
  pillButtonClass,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { Activity, IndianRupee, Megaphone, Plus, Sparkles, TrendingUp, Users, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { routes } from '@/lib/routes';
import { FestiveBanner } from '@/features/growthpush/festive-banner';

const ranges = ['7d', '30d'] as const;

function greeting(): string {
  const h = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [range, setRange] = useQueryState('range', parseAsStringLiteral(ranges).withDefault('7d'));
  const dashboard = useBrandDashboard(range);
  const live = useCampaigns({ status: 'live', pageSize: 6 });
  const recent = useApplications({ pageSize: 5, sort: '-appliedAt' });

  const k = dashboard.data?.kpis;
  const firstName = user?.name?.split(' ')[0] ?? 'there';

  return (
    <div className="space-y-8">
      <FestiveBanner storeHref={routes.store} />
      <section className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-body text-on-surface-variant">
            {greeting()}, {firstName}
          </p>
          <h1 className="mt-1 text-balance break-words text-display text-on-surface">
            Your creators are <em className="font-semibold text-accent-text">buzzing</em>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedPills
            ariaLabel="Date range"
            value={range}
            onChange={(v) => void setRange(v)}
            options={[
              { value: '7d', label: '7 days' },
              { value: '30d', label: '30 days' },
            ]}
          />
          <Link href={routes.newCampaign} className={pillButtonClass({ variant: 'ink', size: 'md' })}>
            <Plus className="size-4" />
            New campaign
          </Link>
        </div>
      </section>

      <section aria-label="Key metrics" className="stagger-in grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Megaphone />} label="Live campaigns" value={formatCount(k?.liveCampaigns)} loading={dashboard.isPending} tone="live" />
        <StatTile icon={<Users />} label="Applicants" value={formatCount(k?.totalApplicants)} loading={dashboard.isPending} tone="info" />
        <StatTile icon={<UsersRound />} label="Active creators" value={formatCount(k?.activeCreators)} loading={dashboard.isPending} tone="barter" />
        <StatTile icon={<TrendingUp />} label="Total reach" value={formatCount(k?.totalReach)} loading={dashboard.isPending} tone="accent" />
        <StatTile icon={<Activity />} label="Engagement" value={formatCount(k?.totalEngagement)} loading={dashboard.isPending} tone="success" />
        <StatTile icon={<IndianRupee />} label="Spend this month" value={formatPaise(k?.spendMtdPaise, { decimals: false })} loading={dashboard.isPending} tone="warning" />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.4fr_1fr]">
        <GlassCard title="Weekly reach" description={range === '7d' ? 'Last 7 days' : 'Last 30 days'}>
          {dashboard.isPending ? (
            <div className="h-60 rounded-media animate-shimmer" />
          ) : (
            <VelvetBarChart
              data={(dashboard.data?.weeklyReach ?? []).map((d) => ({ day: d.day, value: d.value }))}
              xKey="day"
              series={[{ key: 'value', label: 'Reach' }]}
              height={240}
              emptyLabel="Reach appears once creators go live."
            />
          )}
        </GlassCard>

        <GlassCard
          title="Recent applicants"
          actions={
            <Link href={routes.applicants} className="text-label font-semibold text-accent-text hover:underline">
              View all
            </Link>
          }
        >
          {recent.isPending ? (
            <SkeletonList rows={4} />
          ) : (recent.data?.data.length ?? 0) === 0 ? (
            <EmptyState compact image="emptyApplicants" title="No applicants yet" description="Publish a campaign to start receiving applications." />
          ) : (
            <div className="-mx-3 space-y-1">
              {recent.data?.data.map((a) => (
                <AvatarListTile
                  key={a.id}
                  avatarSrc={a.creator?.avatarUrl}
                  nameForAlt={a.creator?.name}
                  title={a.creator?.name ?? 'Creator'}
                  subtitle={a.campaign.title}
                  onClick={() => router.push(routes.applicant(a.id))}
                  trailing={
                    <span className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-caption text-on-surface-variant">{formatRelative(a.appliedAt)}</span>
                      <StatusChip status={a.status} />
                    </span>
                  }
                />
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      <section>
        <SectionTitle
          title="Live campaigns"
          action={
            <Link href={routes.campaigns} className="text-label font-semibold text-accent-text hover:underline">
              View all
            </Link>
          }
        />
        {live.isPending ? (
          <div className="-my-4 flex gap-4 overflow-hidden py-4">
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} media className="w-72 shrink-0" />
            ))}
          </div>
        ) : (live.data?.data.length ?? 0) === 0 ? (
          <GlassCard>
            <EmptyState
              image="emptyCampaigns"
              title="No live campaigns"
              description="Create your first campaign — or let Velvet Pitch build it for you."
              action={
                <Link href={routes.newCampaign} className={pillButtonClass({ variant: 'ink', size: 'md' })}>
                  <Sparkles className="size-4" />
                  Create campaign
                </Link>
              }
            />
          </GlassCard>
        ) : (
          <div className="-my-5 flex snap-x scroll-px-5 gap-4 overflow-x-auto px-5 py-5 scrollbar-none lg:my-0 lg:px-0 lg:py-0 lg:grid lg:grid-cols-3 lg:overflow-visible">
            {live.data?.data.map((c) => (
              <MediaCard
                key={c.id}
                className="w-72 shrink-0 snap-start lg:w-auto"
                image={c.coverUrl}
                fallback={categoryCover(c.criteria.category ?? c.brand.category)}
                alt={c.title}
                live
                title={c.title}
                subtitle={`${c.applicantsCount} applicants · ${c.slotsFilled}/${c.slots} slots · ends ${formatDate(c.deadline, { short: true })}`}
                onClick={() => router.push(routes.campaign(c.id))}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
