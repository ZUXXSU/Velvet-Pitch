import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import type { CursorList } from '../types';
import { postsApi, type Post, type PostCounts, type PostInput, type ReactionType } from '../endpoints/social';

export const socialKeys = {
  all: ['social'] as const,
  feed: ['social', 'feed'] as const,
  list: (scope: 'page' | 'creator', key: string) => ['social', 'list', scope, key] as const,
  post: (postId: string) => ['social', 'post', postId] as const,
  comments: (postId: string) => ['social', 'comments', postId] as const,
  replies: (commentId: string) => ['social', 'replies', commentId] as const,
  suggest: (q: string) => ['social', 'suggest', q] as const,
};

export function usePostsFeed(enabled = true) {
  return useInfiniteQuery({
    queryKey: socialKeys.feed,
    queryFn: ({ pageParam }) => postsApi.feed({ cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    enabled,
  });
}

export function usePosts(scope: 'page' | 'creator', key: string | null | undefined, enabled = true) {
  return useInfiniteQuery({
    queryKey: socialKeys.list(scope, key ?? ''),
    queryFn: ({ pageParam }) => postsApi.list({ [scope]: key as string, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    enabled: !!key && enabled,
  });
}

export function usePost(postId: string | null | undefined) {
  return useQuery({ queryKey: socialKeys.post(postId ?? ''), queryFn: () => postsApi.get(postId as string), enabled: !!postId });
}

export function usePostComments(postId: string | null | undefined) {
  return useInfiniteQuery({
    queryKey: socialKeys.comments(postId ?? ''),
    queryFn: ({ pageParam }) => postsApi.comments(postId as string, { cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    enabled: !!postId,
  });
}

export function useCommentReplies(commentId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: socialKeys.replies(commentId),
    queryFn: ({ pageParam }) => postsApi.replies(commentId, { cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    enabled,
  });
}

export function useMentionSuggest(q: string) {
  return useQuery({ queryKey: socialKeys.suggest(q), queryFn: () => postsApi.suggest(q), enabled: q.length >= 1, staleTime: 30_000 });
}

function patchPost(qc: ReturnType<typeof useQueryClient>, postId: string, fn: (p: Post) => Post | null) {
  qc.setQueriesData<InfiniteData<CursorList<Post>>>({ queryKey: ['social'] }, (data) => {
    if (!data || !('pages' in data) || !Array.isArray(data.pages)) return data;
    if (!data.pages.every((pg) => Array.isArray((pg as CursorList<unknown>).data))) return data;
    return {
      ...data,
      pages: data.pages.map((pg) => ({
        ...pg,
        data: pg.data.flatMap((p) => {
          if (!p || typeof p !== 'object' || !('author' in p) || !('counts' in p) || p.id !== postId) return [p];
          const next = fn(p);
          return next ? [next] : [];
        }),
      })),
    };
  });
  const single = qc.getQueryData<Post>(socialKeys.post(postId));
  if (single) {
    const next = fn(single);
    if (next) qc.setQueryData(socialKeys.post(postId), next);
  }
}

export function useReactPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, type }: { postId: string; type: ReactionType | null }): Promise<{ reaction: ReactionType | null; counts: PostCounts }> => (type ? postsApi.react(postId, type) : postsApi.unreact(postId)),
    onSuccess: (res, { postId }) => patchPost(qc, postId, (p) => ({ ...p, counts: res.counts, viewer: { ...p.viewer, reaction: res.reaction } })),
  });
}

export function useSavePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, body }: { postId?: string; body: PostInput }) => (postId ? postsApi.update(postId, body) : postsApi.create(body)),
    onSuccess: (post, { postId }) => {
      if (postId) patchPost(qc, postId, () => post);
      else void qc.invalidateQueries({ queryKey: socialKeys.all });
      qc.setQueryData(socialKeys.post(post.id), post);
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) => postsApi.remove(postId),
    onSuccess: (_r, postId) => {
      patchPost(qc, postId, () => null);
      qc.removeQueries({ queryKey: socialKeys.post(postId) });
    },
  });
}

export function useCommentPost(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { text: string; parentId?: string; asPageId?: string }) => postsApi.comment(postId, body),
    onSuccess: (c) => {
      patchPost(qc, postId, (p) => ({ ...p, counts: { ...p.counts, comments: p.counts.comments + 1 } }));
      void qc.invalidateQueries({ queryKey: socialKeys.comments(postId) });
      if (c.parentId) void qc.invalidateQueries({ queryKey: socialKeys.replies(c.parentId) });
    },
  });
}

export function useDeleteComment(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => postsApi.removeComment(commentId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: socialKeys.comments(postId) });
      void qc.invalidateQueries({ queryKey: ['social', 'replies'] });
      void qc.invalidateQueries({ queryKey: socialKeys.post(postId) });
    },
  });
}

export function useSharePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) => postsApi.share(postId),
    onSuccess: (_r, postId) => patchPost(qc, postId, (p) => ({ ...p, counts: { ...p.counts, shares: p.counts.shares + 1 } })),
  });
}
