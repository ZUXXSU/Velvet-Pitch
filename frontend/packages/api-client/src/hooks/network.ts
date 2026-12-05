'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { networkApi, storiesApi, trendingApi } from '../endpoints/network';
import type { CreatorNetwork, StoryAuthorKind, StoryInput, TrendingKind } from '../types';

export const networkKeys = {
  all: ['network'] as const,
  summary: (handle: string) => ['network', 'summary', handle] as const,
  list: (handle: string, which: 'followers' | 'following') => ['network', which, handle] as const,
  similar: (kind: 'creator' | 'page', key: string) => ['network', 'similar', kind, key] as const,
  suggestions: ['network', 'suggestions'] as const,
  strip: ['stories', 'strip'] as const,
  author: (kind: StoryAuthorKind, key: string) => ['stories', 'author', kind, key] as const,
  mine: (pageId?: string) => ['stories', 'mine', pageId ?? ''] as const,
  viewers: (storyId: string) => ['stories', 'viewers', storyId] as const,
  highlights: (kind: StoryAuthorKind, key: string) => ['stories', 'highlights', kind, key] as const,
  trending: (kind: TrendingKind, limit: number) => ['trending', kind, limit] as const,
  cities: ['trending', 'cities'] as const,
  city: (city: string) => ['trending', 'city', city] as const,
};

export function useCreatorNetwork(handle: string | null | undefined) {
  return useQuery({ queryKey: networkKeys.summary(handle ?? ''), queryFn: () => networkApi.summary(handle as string), enabled: !!handle });
}

export function useNetworkList(handle: string | null | undefined, which: 'followers' | 'following', enabled = true) {
  return useInfiniteQuery({
    queryKey: networkKeys.list(handle ?? '', which),
    queryFn: ({ pageParam }) => (which === 'followers' ? networkApi.followers : networkApi.following)(handle as string, { cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    enabled: !!handle && enabled,
  });
}

export function useToggleCreatorFollow(handle: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (follow: boolean): Promise<{ following: boolean; followersCount: number }> => (follow ? networkApi.follow(handle) : networkApi.unfollow(handle)),
    onMutate: (follow) => {
      qc.setQueryData<CreatorNetwork>(networkKeys.summary(handle), (old) =>
        old ? { ...old, following: follow, followersCount: Math.max(0, old.followersCount + (follow ? 1 : -1)) } : old,
      );
    },
    onSuccess: (res) => {
      qc.setQueryData<CreatorNetwork>(networkKeys.summary(handle), (old) => (old ? { ...old, following: res.following, followersCount: res.followersCount } : old));
      void qc.invalidateQueries({ queryKey: networkKeys.list(handle, 'followers') });
      void qc.invalidateQueries({ queryKey: networkKeys.suggestions });
    },
    onError: () => void qc.invalidateQueries({ queryKey: networkKeys.summary(handle) }),
  });
}

export function useSimilarCreators(handle: string | null | undefined) {
  return useQuery({ queryKey: networkKeys.similar('creator', handle ?? ''), queryFn: () => networkApi.similarCreators(handle as string), enabled: !!handle });
}

export function useSimilarPages(slug: string | null | undefined) {
  return useQuery({ queryKey: networkKeys.similar('page', slug ?? ''), queryFn: () => networkApi.similarPages(slug as string), enabled: !!slug });
}

export function useNetworkSuggestions(enabled = true) {
  return useQuery({ queryKey: networkKeys.suggestions, queryFn: () => networkApi.suggestions(8), enabled });
}

export function useStoriesStrip() {
  return useQuery({ queryKey: networkKeys.strip, queryFn: () => storiesApi.strip(), staleTime: 30_000 });
}

export function useAuthorStories(kind: StoryAuthorKind, key: string | null | undefined) {
  return useQuery({ queryKey: networkKeys.author(kind, key ?? ''), queryFn: () => storiesApi.byAuthor(kind, key as string), enabled: !!key });
}

export function useMyStories(enabled = true, pageId?: string) {
  return useQuery({ queryKey: networkKeys.mine(pageId), queryFn: () => storiesApi.mine(pageId), enabled });
}

export function useHighlights(kind: StoryAuthorKind, key: string | null | undefined) {
  return useQuery({ queryKey: networkKeys.highlights(kind, key ?? ''), queryFn: () => storiesApi.highlights(kind, key as string), enabled: !!key });
}

export function useStoryViewers(storyId: string | null) {
  return useQuery({ queryKey: networkKeys.viewers(storyId ?? ''), queryFn: () => storiesApi.viewers(storyId as string, { limit: 50 }), enabled: !!storyId });
}

export function useMarkStorySeen() {
  return useMutation({ mutationFn: (storyId: string) => storiesApi.view(storyId) });
}

export function useCreateStory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: StoryInput) => storiesApi.create(body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['stories'] }),
  });
}

export function useDeleteStory() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (storyId: string) => storiesApi.remove(storyId), onSuccess: () => void qc.invalidateQueries({ queryKey: ['stories'] }) });
}

export function useCreateHighlight() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; storyIds: string[]; pageId?: string }) => storiesApi.createHighlight(body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['stories', 'highlights'] }),
  });
}

export function useDeleteHighlight() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => storiesApi.deleteHighlight(id), onSuccess: () => void qc.invalidateQueries({ queryKey: ['stories', 'highlights'] }) });
}

export function useTrending(kind: TrendingKind = 'all', limit = 10) {
  return useQuery({ queryKey: networkKeys.trending(kind, limit), queryFn: () => trendingApi.list(kind, limit), staleTime: 5 * 60_000 });
}

export function useTrendingCities() {
  return useQuery({ queryKey: networkKeys.cities, queryFn: () => trendingApi.cities(), staleTime: 5 * 60_000 });
}

export function useCityLeaderboard(city: string | null | undefined) {
  return useQuery({ queryKey: networkKeys.city(city ?? ''), queryFn: () => trendingApi.city(city as string), enabled: !!city });
}
