import { http } from '../http';
import type { CursorList } from '../types';

export type ReactionType = 'like' | 'heart' | 'fire' | 'heart_eyes' | 'clap' | 'laugh';
export const REACTION_EMOJI: Record<ReactionType, string> = { like: '👍', heart: '❤️', fire: '🔥', heart_eyes: '😍', clap: '👏', laugh: '😂' };

export interface PostAuthor {
  type: 'page' | 'creator' | 'user';
  id: string;
  key: string;
  name: string;
  avatarUrl: string | null;
  avatarFallback: { initials: string; hue: number };
  verified: boolean;
}
export interface PostMedia {
  type: 'image' | 'video';
  url: string;
  key: string;
}
export interface Mention {
  type: 'page' | 'creator';
  id: string;
  key: string;
  name: string;
}
export interface PostCounts {
  reactions: number;
  comments: number;
  shares: number;
  byType: Record<ReactionType, number>;
}
export interface Post {
  id: string;
  author: PostAuthor;
  text: string;
  media: PostMedia[];
  campaign: { id: string; title: string; coverUrl: string | null } | null;
  mentions: Mention[];
  counts: PostCounts;
  viewer: { reaction: ReactionType | null; canEdit: boolean };
  createdAt: string;
  editedAt: string | null;
}
export interface PostComment {
  id: string;
  postId: string;
  parentId: string | null;
  author: PostAuthor;
  text: string;
  mentions: Mention[];
  repliesCount: number;
  replies?: PostComment[];
  viewer: { canDelete: boolean };
  createdAt: string;
}
export interface MentionSuggestion {
  type: 'page' | 'creator';
  id: string;
  key: string;
  name: string;
  avatarUrl: string | null;
  verified: boolean;
}
export interface PostInput {
  asPageId?: string;
  text?: string;
  mediaKeys?: string[];
  campaignId?: string | null;
}

const id = (v: string) => encodeURIComponent(v);
type Cursor = { cursor?: string | null; limit?: number };

export const postsApi = {
  feed: (q: Cursor = {}) => http.get<CursorList<Post>>('/posts/feed', { ...q }),
  list: (q: Cursor & { page?: string; creator?: string }) => http.get<CursorList<Post>>('/posts', { ...q }),
  get: (postId: string) => http.get<Post>(`/posts/${id(postId)}`),
  create: (body: PostInput) => http.post<Post>('/posts', body),
  update: (postId: string, body: PostInput) => http.patch<Post>(`/posts/${id(postId)}`, body),
  remove: (postId: string) => http.del<{ deleted: true }>(`/posts/${id(postId)}`),
  react: (postId: string, type: ReactionType) => http.put<{ reaction: ReactionType; counts: PostCounts }>(`/posts/${id(postId)}/reaction`, { type }),
  unreact: (postId: string) => http.del<{ reaction: null; counts: PostCounts }>(`/posts/${id(postId)}/reaction`),
  comments: (postId: string, q: Cursor = {}) => http.get<CursorList<PostComment>>(`/posts/${id(postId)}/comments`, { ...q }),
  replies: (commentId: string, q: Cursor = {}) => http.get<CursorList<PostComment>>(`/comments/${id(commentId)}/replies`, { ...q }),
  comment: (postId: string, body: { text: string; parentId?: string; asPageId?: string }) => http.post<PostComment>(`/posts/${id(postId)}/comments`, body),
  removeComment: (commentId: string) => http.del<{ deleted: true }>(`/comments/${id(commentId)}`),
  suggest: (q: string, limit = 6) => http.get<{ data: MentionSuggestion[] }>('/mentions/suggest', { q, limit }),
  share: (postId: string) => http.get<{ url: string; title: string; image: string | null }>(`/share/post/${id(postId)}`),
};
