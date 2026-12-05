'use client';

import { useReferralLeaderboard } from '@velvet/api-client';
import { Avatar, EmptyState, ErrorState, GlassCard, PillButton, SkeletonList, cn, formatCount, pillButtonClass } from '@velvet/ui';
import { ChevronLeft, ChevronRight, Crown, Gem, Gift } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Countdown } from '@/features/growth/countdown';

const medal = ['bg-gold text-[#3a0f2e]', 'bg-[#e6e1ea] text-[#3a0f2e]', 'bg-[#f0c9a8] text-[#3a0f2e]'];

function currentMonth(): string {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  return ist.toISOString().slice(0, 7);
}
function shift(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}
function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function ReferralLeaderboard({ referralsHref }: { referralsHref: string }) {
  const now = currentMonth();
  const [month, setMonth] = useState(now);
  const q = useReferralLeaderboard(month);
  const d = q.data;
  return (
    <div className="space-y-5">
      <GlassCard radius="xl" padding="md" className="glass-rose fade-up relative overflow-hidden">
        <div className="glitter pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="icon-3d flex size-12 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-on-primary">
            <Gift className="size-6" />
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-display text-h3">Invite friends, win gems</p>
            <p className="text-body opacity-85">Top referrers each month win gem prizes. Only rewarded referrals count.</p>
          </div>
          <Link href={referralsHref} className={pillButtonClass({ size: 'sm' })}>
            Get my invite link
          </Link>
        </div>
        {d?.prizes.length ? (
          <div className="relative mt-4 flex flex-wrap gap-2">
            {d.prizes.slice(0, 4).map((p) => (
              <span key={p.rank} className="pearl inline-flex items-center gap-1 rounded-pill bg-white/30 px-3 py-1 text-caption font-semibold">
                #{p.rank} <Gem className="size-3" /> {formatCount(p.gems)}
              </span>
            ))}
            {d.prizes.length > 4 ? <span className="pearl rounded-pill bg-white/30 px-3 py-1 text-caption font-semibold">+{d.prizes.length - 4} more prizes</span> : null}
          </div>
        ) : null}
      </GlassCard>
      <div className="fade-up flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PillButton size="sm" variant="ghost" aria-label="Previous month" trailingIcon={null} onClick={() => setMonth(shift(month, -1))}>
            <ChevronLeft className="size-4" />
          </PillButton>
          <span className="min-w-36 text-center text-title">{monthLabel(month)}</span>
          <PillButton size="sm" variant="ghost" aria-label="Next month" trailingIcon={null} disabled={month >= now} onClick={() => setMonth(shift(month, 1))}>
            <ChevronRight className="size-4" />
          </PillButton>
        </div>
        {d ? (
          d.awarded ? (
            <span className="text-caption font-semibold text-on-surface-variant">Prizes awarded</span>
          ) : month === now ? (
            <span className="text-caption font-semibold text-on-surface-variant">
              Ends in <Countdown endsAt={d.endsAt} className="tabular" />
            </span>
          ) : null
        ) : null}
      </div>
      {d?.me ? (
        <div className="glass fade-up flex items-center justify-between rounded-card p-3 text-label">
          <span>Your rank</span>
          <span className="tabular font-semibold">
            {d.me.rank ? `#${d.me.rank}` : 'Unranked'} · {d.me.referrals} referral{d.me.referrals === 1 ? '' : 's'}
          </span>
        </div>
      ) : null}
      {q.isPending ? (
        <SkeletonList rows={6} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !d || d.entries.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState image="emptySearch" title="No referrals yet this month" description="Be the first on the board." />
        </div>
      ) : (
        <ol aria-label="Referral leaderboard" className="stagger-in space-y-2">
          {d.entries.map((r) => (
            <li key={r.user.id} className={cn('glass flex items-center gap-3 rounded-card p-3', r.rank <= 3 && 'ring-1 ring-gold/60')}>
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-label font-bold tabular', medal[r.rank - 1] ?? 'bg-surface-muted text-on-surface')}>
                {r.rank === 1 ? <Crown className="size-4" /> : r.rank}
              </span>
              <Avatar src={r.user.avatarUrl} name={r.user.name} size={44} premium={r.rank <= 3} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-semibold text-on-surface">{r.user.name}</span>
                <span className="block text-caption text-on-surface-variant">
                  {r.referrals} referral{r.referrals === 1 ? '' : 's'}
                </span>
              </span>
              {r.prizeGems > 0 ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-label font-semibold tabular text-accent-text">
                  <Gem className="size-4" /> {formatCount(r.prizeGems)}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
