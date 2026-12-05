'use client';

import { useAuth } from '@velvet/web-auth';
import { useDeleteStory, useMarkStorySeen, useStoryViewers, type Story, type StoryRing } from '@velvet/api-client';
import { Avatar, Sheet, toast, useReducedMotion } from '@velvet/ui';
import { ArrowUpRight, Eye, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { routes } from '@/lib/routes';
import { ActorRow, actorHref } from './actor-link';

function timeAgo(iso: string): string {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h` : `${Math.round(h / 24)}d`;
}

export interface StoryViewerProps {
  rings: StoryRing[];
  startRing: number;
  onClose: () => void;
  onSeen?: (storyId: string) => void;
}

export function StoryViewer({ rings, startRing, onClose, onSeen }: StoryViewerProps) {
  const { user } = useAuth();
  const reduced = useReducedMotion();
  const [ri, setRi] = useState(startRing);
  const ring = rings[ri];
  const firstUnseen = ring ? Math.max(0, ring.stories.findIndex((s) => !s.seen)) : 0;
  const [si, setSi] = useState(firstUnseen);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const seen = useMarkStorySeen();
  const del = useDeleteStory();
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const story: Story | undefined = ring?.stories[si];
  const isAuthor = story?.viewsCount !== undefined;
  const viewers = useStoryViewers(viewersOpen && story ? story.id : null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const next = useCallback(() => {
    if (!ring) return onClose();
    if (si < ring.stories.length - 1) {
      setSi(si + 1);
    } else if (ri < rings.length - 1) {
      setRi(ri + 1);
      setSi(0);
    } else onClose();
    setProgress(0);
  }, [ring, si, ri, rings.length, onClose]);

  const prev = useCallback(() => {
    if (si > 0) setSi(si - 1);
    else if (ri > 0) {
      const p = rings[ri - 1];
      setRi(ri - 1);
      setSi(p ? p.stories.length - 1 : 0);
    }
    setProgress(0);
  }, [si, ri, rings]);

  useEffect(() => {
    if (!story || !user || story.seen) return;
    seen.mutate(story.id);
    onSeen?.(story.id);
  }, [story?.id]);

  useEffect(() => {
    if (!story || paused || viewersOpen) return;
    if (story.mediaType === 'video') return;
    const started = performance.now() - progress * story.durationMs;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - started) / story.durationMs);
      setProgress(p);
      if (p >= 1) next();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [story?.id, paused, viewersOpen, next]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused || viewersOpen) v.pause();
    else void v.play().catch(() => undefined);
  }, [paused, viewersOpen, story?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
      if (e.key === ' ') setPaused((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [next, prev, onClose]);

  if (!ring || !story) return null;

  const onDown = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    setPaused(true);
  };
  const onUp = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    setPaused(false);
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const held = Date.now() - s.t > 250;
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) return onClose();
    if (Math.abs(dx) > 60) {
      if (dx < 0 && ri < rings.length - 1) {
        setRi(ri + 1);
        setSi(0);
        setProgress(0);
      } else if (dx > 0 && ri > 0) {
        setRi(ri - 1);
        setSi(0);
        setProgress(0);
      }
      return;
    }
    if (held) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - rect.left < rect.width / 3) prev();
    else next();
  };

  const remove = () =>
    del.mutate(story.id, {
      onSuccess: () => {
        toast.success('Story deleted');
        onClose();
      },
      onError: (err) => toast.error(err),
    });

  const linkHref = story.link ? (story.link.type === 'page' ? routes.publicPage(story.link.slug ?? '') : routes.creator.campaign(story.link.id)) : null;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Story by ${ring.author.name}`} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 backdrop-blur-sm">
      <div
        key={`${ri}`}
        className={`relative h-full w-full max-w-[min(100vw,calc(100dvh*9/16))] overflow-hidden bg-black sm:h-[92dvh] sm:rounded-card-xl ${reduced ? '' : 'pop-in'}`}
      >
        <div
          className="absolute inset-0 touch-none select-none"
          onPointerDown={onDown}
          onPointerUp={onUp}
          onPointerCancel={() => {
            start.current = null;
            setPaused(false);
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {story.mediaType === 'video' ? (
            <video
              ref={videoRef}
              key={story.id}
              src={story.mediaUrl}
              className="h-full w-full object-contain"
              autoPlay
              playsInline
              muted
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration) setProgress(Math.min(1, v.currentTime / Math.min(v.duration, 15)));
                if (v.currentTime >= 15) next();
              }}
              onEnded={next}
            />
          ) : (
            <img key={story.id} src={story.mediaUrl} alt={story.caption ?? `Story by ${ring.author.name}`} className="fade-in h-full w-full object-contain" draggable={false} />
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-linear-to-b from-black/60 to-transparent p-3 pb-10">
          <div className="flex gap-1" aria-hidden>
            {ring.stories.map((s, i) => (
              <span key={s.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30">
                <span className="block h-full rounded-full bg-white" style={{ width: `${(i < si ? 1 : i === si ? progress : 0) * 100}%` }} />
              </span>
            ))}
          </div>
          <div className="pointer-events-auto mt-3 flex items-center gap-2">
            <Link href={actorHref(ring.author)} onClick={onClose} className="flex min-w-0 items-center gap-2">
              <Avatar src={ring.author.avatarUrl} name={ring.author.name} size={32} kind={ring.author.kind === 'page' ? 'brand' : 'creator'} />
              <span className="truncate text-label font-semibold text-white">{ring.author.name}</span>
              <span className="shrink-0 text-caption text-white/70">{timeAgo(story.createdAt)}</span>
            </Link>
            <span className="flex-1" />
            {isAuthor ? (
              <button type="button" onClick={remove} aria-label="Delete story" className="press rounded-full p-2 text-white/90 hover:bg-white/10">
                <Trash2 className="size-5" />
              </button>
            ) : null}
            <button type="button" onClick={onClose} aria-label="Close stories" className="press rounded-full p-2 text-white hover:bg-white/10">
              <X className="size-6" />
            </button>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 space-y-3 bg-linear-to-t from-black/70 to-transparent p-4 pt-12">
          {story.caption ? <p className="break-words text-body text-white">{story.caption}</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            {story.link && linkHref ? (
              <Link href={linkHref} onClick={onClose} className="press inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-4 py-2 text-label font-semibold text-black">
                <span className="truncate">{story.link.type === 'campaign' ? `Apply: ${story.link.label}` : `Visit ${story.link.label}`}</span>
                <ArrowUpRight className="size-4 shrink-0" />
              </Link>
            ) : null}
            {isAuthor ? (
              <button type="button" onClick={() => setViewersOpen(true)} className="press inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-2 text-label font-semibold text-white">
                <Eye className="size-4" /> {story.viewsCount ?? 0}
              </button>
            ) : null}
          </div>
        </div>
        {paused ? <span className="sr-only">Paused</span> : null}
      </div>
      <Sheet open={viewersOpen} onOpenChange={setViewersOpen} title={`Viewed by ${viewers.data?.count ?? story.viewsCount ?? 0}`} size="sm">
        {viewers.isPending ? (
          <p className="text-body text-on-surface-variant">Loading…</p>
        ) : viewers.data?.data.length ? (
          <ul className="space-y-2">
            {viewers.data.data.map((a) => (
              <ActorRow key={`${a.kind}-${a.id}`} actor={a} />
            ))}
          </ul>
        ) : (
          <p className="text-body text-on-surface-variant">No views yet.</p>
        )}
      </Sheet>
    </div>,
    document.body,
  );
}
