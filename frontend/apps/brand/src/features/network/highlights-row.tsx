'use client';

import { useAuthorStories, useCreateHighlight, useDeleteHighlight, useHighlights, useMyStories, type NetworkActor, type StoryAuthorKind, type StoryRing } from '@velvet/api-client';
import { Field, PillButton, Sheet, cn, toast } from '@velvet/ui';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { StoryRingAvatar } from './stories-strip';
import { StoryViewer } from './story-viewer';

export function AuthorStoryRing({ kind, keyId, author }: { kind: StoryAuthorKind; keyId: string; author: NetworkActor }) {
  const q = useAuthorStories(kind, keyId);
  const [open, setOpen] = useState(false);
  const stories = q.data?.data ?? [];
  if (!stories.length) return null;
  const ring: StoryRing = { author, stories, hasUnseen: stories.some((s) => !s.seen), latestAt: stories[stories.length - 1]?.createdAt ?? '' };
  return (
    <>
      <StoryRingAvatar ring={ring} size={44} onClick={() => setOpen(true)} label={`View ${author.name}'s story`} />
      {open ? <StoryViewer rings={[ring]} startRing={0} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function HighlightsRow({ kind, keyId, canEdit, pageId }: { kind: StoryAuthorKind; keyId: string; canEdit?: boolean; pageId?: string }) {
  const q = useHighlights(kind, keyId);
  const [open, setOpen] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const del = useDeleteHighlight();
  const list = q.data?.data ?? [];
  if (!list.length && !canEdit) return null;
  const rings: StoryRing[] = list.map((h) => ({
    author: h.stories[0]?.author ?? { kind, id: h.id, name: h.title, avatarUrl: h.coverUrl, verified: false },
    stories: h.stories,
    hasUnseen: false,
    latestAt: h.stories[0]?.createdAt ?? '',
  }));

  return (
    <section aria-label="Highlights" className="fade-up min-w-0">
      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {canEdit ? (
          <button type="button" onClick={() => setEditing(true)} className="press flex w-[72px] shrink-0 flex-col items-center gap-1.5" aria-label="New highlight">
            <span className="flex size-16 items-center justify-center rounded-full border-2 border-dashed border-outline bg-surface-muted/60">
              <Plus className="size-6 text-on-surface-variant" />
            </span>
            <span className="text-caption text-on-surface">New</span>
          </button>
        ) : null}
        {list.map((h, i) => (
          <div key={h.id} className="relative flex w-[72px] shrink-0 snap-start flex-col items-center gap-1.5">
            <button type="button" onClick={() => setOpen(i)} className="press rounded-full ring-2 ring-outline/60 ring-offset-2 ring-offset-surface" aria-label={`Open highlight ${h.title}`}>
              <span className="block size-16 overflow-hidden rounded-full bg-surface-muted">
                {h.coverUrl ? <img src={h.coverUrl} alt="" className="h-full w-full object-cover" /> : null}
              </span>
            </button>
            <span className="w-full truncate text-center text-caption text-on-surface">{h.title}</span>
            {canEdit ? (
              <button
                type="button"
                aria-label={`Remove highlight ${h.title}`}
                onClick={() => del.mutate(h.id, { onError: (e) => toast.error(e) })}
                className="press absolute -right-1 -top-1 rounded-full bg-surface p-0.5 text-on-surface-variant shadow"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {open !== null ? <StoryViewer rings={rings} startRing={open} onClose={() => setOpen(null)} /> : null}
      {canEdit ? <HighlightEditor open={editing} onOpenChange={setEditing} pageId={pageId} /> : null}
    </section>
  );
}

function HighlightEditor({ open, onOpenChange, pageId }: { open: boolean; onOpenChange: (v: boolean) => void; pageId?: string }) {
  const mine = useMyStories(open, pageId);
  const create = useCreateHighlight();
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const save = () =>
    create.mutate(
      { title: title.trim(), storyIds: picked, pageId },
      {
        onSuccess: () => {
          toast.success('Highlight saved');
          setTitle('');
          setPicked([]);
          onOpenChange(false);
        },
        onError: (e) => toast.error(e),
      },
    );
  const stories = mine.data?.data ?? [];
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="New highlight"
      description="Pin stories to your profile. They stay after 24 hours."
      size="md"
      footer={
        <PillButton className="w-full" onClick={save} loading={create.isPending} disabled={!title.trim() || !picked.length}>
          Save highlight
        </PillButton>
      }
    >
      <div className="space-y-4">
        <Field label="Title">
          <input
            value={title}
            maxLength={30}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-field bg-surface-muted px-3 py-2.5 text-body text-on-surface outline-none focus:ring-2 focus:ring-accent"
            placeholder="e.g. Collabs"
          />
        </Field>
        {stories.length ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {stories.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => toggle(s.id)}
                aria-pressed={picked.includes(s.id)}
                className={cn('press relative aspect-[9/16] overflow-hidden rounded-card bg-surface-muted ring-offset-2 ring-offset-surface', picked.includes(s.id) && 'ring-2 ring-accent')}
              >
                {s.mediaType === 'video' ? <video src={s.mediaUrl} className="h-full w-full object-cover" muted /> : <img src={s.mediaUrl} alt="" className="h-full w-full object-cover" />}
                {picked.includes(s.id) ? (
                  <span className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-accent text-caption font-bold text-white">{picked.indexOf(s.id) + 1}</span>
                ) : null}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-body text-on-surface-variant">{mine.isPending ? 'Loading your stories…' : 'Share a story first, then pin it here.'}</p>
        )}
      </div>
    </Sheet>
  );
}
