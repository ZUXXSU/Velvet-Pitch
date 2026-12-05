import { z } from 'zod';

const uuid = z.string().uuid();
const boolish = z.preprocess((v) => {
  if (v === 'true' || v === '1' || v === true) return true;
  if (v === 'false' || v === '0' || v === false) return false;
  return undefined;
}, z.boolean().optional());

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().trim().max(64).optional(),
});

export const DSR_TYPES = ['access', 'correction', 'erasure', 'grievance'] as const;
export type DsrTypeInput = (typeof DSR_TYPES)[number];

export const noticeQuerySchema = z.object({ locale: z.enum(['en', 'hi']).optional() });
export type NoticeQuery = z.infer<typeof noticeQuerySchema>;

export const consentGrantSchema = z
  .object({
    purposeKeys: z.array(z.string().trim().min(2).max(64)).min(1).max(20),
    noticeVersion: z.string().trim().max(20).optional(),
    channel: z.enum(['app', 'web']).optional(),
  })
  .strict();
export type ConsentGrant = z.infer<typeof consentGrantSchema>;

export const dsrCreateSchema = z
  .object({
    type: z.enum(DSR_TYPES),
    details: z.string().trim().min(3).max(5000),
  })
  .strict();
export type DsrCreate = z.infer<typeof dsrCreateSchema>;

export const adminDsrQuerySchema = pageQuery.extend({
  status: z.enum(['open', 'in_progress', 'completed', 'rejected']).optional(),
  type: z.enum(DSR_TYPES).optional(),
  overdue: boolish,
  userId: uuid.optional(),
});
export type AdminDsrQuery = z.infer<typeof adminDsrQuerySchema>;

export const dsrCompleteSchema = z
  .object({
    resolution: z.string().trim().min(3).max(5000).optional(),
    reject: z.boolean().optional(),
    corrections: z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        city: z.string().trim().max(80).optional(),
        state: z.string().trim().max(80).optional(),
        dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .default({});
export type DsrComplete = z.infer<typeof dsrCompleteSchema>;

export const guardianConsentCreateSchema = z
  .object({
    guardianName: z.string().trim().min(2).max(120),
    relationship: z.enum(['mother', 'father', 'legal_guardian']),
    guardianEmail: z.string().trim().toLowerCase().email().max(254),
    guardianPhone: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{10,15}$/)
      .optional(),
    verificationMethod: z.enum(['digilocker_token', 'existing_user']),
    artefactRef: z.string().trim().max(200).optional(),
  })
  .strict();
export type GuardianConsentCreate = z.infer<typeof guardianConsentCreateSchema>;

export const guardianQuerySchema = pageQuery.extend({
  status: z.enum(['pending', 'verified', 'rejected', 'revoked']).default('pending'),
});
export type GuardianQuery = z.infer<typeof guardianQuerySchema>;

export const guardianDecisionSchema = z
  .object({
    artefactRef: z.string().trim().max(200).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict()
  .default({});
export type GuardianDecision = z.infer<typeof guardianDecisionSchema>;

export const INCIDENT_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export const INCIDENT_STATUSES = ['open', 'contained', 'notified', 'closed'] as const;

const isoDateTime = z.string().datetime({ offset: true });

export const incidentQuerySchema = pageQuery.extend({
  status: z.enum(INCIDENT_STATUSES).optional(),
  severity: z.enum(INCIDENT_SEVERITIES).optional(),
});
export type IncidentQuery = z.infer<typeof incidentQuerySchema>;

export const incidentCreateSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    summary: z.string().trim().min(3).max(10_000),
    severity: z.enum(INCIDENT_SEVERITIES),
    detectedAt: isoDateTime,
    scope: z.record(z.string(), z.unknown()).optional(),
    dataCategories: z.array(z.string().trim().min(2).max(60)).max(30).default([]),
    principalsAffected: z.number().int().nonnegative().optional(),
    affectedUserIds: z.array(uuid).max(100_000).default([]),
    consequences: z.string().trim().max(5000).optional(),
    mitigation: z.string().trim().max(5000).optional(),
    userActions: z.string().trim().max(5000).optional(),
  })
  .strict();
export type IncidentCreate = z.infer<typeof incidentCreateSchema>;

export const incidentPatchSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    summary: z.string().trim().min(3).max(10_000).optional(),
    severity: z.enum(INCIDENT_SEVERITIES).optional(),
    status: z.enum(INCIDENT_STATUSES).optional(),
    scope: z.record(z.string(), z.unknown()).nullable().optional(),
    dataCategories: z.array(z.string().trim().min(2).max(60)).max(30).optional(),
    principalsAffected: z.number().int().nonnegative().nullable().optional(),
    affectedUserIds: z.array(uuid).max(100_000).optional(),
    consequences: z.string().trim().max(5000).nullable().optional(),
    mitigation: z.string().trim().max(5000).nullable().optional(),
    userActions: z.string().trim().max(5000).nullable().optional(),
    certInReportedAt: isoDateTime.nullable().optional(),
    boardInitialAt: isoDateTime.nullable().optional(),
    boardReportedAt: isoDateTime.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type IncidentPatch = z.infer<typeof incidentPatchSchema>;
