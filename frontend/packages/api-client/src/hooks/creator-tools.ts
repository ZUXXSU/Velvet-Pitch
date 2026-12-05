'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { creatorToolsApi, type CalendarEntryInput } from '../endpoints/creator-tools';

const K = ['creator-tools'] as const;

export function useMediaKit() {
  return useQuery({ queryKey: [...K, 'media-kit'], queryFn: creatorToolsApi.mediaKit });
}
export function useRegenerateMediaKit() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: creatorToolsApi.regenerateMediaKit, onSuccess: (d) => qc.setQueryData([...K, 'media-kit'], d) });
}
export function usePublicMediaKit(token: string | null | undefined) {
  return useQuery({ queryKey: [...K, 'public-mk', token], queryFn: () => creatorToolsApi.publicMediaKit(token as string), enabled: !!token, retry: false });
}
export function useCalendar(from: string, to: string) {
  return useQuery({ queryKey: [...K, 'calendar', from, to], queryFn: () => creatorToolsApi.calendar(from, to) });
}
export function useCalendarMutations() {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: [...K, 'calendar'] });
  return {
    create: useMutation({ mutationFn: (b: CalendarEntryInput) => creatorToolsApi.createEntry(b), onSuccess: done }),
    update: useMutation({ mutationFn: ({ id, ...b }: CalendarEntryInput & { id: string }) => creatorToolsApi.updateEntry(id, b), onSuccess: done }),
    remove: useMutation({ mutationFn: (id: string) => creatorToolsApi.deleteEntry(id), onSuccess: done }),
  };
}
export function useCalendarFeed() {
  return useQuery({ queryKey: [...K, 'feed'], queryFn: creatorToolsApi.calendarFeed });
}
export function useRotateCalendarFeed() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: creatorToolsApi.rotateFeed, onSuccess: (d) => qc.setQueryData([...K, 'feed'], d) });
}
export function useEarnings(fy?: string) {
  return useQuery({ queryKey: [...K, 'earnings', fy ?? ''], queryFn: () => creatorToolsApi.earnings(fy) });
}
export function useBioSettings() {
  return useQuery({ queryKey: [...K, 'bio'], queryFn: creatorToolsApi.bio });
}
export function useBioMutations() {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: [...K, 'bio'] });
  return {
    add: useMutation({ mutationFn: creatorToolsApi.addLink, onSuccess: done }),
    update: useMutation({ mutationFn: ({ id, ...b }: { id: string; title?: string; url?: string; active?: boolean }) => creatorToolsApi.updateLink(id, b), onSuccess: done }),
    remove: useMutation({ mutationFn: creatorToolsApi.deleteLink, onSuccess: done }),
    reorder: useMutation({ mutationFn: creatorToolsApi.reorderLinks, onSuccess: done }),
    theme: useMutation({ mutationFn: creatorToolsApi.setTheme, onSuccess: done }),
  };
}
export function useBioAnalytics(days = 30) {
  return useQuery({ queryKey: [...K, 'bio-analytics', days], queryFn: () => creatorToolsApi.bioAnalytics(days) });
}
export function usePublicBio(handle: string | null | undefined) {
  return useQuery({ queryKey: [...K, 'public-bio', handle], queryFn: () => creatorToolsApi.publicBio(handle as string), enabled: !!handle, retry: false });
}
export function useFlair(ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter((x): x is string => !!x))].sort().slice(0, 100);
  return useQuery({ queryKey: [...K, 'flair', list.join(',')], queryFn: async () => (await creatorToolsApi.flair(list)).items, enabled: list.length > 0, staleTime: 300_000 });
}
