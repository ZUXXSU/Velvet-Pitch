import { z } from 'zod';

export const BIO_THEMES = ['velvet', 'noir', 'rose_gold', 'aurora', 'pearl'] as const;
export const FREE_THEME = 'velvet';

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https?:\/\/[^\s]+$/i.test(v), 'Must be an http(s) URL');

export const calendarRangeSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const calendarCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  notes: z.string().trim().max(1000).optional(),
  kind: z.enum(['planned_post', 'reminder']).default('planned_post'),
  platform: z.string().trim().max(40).optional(),
  startsAt: z.coerce.date(),
  allDay: z.boolean().optional(),
  remindMinutesBefore: z.number().int().min(0).max(10080).nullable().optional(),
});

export const calendarUpdateSchema = calendarCreateSchema.partial().extend({ done: z.boolean().optional() });

export const earningsQuerySchema = z.object({
  fy: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  format: z.enum(['csv', 'pdf']).optional(),
});

export const bioLinkCreateSchema = z.object({ title: z.string().trim().min(1).max(80), url: httpUrl });
export const bioLinkUpdateSchema = z.object({ title: z.string().trim().min(1).max(80).optional(), url: httpUrl.optional(), active: z.boolean().optional() });
export const bioOrderSchema = z.object({ ids: z.array(z.uuid()).max(50) });
export const bioThemeSchema = z.object({ theme: z.enum(BIO_THEMES) });
export const bioAnalyticsSchema = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });
export const flairQuerySchema = z.object({
  ids: z
    .string()
    .default('')
    .transform((s) => [...new Set(s.split(',').map((x) => x.trim()).filter((x) => /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 100)),
});

export type CalendarCreateInput = z.infer<typeof calendarCreateSchema>;
export type CalendarUpdateInput = z.infer<typeof calendarUpdateSchema>;
