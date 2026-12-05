import { z } from 'zod';

export const PAGE_ROLES = ['owner', 'editor', 'analyst'] as const;
export type PageRoleKey = (typeof PAGE_ROLES)[number];

const handle = z.string().trim().min(1).max(200);

export const pageSocialsSchema = z
  .object({ instagram: handle, youtube: handle, x: handle, linkedin: handle, facebook: handle })
  .partial()
  .strict();
export type PageSocials = z.infer<typeof pageSocialsSchema>;

export const pageSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const pageCreateBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: pageSlugSchema.optional(),
  categoryKey: z.string().trim().min(1).max(60),
  bio: z.string().trim().max(1000).optional(),
  website: z.string().trim().url().max(300).optional(),
  socials: pageSocialsSchema.optional(),
  logoKey: z.string().min(1).max(512).optional(),
  coverKey: z.string().min(1).max(512).optional(),
});
export type PageCreateBody = z.infer<typeof pageCreateBodySchema>;

export const pageUpdateBodySchema = pageCreateBodySchema
  .extend({
    bio: z.string().trim().max(1000).nullable().optional(),
    website: z.string().trim().url().max(300).nullable().optional(),
    logoKey: z.string().min(1).max(512).nullable().optional(),
    coverKey: z.string().min(1).max(512).nullable().optional(),
  })
  .partial();
export type PageUpdateBody = z.infer<typeof pageUpdateBodySchema>;

export const pageAccountBodySchema = z.object({ brandId: z.uuid(), role: z.enum(PAGE_ROLES) });
export type PageAccountBody = z.infer<typeof pageAccountBodySchema>;

const limit = (def: number) => z.coerce.number().int().min(1).max(50).default(def);

export const feedQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: limit(20),
  q: z.string().trim().min(1).max(80).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  type: z.enum(['paid', 'barter']).optional(),
});
export type FeedQuery = z.infer<typeof feedQuerySchema>;

export const cursorQuerySchema = z.object({ cursor: z.string().max(200).optional(), limit: limit(20) });
export type CursorQuery = z.infer<typeof cursorQuerySchema>;

export const searchQuerySchema = z
  .object({
    q: z.string().trim().max(80).default(''),
    type: z.enum(['pages', 'campaigns', 'creators', 'all']).default('all'),
    limit: limit(10),
    category: z.string().trim().max(60).optional(),
    city: z.string().trim().max(80).optional(),
    minFollowers: z.coerce.number().int().min(0).optional(),
    maxFollowers: z.coerce.number().int().min(0).optional(),
    minEngagement: z.coerce.number().min(0).max(100).optional(),
    tier: z.string().trim().max(80).optional(),
    verified: z.enum(['true', 'false']).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    gender: z.enum(['female', 'male']).optional(),
    age: z.enum(['13-17', '18-24', '25-34', '35-44', '45+']).optional(),
    language: z.string().trim().max(10).optional(),
    sort: z.enum(['relevance', 'followers', 'engagement', 'price_low', 'price_high', 'trust']).default('relevance'),
  })
  .refine((v) => v.q.length > 0 || v.type === 'creators', { path: ['q'], message: 'Required' });
export type SearchQuery = z.infer<typeof searchQuerySchema>;
