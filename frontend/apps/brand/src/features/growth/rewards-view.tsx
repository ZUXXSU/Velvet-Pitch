'use client';

import { isApiError, useAchievements, useCheckIn, useClaimAchievement, type Achievement, type StreakState } from '@velvet/api-client';
import { DrawCheck, EmptyState, GlassCard, PillButton, SectionTitle, SkeletonList, SparkleBurst, cn, toast } from '@velvet/ui';
import { Flame, Gem, Trophy } from 'lucide-react';
import { useState } from 'react';

const milestones = [3, 7, 14, 30];

export function nextMilestoneDays(s: StreakState): number | null {
  if (typeof s.nextMilestone === 'number') return s.nextMilestone;
  if (s.nextMilestone && typeof s.nextMilestone === 'object') return s.nextMilestone.days;
  return milestones.find((m) => m > s.current) ?? null;
}

function StreakCard() {
  const check = useCheckIn();
  const [burst, setBurst] = useState(0);
  const s = check.data;
  const next = s ? nextMilestoneDays(s) : null;
  return (
    <GlassCard radius="xl" padding="lg" className="glass-rose fade-up relative space-y-3 overflow-hidden" aria-label="Daily streak">
      <SparkleBurst trigger={burst} />
      <div className="flex items-center gap-3">
        <span className={cn('flex size-14 items-center justify-center rounded-full bg-white/25', s && 'pop-in')}>
          <Flame className="size-7 text-gold" />
        </span>
        <div className="flex-1">
          <p className="font-display text-h2">{s ? `${s.current}-day streak` : 'Daily check-in'}</p>
          <p className="text-caption opacity-85">{s ? `Longest ${s.longest} · +${s.todayReward} gems today${next ? ` · next milestone at ${next} days` : ''}` : 'Check in every day to earn promo gems.'}</p>
        </div>
      </div>
      <ol aria-label="Milestones" className="flex gap-2">
        {milestones.map((m) => (
          <li key={m} className={cn('flex-1 rounded-pill py-1 text-center text-caption font-semibold', s && s.current >= m ? 'bg-gold text-[#3a0f2e]' : 'bg-white/20')}>
            {m}d
          </li>
        ))}
      </ol>
      <PillButton
        variant="secondary"
        fullWidth
        disabled={!!s}
        loading={check.isPending}
        onClick={() =>
          check.mutate(undefined, {
            onSuccess: () => setBurst((n) => n + 1),
            onError: (e) => toast.error(isApiError(e) && e.status === 409 ? 'Already checked in today ✦' : e),
          })
        }
      >
        {s ? 'Checked in ✦' : 'Check in today'}
      </PillButton>
    </GlassCard>
  );
}

function AchievementRow({ a }: { a: Achievement }) {
  const claim = useClaimAchievement();
  const pct = Math.min(100, Math.round((a.progress / Math.max(1, a.target)) * 100));
  const ready = !!a.completedAt && !a.claimedAt;
  return (
    <li className="glass flex items-center gap-3 rounded-card p-4">
      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', a.claimedAt ? 'bg-success-soft text-success' : 'bg-accent-soft text-accent')}>
        {a.claimedAt ? <DrawCheck size={20} /> : <Trophy className="size-5" />}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-label font-semibold text-on-surface">{a.title}</p>
        <p className="text-caption text-on-surface-variant">{a.description}</p>
        <div className="h-1.5 overflow-hidden rounded-pill bg-surface-muted" role="progressbar" aria-label={a.title} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <span className="block h-full rounded-pill bg-gradient-primary shadow-none transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
      </div>
      {ready ? (
        <PillButton size="sm" trailingIcon={null} leadingIcon={<Gem />} loading={claim.isPending} onClick={() => claim.mutate(a.key, { onSuccess: (r) => toast.success(`+${r.rewardGems} gems`) })}>
          Claim {a.rewardGems}
        </PillButton>
      ) : (
        <span className="inline-flex items-center gap-1 text-caption tabular text-on-surface-variant">
          <Gem className="size-3.5" />
          {a.rewardGems}
        </span>
      )}
    </li>
  );
}

export function RewardsView() {
  const q = useAchievements();
  const list = q.data ?? [];
  const missions = list.filter((a) => !a.completedAt);
  const done = list.filter((a) => a.completedAt);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
      <StreakCard />
      <div className="space-y-5">
        <section aria-label="Missions" className="space-y-3">
          <SectionTitle title="Missions" />
          {q.isPending ? (
            <SkeletonList rows={3} />
          ) : missions.length === 0 ? (
            <EmptyState compact image="emptyApplications" title="All missions complete ✦" />
          ) : (
            <ul className="stagger-in space-y-2">
              {missions.map((a) => (
                <AchievementRow key={a.key} a={a} />
              ))}
            </ul>
          )}
        </section>
        {done.length ? (
          <section aria-label="Achievements" className="space-y-3">
            <SectionTitle title="Achievements" />
            <ul className="stagger-in space-y-2">
              {done.map((a) => (
                <AchievementRow key={a.key} a={a} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
