'use client';

import { useAuth } from '@velvet/web-auth';
import { useStoriesStrip, type StoryRing } from '@velvet/api-client';
import { Avatar, cn } from '@velvet/ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { StoryComposer } from './story-composer';
import { StoryViewer } from './story-viewer';

export function StoryRingAvatar({ ring, size = 64, onClick, label }: { ring: Pick<StoryRing, 'author' | 'hasUnseen'>; size?: number; onClick?: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label ?? `View stories by ${ring.author.name}`}
      className="press group flex w-[76px] shrink-0 snap-start flex-col items-center gap-1.5"
    >
      <span
        className={cn(
          'rounded-full p-[3px] transition-transform group-hover:scale-105',
          ring.hasUnseen ? 'bg-[conic-gradient(from_200deg,var(--color-accent),#f9a8d4,#c084fc,var(--color-accent))]' : 'bg-outline/60',
        )}
      >
        <span className="block rounded-full bg-surface p-[2px]">
          <Avatar src={ring.author.avatarUrl} name={ring.author.name} size={size} kind={ring.author.kind === 'page' ? 'brand' : 'creator'} />
        </span>
      </span>
      <span className="w-full truncate text-center text-caption text-on-surface">{ring.author.name}</span>
    </button>
  );
}

export function StoriesStrip({ className }: { className?: string }) {
  const { user } = useAuth();
  const q = useStoriesStrip();
  const [open, setOpen] = useState<number | null>(null);
  const [compose, setCompose] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const canPost = user?.kind === 'creator' || user?.kind === 'brand_member';
  const rings = (q.data?.data ?? []).map((r) => {
    const stories = r.stories.map((s) => (seen.has(s.id) ? { ...s, seen: true } : s));
    return { ...r, stories, hasUnseen: stories.some((s) => !s.seen) };
  });
  if (!canPost && !rings.length) return null;

  return (
    <section aria-label="Stories" className={cn('fade-up min-w-0', className)}>
      <div className="flex snap-x gap-2 overflow-x-auto pb-1 pt-1 [scrollbar-width:none]">
        {canPost ? (
          <button type="button" onClick={() => setCompose(true)} className="press flex w-[76px] shrink-0 snap-start flex-col items-center gap-1.5" aria-label="Add a story">
            <span className="relative flex size-[74px] items-center justify-center rounded-full border-2 border-dashed border-accent/60 bg-surface-muted/70">
              <Plus className="size-7 text-accent-text" />
            </span>
            <span className="text-caption text-on-surface">Your story</span>
          </button>
        ) : null}
        {q.isPending
          ? Array.from({ length: 5 }, (_, i) => <span key={i} className="size-[74px] shrink-0 animate-pulse rounded-full bg-surface-muted" />)
          : rings.map((r, i) => <StoryRingAvatar key={`${r.author.kind}-${r.author.id}`} ring={r} onClick={() => setOpen(i)} />)}
      </div>
      {open !== null ? (
        <StoryViewer rings={rings} startRing={open} onClose={() => setOpen(null)} onSeen={(id) => setSeen((s) => new Set(s).add(id))} />
      ) : null}
      <StoryComposer open={compose} onOpenChange={setCompose} />
    </section>
  );
}
