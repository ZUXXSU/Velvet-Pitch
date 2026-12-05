import { z } from 'zod';

const page = { page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25) };

export const audienceAdminQuerySchema = z.object({ status: z.enum(['pending', 'cleared', 'confirmed', 'none', 'all']).default('pending'), ...page });
export type AudienceAdminQuery = z.infer<typeof audienceAdminQuerySchema>;

export const audienceReviewSchema = z.object({ decision: z.enum(['cleared', 'confirmed']), note: z.string().trim().max(500).optional() });
export type AudienceReviewBody = z.infer<typeof audienceReviewSchema>;

export const escrowFundSchema = z.object({ amountPaise: z.number().int().min(100).max(10_000_000_000).optional(), idempotencyKey: z.string().trim().min(8).max(80) });
export type EscrowFundBody = z.infer<typeof escrowFundSchema>;

export const escrowVerifySchema = z.object({ orderId: z.string().min(1).max(120), paymentId: z.string().max(120).optional(), signature: z.string().max(256).optional() });
export type EscrowVerifyBody = z.infer<typeof escrowVerifySchema>;

export const escrowDisputeSchema = z.object({ reason: z.string().trim().min(3).max(120), details: z.string().trim().max(2000).optional() });
export type EscrowDisputeBody = z.infer<typeof escrowDisputeSchema>;

export const escrowResolveSchema = z.object({ resolution: z.enum(['refund', 'release', 'split']), creatorSharePaise: z.number().int().min(0).optional(), note: z.string().trim().min(3).max(1000) });
export type EscrowResolveBody = z.infer<typeof escrowResolveSchema>;

export const escrowListQuerySchema = z.object({ campaignId: z.uuid().optional() });
export type EscrowListQuery = z.infer<typeof escrowListQuerySchema>;

export const escrowAdminQuerySchema = z.object({ status: z.enum(['awaiting_funding', 'funded', 'disputed', 'resolving', 'released', 'refunded', 'split', 'cancelled']).optional(), ...page });
export type EscrowAdminQuery = z.infer<typeof escrowAdminQuerySchema>;

export const brandVerificationSchema = z.object({
  gstin: z.string().trim().min(15).max(15),
  cin: z.string().trim().max(21).optional(),
  legalName: z.string().trim().min(2).max(160).optional(),
  documents: z.array(z.object({ type: z.enum(['gst_certificate', 'cin', 'trade']), key: z.string().min(1).max(400), name: z.string().trim().min(1).max(160) })).min(1).max(6),
});
export type BrandVerificationBody = z.infer<typeof brandVerificationSchema>;

export const gstinCheckSchema = z.object({ gstin: z.string().trim().max(20) });
export type GstinCheckBody = z.infer<typeof gstinCheckSchema>;

export const verificationAdminQuerySchema = z.object({ status: z.enum(['pending', 'auto_approved', 'approved', 'rejected']).optional(), ...page });
export type VerificationAdminQuery = z.infer<typeof verificationAdminQuerySchema>;

export const decisionSchema = z.object({ reason: z.string().trim().max(500).optional() });
export type DecisionBody = z.infer<typeof decisionSchema>;
