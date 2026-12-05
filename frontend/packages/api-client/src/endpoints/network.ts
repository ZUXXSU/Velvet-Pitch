import { http } from '../http';
import type {
  CreatorNetwork,
  CursorList,
  Highlight,
  NetworkActor,
  NetworkSuggestions,
  Story,
  StoryAuthorKind,
  StoryInput,
  StoryRing,
  TrendingKind,
  TrendingResult,
  CityLeaderboard,
} from '../types';

const id = (v: string) => encodeURIComponent(v);

export const networkApi = {
  follow: (handle: string) => http.post<{ following: true; followersCount: number }>(`/creators/${id(handle)}/follow`),
  unfollow: (handle: string) => http.del<{ following: false; followersCount: number }>(`/creators/${id(handle)}/follow`),
  summary: (handle: string) => http.get<CreatorNetwork>(`/creators/public/${id(handle)}/network`),
  followers: (handle: string, q: { cursor?: string | null; limit?: number } = {}) =>
    http.get<CursorList<NetworkActor>>(`/creators/public/${id(handle)}/followers`, { ...q }),
  following: (handle: string, q: { cursor?: string | null; limit?: number } = {}) =>
    http.get<CursorList<NetworkActor>>(`/creators/public/${id(handle)}/following`, { ...q }),
  similarCreators: (handle: string, limit = 8) => http.get<{ data: NetworkActor[] }>(`/creators/public/${id(handle)}/similar`, { limit }),
  similarPages: (slug: string, limit = 8) => http.get<{ data: NetworkActor[] }>(`/pages/${id(slug)}/similar`, { limit }),
  suggestions: (limit = 8) => http.get<NetworkSuggestions>('/network/suggestions', { limit }),
};

export const storiesApi = {
  strip: () => http.get<{ data: StoryRing[] }>('/stories/strip'),
  byAuthor: (kind: StoryAuthorKind, key: string) => http.get<{ data: Story[] }>(`/stories/author/${kind}/${id(key)}`),
  mine: (pageId?: string) => http.get<{ data: Story[] }>('/stories/mine', pageId ? { pageId } : {}),
  create: (body: StoryInput) => http.post<Story>('/stories', body),
  remove: (storyId: string) => http.del<{ deleted: true }>(`/stories/${id(storyId)}`),
  view: (storyId: string) => http.post<{ seen: true }>(`/stories/${id(storyId)}/view`),
  viewers: (storyId: string, q: { cursor?: string | null; limit?: number } = {}) =>
    http.get<CursorList<NetworkActor> & { count: number }>(`/stories/${id(storyId)}/viewers`, { ...q }),
  highlights: (kind: StoryAuthorKind, key: string) => http.get<{ data: Highlight[] }>(`/highlights/${kind}/${id(key)}`),
  createHighlight: (body: { title: string; storyIds: string[]; pageId?: string }) => http.post<Highlight>('/highlights', body),
  updateHighlight: (highlightId: string, body: { title?: string; storyIds?: string[] }) => http.patch<Highlight>(`/highlights/${id(highlightId)}`, body),
  deleteHighlight: (highlightId: string) => http.del<{ deleted: true }>(`/highlights/${id(highlightId)}`),
};

export const trendingApi = {
  list: (kind: TrendingKind = 'all', limit = 10) => http.get<TrendingResult>('/trending', { kind, limit }),
  cities: () => http.get<{ data: Array<{ city: string; creators: number }> }>('/trending/cities'),
  city: (city: string, limit = 20) => http.get<CityLeaderboard>(`/trending/city/${id(city)}`, { limit }),
};
