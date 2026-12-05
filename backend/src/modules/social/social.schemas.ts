import { z } from 'zod';

export const REACTION_TYPES = ['like', 'heart', 'fire', 'heart_eyes', 'clap', 'laugh'] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];

const limit = (def: number, max = 50) => z.coerce.number().int().min(1).max(max).default(def);
const mediaKeys = z.array(z.string().min(1).max(512)).max(10);

export const postListQuerySchema = z.object({
  page: z.string().trim().toLowerCase().min(1).max(60).optional(),
  creator: z.string().trim().min(1).max(80).optional(),
  cursor: z.string().uuid().optional(),
  limit: limit(20),
});
export type PostListQuery = z.infer<typeof postListQuerySchema>;

export const cursorSchema = z.object({ cursor: z.string().uuid().optional(), limit: limit(20) });
export type SocialCursor = z.infer<typeof cursorSchema>;

export const postCreateSchema = z
  .object({
    asPageId: z.string().uuid().optional(),
    text: z.string().trim().max(3000).default(''),
    mediaKeys: mediaKeys.default([]),
    campaignId: z.string().uuid().optional(),
  })
  .refine((b) => b.text.length > 0 || b.mediaKeys.length > 0, { message: 'Add text or media', path: ['text'] });
export type PostCreateBody = z.infer<typeof postCreateSchema>;

export const postUpdateSchema = z.object({
  text: z.string().trim().max(3000).optional(),
  mediaKeys: mediaKeys.optional(),
  campaignId: z.string().uuid().nullable().optional(),
});
export type PostUpdateBody = z.infer<typeof postUpdateSchema>;

export const reactionSchema = z.object({ type: z.enum(REACTION_TYPES) });
export type ReactionBody = z.infer<typeof reactionSchema>;

export const commentCreateSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  parentId: z.string().uuid().optional(),
  asPageId: z.string().uuid().optional(),
});
export type CommentCreateBody = z.infer<typeof commentCreateSchema>;

export const mentionQuerySchema = z.object({ q: z.preprocess((v) => (typeof v === 'string' ? v.trim().replace(/^@+/, '') : v), z.string().min(1).max(60)), limit: limit(6, 10) });
export type MentionQuery = z.infer<typeof mentionQuerySchema>;
