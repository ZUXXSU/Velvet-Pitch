'use client';

import { usePosts, usePostsFeed, type Post } from '@velvet/api-client';
import { EmptyState, ErrorState, PillButton, SparkleDivider, VelvetLoader, useInView } from '@velvet/ui';
import { PenSquare } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PostCard, PostCardSkeleton } from './post-card';
import { PostComposer } from './post-composer';

export function NewPostButton({ pageId, label = 'New post' }: { pageId?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PillButton size="sm" leadingIcon={<PenSquare />} trailingIcon={null} onClick={() => setOpen(true)}>
        {label}
      </PillButton>
      {open ? <PostComposer open={open} onOpenChange={setOpen} defaultPageId={pageId} /> : null}
    </>
  );
}

export function PostsSection({ scope, keyValue, canPost, pageId, ownerName }: { scope: 'page' | 'creator'; keyValue: string; canPost: boolean; pageId?: string; ownerName: string }) {
  const posts = usePosts(scope, keyValue);
  const sentinel = useRef<HTMLDivElement>(null);
  const near = useInView(sentinel, { once: false, rootMargin: '0px 0px 600px 0px' });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = posts;
  useEffect(() => {
    if (near && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [near, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const items = posts.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      {canPost ? (
        <div className="flex justify-end">
          <NewPostButton pageId={pageId} />
        </div>
      ) : null}
      {posts.isPending ? (
        <PostCardSkeleton />
      ) : posts.isError ? (
        <ErrorState error={posts.error} onRetry={() => void posts.refetch()} />
      ) : items.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState image="emptySearch" title="No posts yet" description={canPost ? 'Share your first update.' : `${ownerName} hasn't posted yet.`} />
        </div>
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-5">
          {items.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      )}
      <div ref={sentinel} className="flex min-h-10 items-center justify-center">
        {isFetchingNextPage ? <VelvetLoader size={32} label="Loading more" /> : items.length && !hasNextPage ? <SparkleDivider /> : null}
      </div>
    </div>
  );
}

export function useFeedPostSlots(): (slot: number) => ReactNode {
  const feed = usePostsFeed();
  const items: Post[] = feed.data?.pages.flatMap((p) => p.data) ?? [];
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  const needed = useRef(0);
  useEffect(() => {
    if (needed.current >= items.length - 1 && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  });
  return useCallback(
    (slot: number) => {
      if (slot > needed.current) needed.current = slot;
      const post = items[slot];
      return post ? <PostCard key={`post-${post.id}`} post={post} /> : null;
    },
    [items],
  );
}
