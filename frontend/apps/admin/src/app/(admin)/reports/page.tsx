'use client';

import { useAdminReportsOverview } from '@velvet/api-client';
import { VelvetBarChart, ErrorState, GlassCard, PageHeader, SectionTitle, StatTile, formatCount, formatPaise, formatRelative } from '@velvet/ui';
import { BadgeCheck, Building2, Eye, Heart, Megaphone, Users, Wallet } from 'lucide-react';
import { RequirePermission } from '@/components/guards';
import { P } from '@/lib/permissions';

type Reports = {
  creators?: { total?: number; kycVerified?: number; premium?: number; newLast30d?: number };
  brands?: { total?: number; verified?: number; newLast30d?: number };
  campaigns?: { live?: number; pendingReview?: number; completedLast30d?: number };
  applications?: { last30d?: number; live?: number; awaitingDecision?: number };
  socials?: { instagramConnected?: number; youtubeConnected?: number; reauthRequired?: number };
  content?: { trackedPosts?: number; totalViews?: number; totalReach?: number; totalEngagement?: number };
  money?: { collectedMtdPaise?: number; payoutsPaidMtdPaise?: number; payoutsPendingPaise?: number };
  trust?: { average?: number | null; bands?: Record<string, number> };
  generatedAt?: string;
};

function ReportsView() {
  const q = useAdminReportsOverview();
  const r = (q.data ?? {}) as unknown as Reports;
  const loading = q.isPending;

  if (q.isError && !q.data) {
    return (
      <GlassCard>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </GlassCard>
    );
  }

  const funnel = [
    { stage: 'Applied 30d', value: r.applications?.last30d ?? 0 },
    { stage: 'Awaiting', value: r.applications?.awaitingDecision ?? 0 },
    { stage: 'Live', value: r.applications?.live ?? 0 },
  ];
  const campaigns = [
    { stage: 'Pending review', value: r.campaigns?.pendingReview ?? 0 },
    { stage: 'Live', value: r.campaigns?.live ?? 0 },
    { stage: 'Completed 30d', value: r.campaigns?.completedLast30d ?? 0 },
  ];
  const bands = Object.entries(r.trust?.bands ?? {}).map(([band, value]) => ({ band: band.replace(/_/g, ' '), value }));

  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Reports" subtitle={r.generatedAt ? `Generated ${formatRelative(r.generatedAt)}` : 'Platform-wide performance'} />
      <div className="stagger-in grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile icon={<Users />} label="Creators" value={formatCount(r.creators?.total)} hint={`+${formatCount(r.creators?.newLast30d)} in 30d`} loading={loading} />
        <StatTile icon={<BadgeCheck />} label="KYC verified" value={formatCount(r.creators?.kycVerified)} hint={`${formatCount(r.creators?.premium)} premium`} tone="success" loading={loading} />
        <StatTile icon={<Building2 />} label="Brands" value={formatCount(r.brands?.total)} hint={`${formatCount(r.brands?.verified)} verified`} tone="info" loading={loading} />
        <StatTile icon={<Megaphone />} label="Live campaigns" value={formatCount(r.campaigns?.live)} tone="warning" loading={loading} />
        <StatTile icon={<Eye />} label="Tracked views" value={formatCount(r.content?.totalViews)} hint={`${formatCount(r.content?.trackedPosts)} posts`} loading={loading} />
        <StatTile icon={<Heart />} label="Engagement" value={formatCount(r.content?.totalEngagement)} hint={`Reach ${formatCount(r.content?.totalReach)}`} tone="barter" loading={loading} />
        <StatTile icon={<Wallet />} label="Collected MTD" value={formatPaise(r.money?.collectedMtdPaise)} tone="success" loading={loading} />
        <StatTile icon={<Wallet />} label="Payouts pending" value={formatPaise(r.money?.payoutsPendingPaise)} hint={`${formatPaise(r.money?.payoutsPaidMtdPaise)} paid MTD`} tone="accent" loading={loading} />
      </div>
      <SectionTitle title="Pipelines" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <GlassCard title="Applications">
          <VelvetBarChart data={funnel} xKey="stage" series={[{ key: 'value', label: 'Applications' }]} height={240} showYAxis />
        </GlassCard>
        <GlassCard title="Campaigns">
          <VelvetBarChart data={campaigns} xKey="stage" series={[{ key: 'value', label: 'Campaigns', color: 'var(--chart-2)' }]} height={240} showYAxis />
        </GlassCard>
        <GlassCard title="Trust bands" description={r.trust?.average != null ? `Average score ${r.trust.average}` : undefined}>
          <VelvetBarChart data={bands} xKey="band" series={[{ key: 'value', label: 'Creators', color: 'var(--chart-4)' }]} height={240} showYAxis />
        </GlassCard>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <RequirePermission permission={P.reportRead}>
      <ReportsView />
    </RequirePermission>
  );
}
