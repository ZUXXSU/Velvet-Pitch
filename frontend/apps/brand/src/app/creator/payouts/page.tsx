'use client';

import { useCreatorPayouts, type Payout } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, SectionTitle, SkeletonList, StatTile, StatusChip, formatDate, formatPaise } from '@velvet/ui';
import { CalendarClock, Clock, IndianRupee, Wallet } from 'lucide-react';

function PayoutRow({ p }: { p: Payout }) {
  return (
    <li className="glass flex flex-wrap items-center gap-3 rounded-card p-4">
      <div className="min-w-[12rem] flex-1">
        <p className="truncate text-label font-semibold text-on-surface">{p.campaignTitle}</p>
        <p className="text-caption text-on-surface-variant">
          Gross {formatPaise(p.grossPaise)} · fee {formatPaise(p.commissionPaise)} · TDS {formatPaise(p.tdsPaise)}
          {p.utr ? ` · UTR ${p.utr}` : ''}
        </p>
      </div>
      <div className="text-right">
        <p className="text-title tabular text-on-surface">{formatPaise(p.netPaise)}</p>
        <p className="text-caption text-on-surface-variant">{p.paidAt ? `Paid ${formatDate(p.paidAt)}` : p.expectedAt ? `Expected ${formatDate(p.expectedAt)}` : ''}</p>
      </div>
      <StatusChip status={p.status} />
    </li>
  );
}

export default function CreatorPayoutsPage() {
  const q = useCreatorPayouts();
  const s = q.data?.summary;
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Payouts" subtitle="Every rupee you've earned, and what's on the way." />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <div className="stagger-in grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile loading={!s} icon={<IndianRupee />} tone="success" label="Lifetime" value={s ? formatPaise(s.lifetimeEarningsPaise) : '—'} />
            <StatTile loading={!s} icon={<Clock />} tone="warning" label="Pending" value={s ? formatPaise(s.pendingPaise) : '—'} />
            <StatTile loading={!s} icon={<Wallet />} label="This month" value={s ? formatPaise(s.thisMonthPaise) : '—'} />
            <StatTile loading={!s} icon={<CalendarClock />} tone="info" label="Avg cycle" value={s ? `${s.avgCycleDays} days` : '—'} />
          </div>
          {q.isPending ? (
            <SkeletonList rows={4} />
          ) : q.data.upcoming.length + q.data.history.length === 0 ? (
            <div className="card-solid fade-up rounded-card-xl">
              <EmptyState image="emptyApplications" title="No payouts yet" description="Payouts appear here once your first campaign completes." />
            </div>
          ) : (
            <>
              {q.data.upcoming.length ? (
                <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
                  <SectionTitle title="Upcoming" />
                  <ul className="stagger-in space-y-2">
                    {q.data.upcoming.map((p) => (
                      <PayoutRow key={p.id} p={p} />
                    ))}
                  </ul>
                </GlassCard>
              ) : null}
              {q.data.history.length ? (
                <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
                  <SectionTitle title="History" />
                  <ul className="stagger-in space-y-2">
                    {q.data.history.map((p) => (
                      <PayoutRow key={p.id} p={p} />
                    ))}
                  </ul>
                </GlassCard>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}
