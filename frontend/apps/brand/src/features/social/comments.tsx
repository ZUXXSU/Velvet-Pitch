'use client';

import { useCommentPost, useCommentReplies, useDeleteComment, usePostComments, useSession, type PostComment } from '@velvet/api-client';
import { EmptyState, ErrorState, PillButton, formatRelative, toast } from '@velvet/ui';
import { CornerDownRight, Flag, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ReportSheet } from '@/features/trust/report-sheet';
import { MentionTextarea } from './mention-input';
import { AuthorAvatar, authorHref } from './post-card';
import { RichText } from './rich-text';

function Composer({ postId, parentId, onDone, autoFocus, placeholder }: { postId: string; parentId?: string; onDone?: () => void; autoFocus?: boolean; placeholder: string }) {
  const [text, setText] = useState('');
  const send = useCommentPost(postId);
  const submit = () => {
    if (!text.trim()) return;
    send.mutate(
      { text: text.trim(), ...(parentId ? { parentId } : {}) },
      {
        onSuccess: () => {
          setText('');
          onDone?.();
        },
        onError: (e) => toast.error(e),
      },
    );
  };
  return (
    <div className="flex min-w-0 items-end gap-2">
      <div className="min-w-0 flex-1">
        <MentionTextarea value={text} onChange={setText} maxLength={1000} rows={parentId ? 1 : 2} label={parentId ? 'Reply' : 'Comment'} placeholder={placeholder} onSubmit={submit} autoFocus={autoFocus} />
      </div>
      <PillButton size="sm" onClick={submit} loading={send.isPending} disabled={!text.trim()}>
        Send
      </PillButton>
    </div>
  );
}

function CommentRow({ c, postId, onReply }: { c: PostComment; postId: string; onReply?: () => void }) {
  const session = useSession();
  const del = useDeleteComment(postId);
  const [report, setReport] = useState(false);
  const href = authorHref(c.author);
  return (
    <div className="fade-up flex min-w-0 gap-3">
      <AuthorAvatar author={c.author} size={c.parentId ? 28 : 36} />
      <div className="min-w-0 flex-1">
        <div className="glass rounded-card px-3 py-2">
          {href ? (
            <Link href={href} className="block truncate text-label font-semibold text-on-surface hover:underline">
              {c.author.name}
            </Link>
          ) : (
            <span className="block truncate text-label font-semibold text-on-surface">{c.author.name}</span>
          )}
          <RichText text={c.text} mentions={c.mentions} className="whitespace-pre-line break-words text-body text-on-surface" />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-3 px-1 text-caption text-on-surface-variant">
          <span>{formatRelative(c.createdAt)}</span>
          {onReply && session.data ? (
            <button type="button" onClick={onReply} className="font-semibold hover:underline">
              Reply
            </button>
          ) : null}
          {c.viewer.canDelete ? (
            <button type="button" onClick={() => del.mutate(c.id, { onSuccess: () => toast.success('Comment deleted'), onError: (e) => toast.error(e) })} className="inline-flex items-center gap-1 font-semibold text-danger hover:underline">
              <Trash2 className="size-3.5" /> Delete
            </button>
          ) : session.data ? (
            <button type="button" onClick={() => setReport(true)} className="inline-flex items-center gap-1 hover:underline">
              <Flag className="size-3.5" /> Report
            </button>
          ) : null}
        </div>
      </div>
      <ReportSheet open={report} onOpenChange={setReport} targetType="comment" targetId={c.id} targetName={`comment by ${c.author.name}`} />
    </div>
  );
}

function Thread({ c, postId }: { c: PostComment; postId: string }) {
  const [replying, setReplying] = useState(false);
  const [more, setMore] = useState(false);
  const replies = useCommentReplies(c.id, more);
  const list = more ? (replies.data?.pages.flatMap((p) => p.data) ?? c.replies ?? []) : (c.replies ?? []);
  return (
    <li className="space-y-3">
      <CommentRow c={c} postId={postId} onReply={() => setReplying((v) => !v)} />
      {list.length || replying || c.repliesCount > list.length ? (
        <ul className="ml-10 space-y-3 border-l border-[var(--glass-border,rgba(0,0,0,0.08))] pl-3">
          {list.map((r) => (
            <li key={r.id}>
              <CommentRow c={r} postId={postId} onReply={() => setReplying(true)} />
            </li>
          ))}
          {c.repliesCount > list.length ? (
            <li>
              <button
                type="button"
                onClick={() => (more ? void replies.fetchNextPage() : setMore(true))}
                className="inline-flex items-center gap-1 text-caption font-semibold text-accent-text hover:underline"
              >
                <CornerDownRight className="size-3.5" /> View {c.repliesCount - list.length} more {c.repliesCount - list.length === 1 ? 'reply' : 'replies'}
              </button>
            </li>
          ) : null}
          {replying ? (
            <li>
              <Composer postId={postId} parentId={c.id} autoFocus placeholder={`Reply to ${c.author.name}`} onDone={() => { setReplying(false); setMore(true); }} />
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

export function CommentsSection({ postId, focusKey }: { postId: string; focusKey?: number }) {
  const session = useSession();
  const comments = usePostComments(postId);
  const items = comments.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <section aria-label="Comments" className="space-y-4">
      {session.data ? <Composer key={focusKey} postId={postId} autoFocus={!!focusKey} placeholder="Write a comment. Type @ to mention." /> : <p className="text-caption text-on-surface-variant">Sign in to join the conversation.</p>}
      {comments.isPending ? (
        <div aria-hidden className="shimmer h-24 rounded-card bg-surface-muted" />
      ) : comments.isError ? (
        <ErrorState error={comments.error} onRetry={() => void comments.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState image="emptySearch" title="No comments yet" description="Be the first to say something nice." />
      ) : (
        <ul className="stagger-in space-y-5">
          {items.map((c) => (
            <Thread key={c.id} c={c} postId={postId} />
          ))}
        </ul>
      )}
      {comments.hasNextPage ? (
        <PillButton size="sm" variant="secondary" onClick={() => void comments.fetchNextPage()} loading={comments.isFetchingNextPage}>
          Load more comments
        </PillButton>
      ) : null}
    </section>
  );
}
