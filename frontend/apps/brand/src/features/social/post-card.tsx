'use client';

import { REACTION_EMOJI, isApiError, useDeletePost, useReactPost, useSession, useSharePost, type Post, type PostAuthor, type ReactionType } from '@velvet/api-client';
import { Avatar, ConfirmDialog, GlassCard, formatRelative, toast } from '@velvet/ui';
import { BadgeCheck, ChevronLeft, ChevronRight, Flag, Megaphone, MessageCircle, MoreHorizontal, Pencil, Share2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { shareLink } from '@/features/profile/share-button';
import { ReportSheet } from '@/features/trust/report-sheet';
import { routes } from '@/lib/routes';
import { PostComposer } from './post-composer';
import { RichText } from './rich-text';

const PICKER: ReactionType[] = ['heart', 'fire', 'heart_eyes', 'clap', 'laugh'];

export function authorHref(a: PostAuthor): string | null {
  if (a.type === 'page') return routes.publicPage(a.key);
  if (a.type === 'creator') return routes.creatorPublic(a.key);
  return null;
}

export function AuthorAvatar({ author, size = 44 }: { author: PostAuthor; size?: number }) {
  return <Avatar src={author.avatarUrl} name={author.name} size={size} kind={author.type === 'page' ? 'brand' : 'creator'} fallback={author.avatarFallback} seedKey={author.id} />;
}

function AuthorName({ author }: { author: PostAuthor }) {
  const href = authorHref(author);
  const inner = (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1 font-semibold text-on-surface">
      <span className="truncate">{author.name}</span>
      {author.verified ? <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-accent" /> : null}
    </span>
  );
  return href ? (
    <Link href={href} className="flex min-w-0 hover:underline">
      {inner}
    </Link>
  ) : (
    inner
  );
}

function MediaGallery({ post }: { post: Post }) {
  const [i, setI] = useState(0);
  const media = post.media;
  if (!media.length) return null;
  const cur = media[Math.min(i, media.length - 1)]!;
  return (
    <div className="relative -mx-1 overflow-hidden rounded-card bg-surface-muted">
      {cur.type === 'video' ? (
        <video src={cur.url} controls playsInline preload="metadata" className="aspect-video w-full bg-black object-contain" />
      ) : (
        <img key={cur.key} src={cur.url} alt="" loading="lazy" className="fade-up aspect-[4/3] w-full object-cover" />
      )}
      {media.length > 1 ? (
        <>
          <button type="button" aria-label="Previous" onClick={() => setI((v) => (v - 1 + media.length) % media.length)} className="press absolute left-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white">
            <ChevronLeft className="size-5" />
          </button>
          <button type="button" aria-label="Next" onClick={() => setI((v) => (v + 1) % media.length)} className="press absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white">
            <ChevronRight className="size-5" />
          </button>
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
            {media.map((m, k) => (
              <span key={m.key} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function ReactionBar({ post, onComment }: { post: Post; onComment?: () => void }) {
  const session = useSession();
  const react = useReactPost();
  const share = useSharePost();
  const [picker, setPicker] = useState(false);
  const mine = post.viewer.reaction;
  const signedIn = !!session.data;
  const top = (Object.entries(post.counts.byType) as [ReactionType, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);

  const set = (type: ReactionType | null) => {
    if (!signedIn) {
      toast.error('Sign in to react');
      return;
    }
    setPicker(false);
    react.mutate({ postId: post.id, type }, { onError: (e) => toast.error(isApiError(e) && e.status === 403 ? 'Reactions are for creator and brand accounts' : e) });
  };

  const onShare = () => {
    share.mutate(post.id);
    void shareLink(routes.post(post.id), `${post.author.name} on Velvet Pitch`, post.text.slice(0, 120));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-caption text-on-surface-variant">
        <span className="inline-flex items-center gap-1">
          {top.length ? <span aria-hidden>{top.map(([t]) => REACTION_EMOJI[t]).join('')}</span> : null}
          {post.counts.reactions ? <span>{post.counts.reactions}</span> : null}
        </span>
        <span className="flex gap-3">
          {post.counts.comments ? <span>{post.counts.comments} comments</span> : null}
          {post.counts.shares ? <span>{post.counts.shares} shares</span> : null}
        </span>
      </div>
      <div className="relative flex items-center gap-1 border-t border-[var(--glass-border,rgba(0,0,0,0.08))] pt-2">
        {picker ? (
          <div role="menu" aria-label="Reactions" className="glass-strong fade-up absolute -top-14 left-0 z-20 flex gap-1 rounded-pill p-1.5 shadow-[var(--shadow-soft)]" onMouseLeave={() => setPicker(false)}>
            {PICKER.map((t) => (
              <button key={t} type="button" role="menuitem" aria-label={t.replace('_', ' ')} onClick={() => set(t)} className={`press grid size-10 place-items-center rounded-full text-xl transition-transform hover:scale-125 ${mine === t ? 'bg-chip' : ''}`}>
                {REACTION_EMOJI[t]}
              </button>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          aria-pressed={!!mine}
          onClick={() => set(mine ? null : 'like')}
          onContextMenu={(e) => {
            e.preventDefault();
            setPicker(true);
          }}
          onMouseEnter={() => signedIn && setPicker(true)}
          className={`press inline-flex flex-1 items-center justify-center gap-1.5 rounded-pill px-3 py-2 text-label font-semibold ${mine ? 'text-accent-text' : 'text-on-surface'}`}
        >
          <span aria-hidden className={mine ? 'pop-in' : ''}>{mine ? REACTION_EMOJI[mine] : '👍'}</span>
          {mine ? (mine === 'like' ? 'Liked' : 'Reacted') : 'Like'}
        </button>
        {onComment ? (
          <button type="button" onClick={onComment} className="press inline-flex flex-1 items-center justify-center gap-1.5 rounded-pill px-3 py-2 text-label font-semibold text-on-surface">
            <MessageCircle className="size-4" /> Comment
          </button>
        ) : (
          <Link href={routes.post(post.id)} className="press inline-flex flex-1 items-center justify-center gap-1.5 rounded-pill px-3 py-2 text-label font-semibold text-on-surface">
            <MessageCircle className="size-4" /> Comment
          </Link>
        )}
        <button type="button" onClick={onShare} className="press inline-flex flex-1 items-center justify-center gap-1.5 rounded-pill px-3 py-2 text-label font-semibold text-on-surface">
          <Share2 className="size-4" /> Share
        </button>
      </div>
    </div>
  );
}

function PostMenu({ post, onDeleted }: { post: Post; onDeleted?: () => void }) {
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [report, setReport] = useState(false);
  const del = useDeletePost();
  if (!session.data) return null;
  return (
    <div className="relative shrink-0">
      <button type="button" aria-label="Post options" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="press grid size-9 place-items-center rounded-full text-on-surface-variant">
        <MoreHorizontal className="size-5" />
      </button>
      {open ? (
        <ul role="menu" className="glass-strong fade-up absolute right-0 top-10 z-20 w-44 rounded-card p-1 shadow-[var(--shadow-soft)]" onMouseLeave={() => setOpen(false)}>
          {post.viewer.canEdit ? (
            <>
              <li>
                <button type="button" role="menuitem" onClick={() => { setOpen(false); setEdit(true); }} className="flex w-full items-center gap-2 rounded-card px-3 py-2 text-label text-on-surface hover:bg-chip">
                  <Pencil className="size-4" /> Edit
                </button>
              </li>
              <li>
                <button type="button" role="menuitem" onClick={() => { setOpen(false); setConfirm(true); }} className="flex w-full items-center gap-2 rounded-card px-3 py-2 text-label text-danger hover:bg-chip">
                  <Trash2 className="size-4" /> Delete
                </button>
              </li>
            </>
          ) : (
            <li>
              <button type="button" role="menuitem" onClick={() => { setOpen(false); setReport(true); }} className="flex w-full items-center gap-2 rounded-card px-3 py-2 text-label text-on-surface hover:bg-chip">
                <Flag className="size-4" /> Report
              </button>
            </li>
          )}
        </ul>
      ) : null}
      {edit ? <PostComposer open={edit} onOpenChange={setEdit} post={post} /> : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this post?"
        description="It will be removed from your profile and the feed."
        confirmLabel="Delete"
        destructive
        loading={del.isPending}
        onConfirm={() =>
          del.mutate(post.id, {
            onSuccess: () => {
              setConfirm(false);
              toast.success('Post deleted');
              onDeleted?.();
            },
            onError: (e) => toast.error(e),
          })
        }
      />
      <ReportSheet open={report} onOpenChange={setReport} targetType="post" targetId={post.id} targetName={`post by ${post.author.name}`} />
    </div>
  );
}

export function PostCard({ post, onComment, onDeleted, linkToDetail = true }: { post: Post; onComment?: () => void; onDeleted?: () => void; linkToDetail?: boolean }) {
  const session = useSession();
  const campaignHref = post.campaign ? (session.data && !session.data.creator && session.data.brandMemberships.length ? routes.campaign(post.campaign.id) : routes.creator.campaign(post.campaign.id)) : null;
  return (
    <GlassCard radius="xl" padding="lg" className="fade-up min-w-0 space-y-3">
      <header className="flex min-w-0 items-start gap-3">
        <AuthorAvatar author={post.author} />
        <div className="min-w-0 flex-1">
          <AuthorName author={post.author} />
          <p className="truncate text-caption text-on-surface-variant">
            {post.author.type === 'page' ? 'Brand page' : `@${post.author.key}`} ·{' '}
            {linkToDetail ? (
              <Link href={routes.post(post.id)} className="hover:underline">
                {formatRelative(post.createdAt)}
              </Link>
            ) : (
              formatRelative(post.createdAt)
            )}
            {post.editedAt ? ' · edited' : ''}
          </p>
        </div>
        <PostMenu post={post} onDeleted={onDeleted} />
      </header>
      {post.text ? <RichText text={post.text} mentions={post.mentions} /> : null}
      <MediaGallery post={post} />
      {post.campaign && campaignHref ? (
        <Link href={campaignHref} className="glass press flex min-w-0 items-center gap-3 rounded-card p-3">
          {post.campaign.coverUrl ? <img src={post.campaign.coverUrl} alt="" className="size-12 shrink-0 rounded-card object-cover" /> : <span className="grid size-12 shrink-0 place-items-center rounded-card bg-chip"><Megaphone className="size-5 text-accent" /></span>}
          <span className="min-w-0">
            <span className="block text-caption text-on-surface-variant">Campaign</span>
            <span className="block truncate text-label font-semibold text-on-surface">{post.campaign.title}</span>
          </span>
        </Link>
      ) : null}
      <ReactionBar post={post} onComment={onComment} />
    </GlassCard>
  );
}

export function PostCardSkeleton() {
  return <div aria-hidden className="shimmer h-64 rounded-card-xl bg-surface-muted" />;
}
