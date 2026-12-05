import { z } from 'zod';
import { DSR_STATUSES, DSR_TYPES } from '../enums.js';
import { isoDateTimeSchema, paginationQuerySchema, uuidSchema } from './common.js';

export const consentPurposeSchema = z.object({
  key: z.string(),
  label: z.string(),
  description: z.string(),
  legalBasis: z.enum(['consent', 'contract', 'legal_obligation', 'legitimate_use']),
  required: z.boolean(),
  granted: z.boolean(),
  grantedAt: isoDateTimeSchema.nullish(),
});
export type ConsentPurpose = z.infer<typeof consentPurposeSchema>;

export const privacyNoticePurposeSchema = consentPurposeSchema.omit({ granted: true, grantedAt: true });
export type PrivacyNoticePurpose = z.infer<typeof privacyNoticePurposeSchema>;

export const privacyNoticeSchema = z.object({
  id: uuidSchema,
  version: z.string(),
  locale: z.string(),
  title: z.string().nullish(),
  bodyMd: z.string(),
  publishedAt: isoDateTimeSchema.nullish(),
  availableLocales: z.array(z.string()),
  purposes: z.array(privacyNoticePurposeSchema),
  noticeUrl: z.string(),
  grievanceOfficer: z.object({ name: z.string(), email: z.string(), address: z.string().nullish() }),
});
export type PrivacyNotice = z.infer<typeof privacyNoticeSchema>;

export const privacyNoticeQuerySchema = z.object({
  locale: z.string().min(2).max(10).default('en'),
});
export type PrivacyNoticeQuery = z.infer<typeof privacyNoticeQuerySchema>;

export const consentsBodySchema = z.object({
  purposeKeys: z.array(z.string().trim().min(2).max(64)).min(1).max(20),
  noticeVersion: z.string().trim().max(20).optional(),
  channel: z.enum(['app', 'web']).optional(),
});
export type ConsentsBody = z.infer<typeof consentsBodySchema>;

export const consentPurposeKeyParamSchema = z.object({ purposeKey: z.string().min(2).max(60) });
export type ConsentPurposeKeyParam = z.infer<typeof consentPurposeKeyParamSchema>;

export const privacyRequestBodySchema = z.object({
  type: z.enum(DSR_TYPES),
  details: z.string().trim().min(5).max(5000),
});
export type PrivacyRequestBody = z.infer<typeof privacyRequestBodySchema>;

export const privacyRequestSchema = z.object({
  id: uuidSchema,
  type: z.enum(DSR_TYPES),
  status: z.enum(DSR_STATUSES),
  details: z.string(),
  dueAt: isoDateTimeSchema,
  createdAt: isoDateTimeSchema,
  completedAt: isoDateTimeSchema.nullish(),
  resolution: z.string().nullish(),
  resultUrl: z.string().nullish(),
});
export type PrivacyRequest = z.infer<typeof privacyRequestSchema>;

export const dsrSchema = privacyRequestSchema.extend({
  userId: uuidSchema,
  userName: z.string(),
  userKind: z.enum(['creator', 'brand_member', 'admin']),
  handledById: uuidSchema.nullish(),
  overdue: z.boolean(),
});
export type Dsr = z.infer<typeof dsrSchema>;

export const adminDsrQuerySchema = paginationQuerySchema.extend({
  status: z.enum(DSR_STATUSES).optional(),
  type: z.enum(DSR_TYPES).optional(),
});
export type AdminDsrQuery = z.infer<typeof adminDsrQuerySchema>;

export const dsrCompleteBodySchema = z.object({
  resolution: z.string().trim().min(2).max(5000),
  status: z.enum(['completed', 'rejected']).default('completed'),
  resultKey: z.string().min(1).max(512).optional(),
});
export type DsrCompleteBody = z.infer<typeof dsrCompleteBodySchema>;
