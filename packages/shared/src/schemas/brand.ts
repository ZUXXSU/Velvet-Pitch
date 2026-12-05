import { z } from 'zod';
import { BRAND_ROLES, EXPORT_FORMATS, EXPORT_SCOPES, REPORT_RANGES } from '../enums.js';
import { brandSummarySchema } from './campaign.js';
import { emailSchema, indianMobileSchema, isoDateTimeSchema, urlSchema, uuidSchema } from './common.js';

export const brandProfileSchema = brandSummarySchema.extend({
  legalName: z.string().nullish(),
  gstin: z.string().nullish(),
  state: z.string().nullish(),
  website: z.string().nullish(),
  about: z.string().nullish(),
  handles: z.array(z.string()),
  status: z.enum(['pending', 'active', 'suspended', 'deleted']),
  billingEmail: z.string().nullish(),
  createdAt: isoDateTimeSchema,
  campaignsCount: z.number().int().nonnegative().optional(),
});
export type BrandProfile = z.infer<typeof brandProfileSchema>;

export const brandProfileUpdateBodySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    legalName: z.string().trim().min(2).max(200).nullable(),
    category: z.string().min(1).max(40),
    city: z.string().trim().max(80).nullable(),
    state: z.string().trim().max(80).nullable(),
    website: urlSchema.nullable(),
    about: z.string().trim().max(2000).nullable(),
    handles: z.array(z.string().trim().regex(/^@?[A-Za-z0-9._]{1,30}$/)).max(10),
    logoKey: z.string().min(1).max(512).nullable(),
    coverKey: z.string().min(1).max(512).nullable(),
    billingEmail: emailSchema.nullable(),
  })
  .partial();
export type BrandProfileUpdateBody = z.infer<typeof brandProfileUpdateBodySchema>;

export const teamMemberSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  name: z.string(),
  email: z.string(),
  role: z.enum(BRAND_ROLES),
  avatarUrl: z.string().nullish(),
  lastActiveAt: isoDateTimeSchema.nullish(),
});
export type TeamMember = z.infer<typeof teamMemberSchema>;

export const teamInviteSchema = z.object({
  id: uuidSchema,
  email: z.string(),
  role: z.enum(BRAND_ROLES),
  sentAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
});
export type TeamInvite = z.infer<typeof teamInviteSchema>;

export const teamSchema = z.object({
  members: z.array(teamMemberSchema),
  invites: z.array(teamInviteSchema),
});
export type Team = z.infer<typeof teamSchema>;

export const teamInvitesBodySchema = z
  .array(z.object({ email: emailSchema, role: z.enum(BRAND_ROLES) }))
  .min(1)
  .max(20)
  .refine((items) => new Set(items.map((i) => i.email)).size === items.length, 'Duplicate email in invite list');
export type TeamInvitesBody = z.infer<typeof teamInvitesBodySchema>;

export const teamMemberUpdateBodySchema = z.object({ role: z.enum(BRAND_ROLES) });
export type TeamMemberUpdateBody = z.infer<typeof teamMemberUpdateBodySchema>;

export const inviteAcceptBodySchema = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().min(2).max(80).optional(),
  password: z.string().min(8).max(128).optional(),
  phone: indianMobileSchema.optional(),
});
export type InviteAcceptBody = z.infer<typeof inviteAcceptBodySchema>;

export const brandSettingsSchema = z.object({
  notifications: z.object({
    email: z.boolean(),
    push: z.boolean(),
    newApplicants: z.boolean(),
    weeklyReport: z.boolean(),
    invoices: z.boolean(),
  }),
  defaultDelegation: z.object({
    delegateToVelvet: z.boolean(),
    autoApprove: z.boolean(),
  }),
  timezone: z.string().default('Asia/Kolkata'),
  twoStepApprovals: z.boolean().default(false),
});
export type BrandSettings = z.infer<typeof brandSettingsSchema>;

export const brandSettingsUpdateBodySchema = brandSettingsSchema
  .extend({
    notifications: brandSettingsSchema.shape.notifications.partial(),
    defaultDelegation: brandSettingsSchema.shape.defaultDelegation.partial(),
  })
  .partial();
export type BrandSettingsUpdateBody = z.infer<typeof brandSettingsUpdateBodySchema>;

export const blockCreatorBodySchema = z.object({
  creatorId: uuidSchema,
  reason: z.string().trim().max(500).optional(),
});
export type BlockCreatorBody = z.infer<typeof blockCreatorBodySchema>;

export const blockedCreatorSchema = z.object({
  creatorId: uuidSchema,
  name: z.string(),
  handle: z.string(),
  avatarUrl: z.string().nullish(),
  reason: z.string().nullish(),
  blockedAt: isoDateTimeSchema,
});
export type BlockedCreator = z.infer<typeof blockedCreatorSchema>;

export const exportBodySchema = z.object({
  scope: z.enum(EXPORT_SCOPES),
  format: z.enum(EXPORT_FORMATS),
  range: z.enum(REPORT_RANGES).optional(),
  fields: z.array(z.string().regex(/^[A-Za-z][A-Za-z0-9_.]*$/)).min(1).max(60),
  filters: z.record(z.string(), z.unknown()).optional(),
});
export type ExportBody = z.infer<typeof exportBodySchema>;
