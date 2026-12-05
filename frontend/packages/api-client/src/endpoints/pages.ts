import { http } from '../http';
import type {
  BrandPage,
  BrandPageInput,
  BrandPageManaged,
  CursorList,
  FeedItem,
  FeedQuery,
  PageRole,
  SearchResults,
  SearchType,
  Session,
} from '../types';

const id = (v: string) => encodeURIComponent(v);

export const feedApi = {
  list: (q: FeedQuery & { cursor?: string | null } = {}) => http.get<CursorList<FeedItem>>('/feed', { ...q }),
  saved: (q: { cursor?: string | null; limit?: number } = {}) => http.get<CursorList<FeedItem>>('/feed/saved', { ...q }),
  save: (campaignId: string) => http.post<{ saved: true }>(`/feed/${id(campaignId)}/save`),
  unsave: (campaignId: string) => http.del<{ saved: false }>(`/feed/${id(campaignId)}/save`),
};

export const searchApi = {
  search: (q: string, type: SearchType = 'all', limit = 10) => http.get<SearchResults>('/search', { q, type, limit }),
};

export const pagesApi = {
  page: (slug: string) => http.get<BrandPage>(`/pages/${id(slug)}`),
  campaigns: (slug: string, q: { cursor?: string | null; limit?: number } = {}) =>
    http.get<CursorList<FeedItem>>(`/pages/${id(slug)}/campaigns`, { ...q }),
  follow: (slug: string) => http.post<{ following: true; followersCount: number }>(`/pages/${id(slug)}/follow`),
  unfollow: (slug: string) => http.del<{ following: false; followersCount: number }>(`/pages/${id(slug)}/follow`),
};

export const brandPagesApi = {
  list: () => http.get<{ data: BrandPageManaged[] }>('/brand/pages'),
  get: (pageId: string) => http.get<BrandPageManaged>(`/brand/pages/${id(pageId)}`),
  create: (body: BrandPageInput) => http.post<BrandPageManaged>('/brand/pages', body),
  update: (pageId: string, body: Partial<BrandPageInput>) => http.patch<BrandPageManaged>(`/brand/pages/${id(pageId)}`, body),
  linkAccount: (pageId: string, body: { brandId: string; role: PageRole }) =>
    http.post<BrandPageManaged>(`/brand/pages/${id(pageId)}/accounts`, body),
  unlinkAccount: (pageId: string, brandId: string) => http.del<BrandPageManaged>(`/brand/pages/${id(pageId)}/accounts/${id(brandId)}`),
};

export const sessionApi = {
  session: () => http.get<Session>('/me/session'),
  switchBrand: (brandId: string) => http.post<unknown>('/auth/switch-brand', { brandId }),
};
