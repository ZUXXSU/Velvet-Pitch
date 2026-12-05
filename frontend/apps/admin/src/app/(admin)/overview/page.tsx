'use client';

import { useAdminOverview, useAdminReportsOverview } from '@velvet/api-client';
import {
  VelvetAreaChart,
  VelvetBarChart,
  ErrorState,
  GlassCard,
  PageHeader,
  SectionTitle,
  StatTile,
  formatCount,
  formatDate,
  formatPaise,
  formatRelative,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import {
  ArrowRight,
  Building2,
  CheckCheck,
  FileLock,
  Inbox,
  Megaphone,
  ShieldAlert,
  ShieldCheck,
  Siren,
  SquareKanban,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { normalizeOverview } from '@/lib/overview';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

interface QueueCard {
  key: string;
  label: string;
  href: string;
  icon: ReactNode;
  permission: string;
  count: number;
  hint?: string;
  urgent?: boolean;
}

export default function OverviewPage() {
  const { user, hasPermission } = useAuth();
  const canReports = hasPermission(P.reportRead);
  const overview = useAdminOverview();
  const reports = useAdminReportsOverview();
  const o = normalizeOverview(overview.data);
  const c = o.counts;
  const r = reports.data;
  const loading = overview.isPending;

  const queues: QueueCard[] = [
    { key: 'approvals', label: 'Approvals', href: routes.approvals, icon: <CheckCheck />, permission: P.applicationDecide, count: c.pendingApprovals ?? 0, hint: 'Delegated applications awaiting a decision' },
    { key: 'kyc', label: 'KYC reviews', href: routes.kyc, icon: <ShieldCheck />, permission: P.kycRead, count: c.pendingKyc ?? 0, hint: 'Submitted documents to verify' },
    {
      key: 'payouts',
      label: 'Payouts due',
      href: routes.payouts,
      icon: <Wallet />,
      permission: P.payoutRead,
      count: c.payoutsDue ?? 0,
      hint: `${formatPaise(o.payoutsDuePaise)} due within 7 days`,
    },
    { key: 'moderation', label: 'Moderation', href: routes.moderation, icon: <ShieldAlert />, permission: P.moderationManage, count: c.moderationQueue ?? 0, hint: 'Flagged contact leaks' },
    {
      key: 'dsr',
      label: 'Privacy requests',
      href: routes.dsr,
      icon: <FileLock />,
      permission: P.dsrManage,
      count: c.openDsr ?? 0,
      hint: c.overdueDsr ? `${c.overdueDsr} overdue` : 'All within SLA',
      urgent: (c.overdueDsr ?? 0) > 0,
    },
    {
      key: 'requests',
      label: 'Campaign requests',
      href: routes.campaignRequests,
      icon: <Inbox />,
      permission: P.campaignRequestManage,
      count: c.openCampaignRequests ?? 0,
      hint: 'Briefs from brands to build',
    },
    {
      key: 'incidents',
      label: 'Open incidents',
      href: routes.incidents,
      icon: <Siren />,
      permission: P.dsrManage,
      count: c.openIncidents ?? 0,
      hint: 'CERT-In 6h · Board 72h',
      urgent: (c.openIncidents ?? 0) > 0,
    },
  ].filter((q) => hasPermission(q.permission));

  const trustData = Object.entries(r?.trust.bands ?? {}).map(([band, value]) => ({ band: band.replace(/_/g, ' '), value }));
  const socialData = [
    { label: 'Instagram', value: r?.socials.instagramConnected ?? 0 },
    { label: 'YouTube', value: r?.socials.youtubeConnected ?? 0 },
    { label: 'Re-auth', value: r?.socials.reauthRequired ?? 0 },
  ];
  const moneyData = [
    { label: 'Collected MTD', value: (r?.money.collectedMtdPaise ?? 0) / 100 },
    { label: 'Paid out MTD', value: (r?.money.payoutsPaidMtdPaise ?? 0) / 100 },
    { label: 'Pending', value: (r?.money.payoutsPendingPaise ?? 0) / 100 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        align="start"
        title={
          <>
            Good to see you, <span className="italic text-accent-text">{user?.name?.split(' ')[0] ?? 'there'}</span>
          </>
        }
        subtitle={o.generatedAt ? `Updated ${formatRelative(o.generatedAt)}` : 'Today across Velvet Pitch'}
      />

      {overview.isError && !overview.data ? (
        hasPermission(P.reportRead) ? (
          <GlassCard>
            <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
          </GlassCard>
        ) : null
      ) : (
        <div className="stagger-in grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <StatTile icon={<Users />} label="Creators" value={formatCount(c.creators)} loading={loading} />
          <StatTile icon={<Building2 />} label="Brands" value={formatCount(c.brands)} tone="info" loading={loading} />
          <StatTile icon={<Megaphone />} label="Live campaigns" value={formatCount(c.liveCampaigns)} tone="success" loading={loading} />
          <StatTile icon={<SquareKanban />} label="In execution" value={formatCount(c.inExecution)} tone="warning" loading={loading} />
          <StatTile icon={<Inbox />} label="Pending review" value={formatCount(c.pendingCampaignReview)} tone="barter" loading={loading} />
          <StatTile icon={<Wallet />} label="Payouts due" value={formatPaise(o.payoutsDuePaise)} tone="accent" loading={loading} />
        </div>
      )}

      {queues.length ? (
        <section>
          <SectionTitle title="Work queues" />
          <div className="stagger-in mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {queues.map((q) => (
              <Link key={q.key} href={q.href} className="group">
                <GlassCard interactive className="flex h-full items-start gap-4">
                  <span
                    className={
                      q.urgent
                        ? 'flex size-12 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger [&_svg]:size-5'
                        : 'flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text [&_svg]:size-5'
                    }
                  >
                    {q.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-label text-on-surface-variant">{q.label}</p>
                    <p className="text-h1 tabular text-on-surface">{loading ? '…' : formatCount(q.count)}</p>
                    {q.hint ? <p className="mt-0.5 truncate text-caption text-on-surface-variant">{q.hint}</p> : null}
                  </div>
                  <ArrowRight className="mt-1 size-5 text-on-surface-variant transition-transform group-hover:translate-x-0.5" />
                </GlassCard>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <GlassCard title="Applications per day" description="Last 14 days">
        <VelvetAreaChart
          data={o.series.map((d) => ({ date: formatDate(d.date, { short: true }), applications: d.value }))}
          xKey="date"
          series={[{ key: 'applications', label: 'Applications' }]}
          height={220}
          emptyLabel="Applications appear once creators start applying."
        />
      </GlassCard>

      {canReports ? (
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <GlassCard title="Trust score bands" description={r?.trust.average != null ? `Average ${r.trust.average}` : 'Creators by band'}>
            <VelvetBarChart data={trustData} xKey="band" series={[{ key: 'value', label: 'Creators' }]} height={220} />
          </GlassCard>
          <GlassCard title="Connected socials" description="Accounts syncing metrics">
            <VelvetBarChart data={socialData} xKey="label" series={[{ key: 'value', label: 'Accounts', color: 'var(--chart-2)' }]} height={220} />
          </GlassCard>
          <GlassCard title="Money this month" description="Collections vs payouts">
            <VelvetBarChart
              data={moneyData}
              xKey="label"
              series={[{ key: 'value', label: 'Amount', color: 'var(--chart-3)' }]}
              height={220}
              formatValue={(v) => formatPaise(v * 100)}
            />
          </GlassCard>
        </section>
      ) : null}
    </div>
  );
}
