'use client';

import type { Flair } from '@velvet/api-client';
import { cn } from '@velvet/ui';
import { Crown, Flame, Star } from 'lucide-react';

export function FlairBadges({ flair, compact = false, className }: { flair?: Flair | null; compact?: boolean; className?: string }) {
  if (!flair) return null;
  const streak = flair.streak >= 3 ? flair.streak : 0;
  const achievements = compact ? flair.achievements.slice(0, 1) : flair.achievements;
  if (!flair.pro && !streak && !achievements.length) return null;
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
      {flair.pro ? (
        <span className="pop-in inline-flex items-center gap-1 rounded-full bg-linear-to-r from-accent to-fuchsia-400 px-2 py-0.5 text-caption font-semibold text-white shadow-sm">
          <Crown className="size-3" aria-hidden /> Creator Pro
        </span>
      ) : null}
      {streak ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-caption font-semibold text-orange-600 dark:text-orange-300" title={`${streak}-day streak`}>
          <Flame className="size-3" aria-hidden /> {streak}
        </span>
      ) : null}
      {achievements.map((a) => (
        <span key={a.key} className="glass inline-flex max-w-[12rem] items-center gap-1 truncate rounded-full px-2 py-0.5 text-caption text-on-surface-variant">
          <Star className="size-3 shrink-0 text-accent" aria-hidden /> <span className="truncate">{a.title}</span>
        </span>
      ))}
    </span>
  );
}
