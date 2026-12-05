import { z } from 'zod';
import { GSTIN_REGEX, IFSC_REGEX, PAN_REGEX } from '../domain/money-math.js';
import { CAPABILITIES } from '../providers/provider.types.js';

const uuid = z.string().uuid();
const paise = z.number().int().nonnegative().max(1_000_000_000_000);
const positivePaise = z.number().int().positive().max(1_000_000_000_000);
const storageKey = z
  .string()
  .min(3)
  .max(512)
  .regex(/^[A-Za-z0-9/_.\-]+$/, 'Invalid storage key')
  .refine((k) => !k.includes('..'), 'Invalid storage key');
const pageQuery = {
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  sort: z.string().max(40).optional(),
};

export const providerKeySchema = z.enum(['razorpay', 'cashfree', 'signzy', 'idfy']);
export const capabilitySchema = z.enum(CAPABILITIES);

export const integrationUpdateSchema = z
  .object({
    enabled: z.boolean(),
    primaryProvider: providerKeySchema,
    fallbackProvider: providerKeySchema.nullable().optional(),
    mode: z.enum(['test', 'live']),
    config: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  })
  .strict();
export type IntegrationUpdateInput = z.infer<typeof integrationUpdateSchema>;

export const paymentVerifySchema = z
  .object({
    provider: z.enum(['razorpay', 'cashfree']).optional(),
    orderId: z.string().min(1).max(64).optional(),
    paymentId: z.string().max(64).optional(),
    signature: z.string().max(256).optional(),
    razorpayOrderId: z.string().max(64).optional(),
    razorpayPaymentId: z.string().max(64).optional(),
    razorpaySignature: z.string().max(256).optional(),
  })
  .strict()
  .transform((v) => ({
    provider: v.provider ?? (v.razorpayOrderId ? ('razorpay' as const) : undefined),
    orderId: v.orderId ?? v.razorpayOrderId,
    paymentId: v.paymentId ?? v.razorpayPaymentId,
    signature: v.signature ?? v.razorpaySignature,
  }))
  .refine((v) => !!v.orderId, { message: 'orderId is required', path: ['orderId'] });
export type PaymentVerifyInput = z.infer<typeof paymentVerifySchema>;

export const invoiceListQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(['draft', 'pending', 'paid', 'void']).optional(),
  campaignId: uuid.optional(),
  brandId: uuid.optional(),
});
export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;

export const adminCreateInvoiceSchema = z.object({ campaignId: uuid, dueDays: z.number().int().min(0).max(90).optional(), notes: z.string().max(1000).optional() }).strict();

export const adminCreditNoteSchema = z
  .object({ amountPaise: positivePaise, reason: z.string().min(3).max(500), gstInclusive: z.boolean().optional() })
  .strict();

export const paymentLinkSchema = z
  .object({ invoiceId: uuid.optional(), amountPaise: positivePaise.optional(), description: z.string().max(500).optional(), expireInDays: z.number().int().min(1).max(180).optional() })
  .strict()
  .refine((v) => !!v.invoiceId || !!v.amountPaise, { message: 'invoiceId or amountPaise required' });

export const creatorInvoiceCreateSchema = z
  .object({
    brandName: z.string().min(1).max(200),
    campaignId: uuid.optional(),
    brandGstin: z.string().toUpperCase().regex(GSTIN_REGEX).optional(),
    brandAddress: z.string().max(500).optional(),
    items: z.array(z.object({ description: z.string().min(1).max(300), amountPaise: positivePaise, quantity: z.number().int().min(1).max(1000).optional() })).min(1).max(50),
    applyGst: z.boolean().optional(),
    issuedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    notes: z.string().max(1000).optional(),
    status: z.enum(['draft', 'pending', 'paid']).optional(),
  })
  .strict();
export type CreatorInvoiceCreateInput = z.infer<typeof creatorInvoiceCreateSchema>;

const ruleLimits = {
  minPaise: paise.nullable().optional(),
  maxPaise: paise.nullable().optional(),
  active: z.boolean().optional(),
};

export const feeRulesUpdateSchema = z
  .object({
    agencyPaid: z.object({ percentBps: z.number().int().min(1200).max(1400), ...ruleLimits }).strict().optional(),
    agencyBarter: z
      .object({
        mode: z.enum(['percent', 'flat']),
        percentBps: z.number().int().min(800).max(1500).optional(),
        flatPaise: positivePaise.optional(),
        minProductValuePaise: paise.optional(),
        ...ruleLimits,
      })
      .strict()
      .refine((v) => (v.mode === 'percent' ? v.percentBps !== undefined : v.flatPaise !== undefined), { message: 'percentBps (percent) or flatPaise (flat) required' })
      .optional(),
    creatorPayout: z.object({ percentBps: z.number().int().min(0).max(5000), ...ruleLimits }).strict().optional(),
    gst: z.object({ percentBps: z.number().int().min(0).max(2800), sac: z.string().regex(/^\d{6}$/).optional() }).strict().optional(),
    tds: z
      .object({
        section: z.string().min(2).max(16),
        percentBps: z.number().int().min(0).max(3000),
        inoperativeRateBps: z.number().int().min(0).max(3000),
        thresholdPaise: paise,
      })
      .strict()
      .optional(),
    brandId: uuid.optional(),
  })
  .strict();
export type FeeRulesUpdateInput = z.infer<typeof feeRulesUpdateSchema>;

export const payoutListQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(['queued', 'processing', 'paid', 'failed', 'reversed', 'on_hold']).optional(),
  creatorId: uuid.optional(),
  batchId: uuid.optional(),
});
export type PayoutListQuery = z.infer<typeof payoutListQuerySchema>;

export const batchCreateSchema = z
  .object({ payoutIds: z.array(uuid).min(1).max(500).optional(), dueBefore: z.string().datetime().optional(), note: z.string().max(500).optional() })
  .strict();
export const batchListQuerySchema = z.object({ ...pageQuery, status: z.enum(['draft', 'approved', 'processing', 'completed', 'partially_failed', 'failed', 'cancelled']).optional() });

export const applicationCompletedSchema = z
  .object({ applicationId: uuid, agreedRatePaise: positivePaise.optional(), liveAt: z.string().datetime().optional(), actorId: uuid.optional() })
  .strict();

export const discrepancyCreateSchema = z
  .object({
    applicationId: uuid,
    note: z.string().min(3).max(2000),
    creatorRatePaise: paise.optional(),
    declaredRatePaise: paise.optional(),
  })
  .strict();
export const discrepancyResolveSchema = z
  .object({ creatorRatePaise: paise, declaredRatePaise: positivePaise, note: z.string().max(2000).optional() })
  .strict()
  .refine((v) => v.declaredRatePaise > v.creatorRatePaise, { message: 'declaredRatePaise must exceed creatorRatePaise', path: ['declaredRatePaise'] });
export const discrepancyListQuerySchema = z.object({ ...pageQuery, status: z.enum(['open', 'resolved', 'waived']).optional() });

export const kycPanSchema = z.object({ pan: z.string().trim().toUpperCase().regex(PAN_REGEX, 'Invalid PAN'), nameOnPan: z.string().trim().min(2).max(120) }).strict();
export const kycDocumentSchema = z.object({ key: storageKey }).strict();
export const kycBankSchema = z
  .object({
    holderName: z.string().trim().min(2).max(120),
    accountNumber: z.string().trim().regex(/^\d{9,18}$/, 'Invalid account number'),
    ifsc: z.string().trim().toUpperCase().regex(IFSC_REGEX, 'Invalid IFSC'),
  })
  .strict();
export const kycGstSchema = z.union([
  z.object({ gstin: z.string().trim().toUpperCase().regex(GSTIN_REGEX, 'Invalid GSTIN') }).strict(),
  z.object({ skip: z.literal(true) }).strict(),
]);
export const kycDocTypeSchema = z.enum(['pan', 'aadhaar', 'bank_account', 'cancelled_cheque', 'gst']);
export const kycDecisionSchema = z.object({ reason: z.string().max(500).optional() }).strict();
export const adminKycListQuerySchema = z.object({ ...pageQuery, status: z.enum(['not_started', 'pending', 'verified', 'rejected', 'skipped']).optional() });

export const rateCardSchema = z
  .object({
    brandName: z.string().min(1).max(200),
    deliverables: z.array(z.union([z.string().min(1).max(200), z.object({ label: z.string().min(1).max(200), ratePaise: paise.optional() }).strict()])).min(1).max(30),
    ratePaise: paise,
    validDays: z.number().int().min(1).max(365).optional(),
    notes: z.string().max(1000).optional(),
  })
  .strict();
export type RateCardInput = z.infer<typeof rateCardSchema>;

export const portfolioExportSchema = z.object({ templateId: z.string().min(1).max(40), itemIds: z.array(uuid).max(60).default([]) }).strict();

export const EXPORT_SCOPES = ['brand_campaign', 'brand_applicants', 'admin_creators', 'admin_campaigns', 'admin_payouts'] as const;
export const exportSchema = z
  .object({
    scope: z.enum(EXPORT_SCOPES),
    format: z.enum(['xlsx', 'csv', 'pdf']),
    range: z.enum(['7d', '30d', '90d', 'all']).optional(),
    fields: z.array(z.string().min(1).max(64)).max(80).default([]),
    filters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])).optional(),
    reasonCode: z.string().max(64).optional(),
  })
  .strict();
export type ExportInput = z.infer<typeof exportSchema>;
