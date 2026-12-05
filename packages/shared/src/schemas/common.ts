import { z } from 'zod';
import {
  BRAND_ROLES,
  CREATOR_TIERS,
  DEVICE_PLATFORMS,
  JOB_STATUSES,
  NOTIFICATION_TYPES,
  ONBOARDING_STAGES,
  UPLOAD_PURPOSES,
  USER_KINDS,
} from '../enums.js';

export const uuidSchema = z.uuid();
export const isoDateTimeSchema = z.iso.datetime({ offset: true });
export const isoDateSchema = z.iso.date();
export const paiseSchema = z.number().int().nonnegative();
export const signedPaiseSchema = z.number().int();
export const urlSchema = z.url({ protocol: /^https?$/ });
export const indianMobileSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, ''))
  .pipe(z.string().regex(/^(?:\+?91|0)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number'))
  .transform((v) => `+91${v.slice(-10)}`);
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter a valid email address' }))
  .refine((v) => v.length <= 254, 'Email too long');
export const gstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN');
export const panSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Enter a valid PAN');
export const ifscSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC');
export const passwordSchema = z.string().min(8, 'At least 8 characters').max(128);
export const instagramHandleSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '').toLowerCase())
  .pipe(z.string().regex(/^[a-z0-9._]{1,30}$/, 'Enter a valid Instagram username'));
export const youtubeHandleSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/^https?:\/\/(www\.)?youtube\.com\//i, '').replace(/^@/, ''))
  .pipe(z.string().min(1).max(100));

export const PAGE_SIZE_DEFAULT = 20;
export const PAGE_SIZE_MAX = 100;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
  sort: z
    .string()
    .regex(/^-?[A-Za-z][A-Za-z0-9_.]*$/)
    .optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const pageMetaSchema = z.object({
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type PageMeta = z.infer<typeof pageMetaSchema>;

export function paginatedSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), meta: pageMetaSchema });
}
export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;

export const ErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL: 'INTERNAL',
  INSUFFICIENT_CREDITS: 'INSUFFICIENT_CREDITS',
  ALREADY_APPLIED: 'ALREADY_APPLIED',
  ALREADY_REGISTERED: 'ALREADY_REGISTERED',
  INVALID_OTP: 'INVALID_OTP',
  OTP_DELIVERY_FAILED: 'OTP_DELIVERY_FAILED',
  OTP_EXPIRED: 'OTP_EXPIRED',
  OTP_ATTEMPTS_EXCEEDED: 'OTP_ATTEMPTS_EXCEEDED',
  OTP_SEND_LIMIT: 'OTP_SEND_LIMIT',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_NOT_FOUND: 'ACCOUNT_NOT_FOUND',
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
  MFA_REQUIRED: 'MFA_REQUIRED',
  INVALID_MFA: 'INVALID_MFA',
  STEP_UP_REQUIRED: 'STEP_UP_REQUIRED',
  REFRESH_INVALID: 'REFRESH_INVALID',
  REFRESH_REUSED: 'REFRESH_REUSED',
  CSRF_FAILED: 'CSRF_FAILED',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  UPLOAD_INVALID: 'UPLOAD_INVALID',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  CONTACT_DETECTED: 'CONTACT_DETECTED',
  WEBHOOK_SIGNATURE_INVALID: 'WEBHOOK_SIGNATURE_INVALID',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const idParamSchema = z.object({ id: uuidSchema });

export const okSchema = z.object({ ok: z.literal(true) });

export const meSchema = z.object({
  id: uuidSchema,
  kind: z.enum(USER_KINDS),
  name: z.string(),
  avatarUrl: z.string().nullish(),
  creatorId: uuidSchema.nullish(),
  brandId: uuidSchema.nullish(),
  brandRole: z.enum(BRAND_ROLES).nullish(),
  adminRoles: z.array(z.string()),
  permissions: z.array(z.string()),
  onboardingStage: z.enum(ONBOARDING_STAGES).nullish(),
});
export type Me = z.infer<typeof meSchema>;

export const lookupsSchema = z.object({
  categories: z.array(z.object({ key: z.string(), label: z.string(), emoji: z.string() })),
  tiers: z.array(
    z.object({
      key: z.enum(CREATOR_TIERS),
      label: z.string(),
      minFollowers: z.number().int(),
      maxFollowers: z.number().int().nullish(),
    }),
  ),
  languages: z.array(z.object({ code: z.string(), label: z.string() })),
  cities: z.array(z.object({ id: uuidSchema, name: z.string(), state: z.string(), tier: z.number().int() })),
});
export type Lookups = z.infer<typeof lookupsSchema>;

export const notificationSchema = z.object({
  id: uuidSchema,
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string(),
  body: z.string(),
  deepLink: z.string().nullish(),
  read: z.boolean(),
  at: isoDateTimeSchema,
});
export type Notification = z.infer<typeof notificationSchema>;

export const notificationsQuerySchema = paginationQuerySchema.extend({
  unread: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

export const presignBodySchema = z.object({
  purpose: z.enum(UPLOAD_PURPOSES),
  contentType: z.string().min(3).max(100),
  sizeBytes: z.number().int().positive(),
  fileName: z.string().max(200).optional(),
});
export type PresignBody = z.infer<typeof presignBodySchema>;

export const presignResponseSchema = z.object({
  uploadUrl: z.string(),
  method: z.enum(['PUT', 'POST']),
  headers: z.record(z.string(), z.string()),
  key: z.string(),
  expiresAt: isoDateTimeSchema,
});
export type PresignResponse = z.infer<typeof presignResponseSchema>;

export const jobSchema = z.object({
  id: uuidSchema,
  status: z.enum(JOB_STATUSES),
  resultUrl: z.string().nullish(),
  error: z.string().nullish(),
});
export type Job = z.infer<typeof jobSchema>;

export const jobCreatedSchema = z.object({ jobId: uuidSchema });
export type JobCreated = z.infer<typeof jobCreatedSchema>;

export const deviceRegisterBodySchema = z.object({
  token: z.string().min(10).max(4096),
  platform: z.enum(DEVICE_PLATFORMS),
});
export type DeviceRegisterBody = z.infer<typeof deviceRegisterBodySchema>;
