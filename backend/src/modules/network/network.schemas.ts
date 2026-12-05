import { z } from 'zod';

const limit = (def: number) => z.coerce.number().int().min(1).max(50).default(def);

export const networkCursorSchema = z.object({ cursor: z.string().max(200).optional(), limit: limit(20) });
export type NetworkCursor = z.infer<typeof networkCursorSchema>;

export const limitQuerySchema = z.object({ limit: limit(8) });
export type LimitQuery = z.infer<typeof limitQuerySchema>;

export const storyCreateSchema = z.object({
  mediaKey: z.string().min(1).max(512),
  mediaType: z.enum(['image', 'video']),
  durationMs: z.coerce.number().int().min(1000).max(15000).optional(),
  caption: z.string().trim().max(200).optional(),
  link: z.object({ type: z.enum(['campaign', 'page']), id: z.uuid() }).optional(),
  pageId: z.uuid().optional(),
});
export type StoryCreateBody = z.infer<typeof storyCreateSchema>;

export const mineQuerySchema = z.object({ pageId: z.uuid().optional() });
export type MineQuery = z.infer<typeof mineQuerySchema>;

export const highlightCreateSchema = z.object({
  title: z.string().trim().min(1).max(30),
  storyIds: z.array(z.uuid()).min(1).max(50),
  pageId: z.uuid().optional(),
});
export type HighlightCreateBody = z.infer<typeof highlightCreateSchema>;

export const highlightUpdateSchema = z.object({
  title: z.string().trim().min(1).max(30).optional(),
  storyIds: z.array(z.uuid()).min(1).max(50).optional(),
});
export type HighlightUpdateBody = z.infer<typeof highlightUpdateSchema>;

export const trendingQuerySchema = z.object({
  kind: z.enum(['all', 'creators', 'brands', 'hashtags']).default('all'),
  limit: limit(10),
});
export type TrendingQuery = z.infer<typeof trendingQuerySchema>;

export const authorKindSchema = z.enum(['creator', 'page']);
export type AuthorKind = z.infer<typeof authorKindSchema>;
