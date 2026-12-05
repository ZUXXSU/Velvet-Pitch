'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { brandPagesApi, feedApi, pagesApi, searchApi, sessionApi } from '../endpoints/pages';
import { qk } from '../keys';
import type { BrandPage, BrandPageInput, CursorList, FeedItem, FeedQuery, PageRole, SearchType } from '../types';

export function useFeed(q: FeedQuery = {}) {
  return useInfiniteQuery({
    queryKey: qk.feed.list(q),
    queryFn: ({ pageParam }) => feedApi.list({ ...q, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
  });
}

export function useSavedFeed(enabled = true) {
  return useInfiniteQuery({
    queryKey: qk.feed.list({ saved: true }),
    queryFn: ({ pageParam }) => feedApi.saved({ cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    enabled,
  });
}

export function useToggleSave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, saved }: { id: string; saved: boolean }): Promise<{ saved: boolean }> => (saved ? feedApi.save(id) : feedApi.unsave(id)),
    onMutate: ({ id, saved }) => {
      qc.setQueriesData<InfiniteData<CursorList<FeedItem>>>({ queryKey: qk.feed.all }, (old) =>
        old && Array.isArray(old.pages)
          ? { ...old, pages: old.pages.map((p) => ({ ...p, data: p.data.map((f) => (f.id === id ? { ...f, saved } : f)) })) }
          : old,
      );
    },
    onError: () => void qc.invalidateQueries({ queryKey: qk.feed.all }),
  });
}

export function useSearch(q: string, type: SearchType = 'all', limit = 10) {
  const term = q.trim();
  return useQuery({ queryKey: qk.search(term, type, limit), queryFn: () => searchApi.search(term, type, limit), enabled: term.length > 0 });
}

export function usePublicPage(slug: string | null | undefined) {
  return useQuery({ queryKey: qk.pages.detail(slug ?? ''), queryFn: () => pagesApi.page(slug as string), enabled: !!slug });
}

export function usePageCampaigns(slug: string | null | undefined) {
  return useInfiniteQuery({
    queryKey: qk.pages.campaigns(slug ?? ''),
    queryFn: ({ pageParam }) => pagesApi.campaigns(slug as string, { cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    enabled: !!slug,
  });
}

export function useFollowPage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, follow }: { slug: string; follow: boolean }): Promise<{ following: boolean; followersCount: number }> => (follow ? pagesApi.follow(slug) : pagesApi.unfollow(slug)),
    onSuccess: (r, { slug }) =>
      qc.setQueryData<BrandPage>(qk.pages.detail(slug), (old) => (old ? { ...old, following: r.following, followersCount: r.followersCount } : old)),
  });
}

export function useMyPages() {
  return useQuery({ queryKey: qk.brand.pages.list, queryFn: async () => (await brandPagesApi.list()).data, staleTime: 60_000 });
}
export function useMyPage(id: string | null | undefined) {
  return useQuery({ queryKey: qk.brand.pages.detail(id ?? ''), queryFn: () => brandPagesApi.get(id as string), enabled: !!id });
}
export function useCreatePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BrandPageInput) => brandPagesApi.create(body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.brand.pages.all }),
  });
}
export function useUpdatePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<BrandPageInput> }) => brandPagesApi.update(id, body),
    onSuccess: (data) => {
      qc.setQueryData(qk.brand.pages.detail(data.id), data);
      void qc.invalidateQueries({ queryKey: qk.brand.pages.list });
      void qc.invalidateQueries({ queryKey: qk.pages.detail(data.slug) });
    },
  });
}
export function usePageAccounts() {
  const qc = useQueryClient();
  const done = (data: { id: string }) => {
    qc.setQueryData(qk.brand.pages.detail(data.id), data);
    void qc.invalidateQueries({ queryKey: qk.brand.pages.list });
  };
  const link = useMutation({
    mutationFn: ({ id, brandId, role }: { id: string; brandId: string; role: PageRole }) => brandPagesApi.linkAccount(id, { brandId, role }),
    onSuccess: done,
  });
  const unlink = useMutation({
    mutationFn: ({ id, brandId }: { id: string; brandId: string }) => brandPagesApi.unlinkAccount(id, brandId),
    onSuccess: done,
  });
  return { link, unlink };
}

export function useSession(enabled = true) {
  return useQuery({ queryKey: qk.session, queryFn: sessionApi.session, enabled, staleTime: 60_000 });
}
