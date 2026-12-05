import { z } from 'zod';

export const LOCALES = ['en', 'hi', 'mr', 'ta', 'te', 'bn'] as const;

export const localeBodySchema = z.object({ locale: z.enum(LOCALES) });
export type LocaleBody = z.infer<typeof localeBodySchema>;

export const clientErrorBodySchema = z.object({
  platform: z.enum(['flutter', 'web']),
  message: z.string().min(1).max(2000),
  stack: z.string().max(16000).optional(),
  url: z.string().max(1000).optional(),
  release: z.string().max(100).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});
export type ClientErrorBody = z.infer<typeof clientErrorBodySchema>;

export const clientErrorQuerySchema = z.object({
  platform: z.enum(['flutter', 'web']).optional(),
  q: z.string().max(200).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ClientErrorQuery = z.infer<typeof clientErrorQuerySchema>;
