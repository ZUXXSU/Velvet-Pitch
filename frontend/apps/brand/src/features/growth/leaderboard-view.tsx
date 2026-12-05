'use client';

import { useLeaderboard, useLookups } from '@velvet/api-client';
import { Avatar, EmptyState, ErrorState, PillSelect, SegmentedPills, SkeletonList, cn } from '@velvet/ui';
import { Crown, Star } from 'lucide-react';
import { useState } from 'react';
import { TierBadge } from '@/features/trust/tier-badge';

const medal = ['bg-gold text-[#3a0f2e]', 'bg-[#e6e1ea] text-[#3a0f2e]', 'bg-[#f0c9a8] text-[#3a0f2e]'];

export function LeaderboardView() {
  const lookups = useLookups();
  const [period, setPeriod] = useState<'30d' | '90d' | 'all'>('30d');
  const [category, setCategory] = useState('');
  const q = useLeaderboard({ period, category: category || undefined });
  const rows = q.data ?? [];
  return (
    <div className="space-y-5">
      <div className="fade-up flex flex-wrap items-end gap-3">
        <SegmentedPills
          ariaLabel="Period"
          value={period}
          onChange={setPeriod}
          options={[
            { value: '30d', label: '30 days' },
            { value: '90d', label: '90 days' },
            { value: 'all', label: 'All time' },
          ]}
        />
        <PillSelect
          aria-label="Category"
          containerClassName="min-w-48"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          options={[{ value: '', label: 'All categories' }, ...(lookups.data?.categories ?? []).map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))]}
        />
      </div>
      {q.isPending ? (
        <SkeletonList rows={6} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState image="emptySearch" title="No rankings yet" description="Complete collabs to climb the board." />
        </div>
      ) : (
        <ol aria-label="Leaderboard" className="stagger-in space-y-2">
          {rows.map((r) => (
            <li key={r.creator.id} className={cn('glass flex items-center gap-3 rounded-card p-3', r.rank <= 3 && 'ring-1 ring-gold/60')}>
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-label font-bold tabular', medal[r.rank - 1] ?? 'bg-surface-muted text-on-surface')}>
                {r.rank === 1 ? <Crown className="size-4" /> : r.rank}
              </span>
              <Avatar src={r.creator.avatarUrl} name={r.creator.name} size={44} premium={r.rank <= 3} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 truncate text-label font-semibold text-on-surface">
                  {r.creator.name} <TierBadge tier={r.creator.badgeTier} className="shadow-none" />
                </span>
                <span className="block text-caption text-on-surface-variant">
                  {r.creator.handle} · {r.completed} completed
                  {r.avgRating != null ? (
                    <>
                      {' · '}
                      <Star className="inline size-3 fill-gold text-gold" /> {r.avgRating.toFixed(1)}
                    </>
                  ) : null}
                </span>
              </span>
              <span className="text-title tabular text-on-surface">{Math.round(r.score)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
