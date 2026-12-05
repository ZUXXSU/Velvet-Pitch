import { z } from 'zod';

export const AGENCY_PERMISSION_OPTIONS = [
  'brand.read',
  'campaign.read',
  'campaign.create',
  'campaign.update',
  'campaign.publish',
  'campaign_request.manage',
  'application.read',
  'application.decide',
  'creator.read',
  'report.read',
  'billing.read',
  'invoice.read',
] as const;

export const templatesQuerySchema = z.object({
  scope: z.enum(['mine', 'starter']).default('mine'),
  category: z.string().trim().max(60).optional(),
});
export type TemplatesQuery = z.infer<typeof templatesQuerySchema>;

export const createTemplateBodySchema = z.object({
  campaignId: z.uuid(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional(),
});
export type CreateTemplateBody = z.infer<typeof createTemplateBodySchema>;

export const useTemplateBodySchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  deadline: z.iso.date().optional(),
});
export type UseTemplateBody = z.infer<typeof useTemplateBodySchema>;

export const roiQuerySchema = z.object({ range: z.enum(['30d', '90d', '12m']).default('30d') });
export type RoiQuery = z.infer<typeof roiQuerySchema>;

export const roiExportBodySchema = z.object({
  format: z.enum(['csv', 'pdf']),
  campaignId: z.uuid().optional(),
  range: z.enum(['30d', '90d', '12m']).default('30d'),
});
export type RoiExportBody = z.infer<typeof roiExportBodySchema>;

const permissionsSchema = z.array(z.enum(AGENCY_PERMISSION_OPTIONS)).min(1).max(AGENCY_PERMISSION_OPTIONS.length);

export const agencyInviteBodySchema = z.object({
  email: z.email().max(200),
  agencyName: z.string().trim().min(2).max(80),
  role: z.enum(['campaign_manager', 'analyst']),
  permissions: permissionsSchema,
});
export type AgencyInviteBody = z.infer<typeof agencyInviteBodySchema>;

export const agencyGrantPatchSchema = z.object({ permissions: permissionsSchema });
export type AgencyGrantPatch = z.infer<typeof agencyGrantPatchSchema>;
