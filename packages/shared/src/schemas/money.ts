import { z } from 'zod';
import {
  CAMPAIGN_TYPES,
  CREATOR_TIERS,
  FEE_RULE_SCOPES,
  INVOICE_STATUSES,
  KYC_DOC_TYPES,
  KYC_STATUSES,
  PAYOUT_STATUSES,
} from '../enums.js';
import {
  gstinSchema,
  ifscSchema,
  isoDateSchema,
  isoDateTimeSchema,
  paginationQuerySchema,
  paiseSchema,
  panSchema,
  uuidSchema,
} from './common.js';

export const PAYMENT_PROVIDERS = ['razorpay', 'cashfree'] as const;
export type PaymentProviderKey = (typeof PAYMENT_PROVIDERS)[number];

export const INTEGRATION_CAPABILITIES = [
  'brand_checkout',
  'payment_links',
  'virtual_accounts',
  'refunds',
  'payouts',
  'bank_verification',
  'kyc_pan',
  'kyc_gstin',
  'kyc_digilocker',
] as const;
export type IntegrationCapabilityKey = (typeof INTEGRATION_CAPABILITIES)[number];

export const INTEGRATION_MODES = ['test', 'live'] as const;
export type IntegrationMode = (typeof INTEGRATION_MODES)[number];

export const integrationProviderStatusSchema = z.object({
  key: z.enum(PAYMENT_PROVIDERS),
  configured: z.boolean(),
  healthy: z.boolean(),
  lastCheckedAt: isoDateTimeSchema.nullish(),
});
export type IntegrationProviderStatus = z.infer<typeof integrationProviderStatusSchema>;

export const integrationSettingSchema = z.object({
  capability: z.enum(INTEGRATION_CAPABILITIES),
  enabled: z.boolean(),
  primaryProvider: z.enum(PAYMENT_PROVIDERS),
  fallbackProvider: z.enum(PAYMENT_PROVIDERS).nullish(),
  mode: z.enum(INTEGRATION_MODES),
  providers: z.array(integrationProviderStatusSchema),
});
export type IntegrationSetting = z.infer<typeof integrationSettingSchema>;

export const integrationsListSchema = z.array(integrationSettingSchema);
export type IntegrationsList = z.infer<typeof integrationsListSchema>;

export const integrationCapabilityParamSchema = z.object({ capability: z.enum(INTEGRATION_CAPABILITIES) });
export type IntegrationCapabilityParam = z.infer<typeof integrationCapabilityParamSchema>;

export const integrationUpdateBodySchema = z
  .object({
    enabled: z.boolean(),
    primaryProvider: z.enum(PAYMENT_PROVIDERS),
    fallbackProvider: z.enum(PAYMENT_PROVIDERS).nullable().optional(),
    mode: z.enum(INTEGRATION_MODES),
  })
  .refine((v) => !v.fallbackProvider || v.fallbackProvider !== v.primaryProvider, {
    path: ['fallbackProvider'],
    message: 'Fallback provider must differ from the primary provider',
  });
export type IntegrationUpdateBody = z.infer<typeof integrationUpdateBodySchema>;

export const integrationTestResultSchema = z.object({
  capability: z.enum(INTEGRATION_CAPABILITIES),
  results: z.array(
    z.object({
      provider: z.enum(PAYMENT_PROVIDERS),
      configured: z.boolean(),
      healthy: z.boolean(),
      latencyMs: z.number().int().nullish(),
      error: z.string().nullish(),
    }),
  ),
});
export type IntegrationTestResult = z.infer<typeof integrationTestResultSchema>;

export const paymentsConfigSchema = z.object({
  brandCheckout: z.object({
    enabled: z.boolean(),
    provider: z.enum(PAYMENT_PROVIDERS),
    keyId: z.string().nullish(),
    mode: z.enum(INTEGRATION_MODES),
    scriptUrl: z.string(),
  }),
});
export type PaymentsConfig = z.infer<typeof paymentsConfigSchema>;

export const invoicePayResultSchema = z.object({
  provider: z.enum(PAYMENT_PROVIDERS),
  orderId: z.string(),
  amountPaise: paiseSchema,
  currency: z.literal('INR'),
  invoiceId: uuidSchema,
  invoiceNumber: z.string(),
  mode: z.enum(['test', 'live']),
  razorpay: z
    .object({
      keyId: z.string(),
      orderId: z.string(),
      name: z.string(),
      description: z.string(),
      prefill: z.object({ name: z.string().optional(), email: z.string().optional(), contact: z.string().optional() }),
    })
    .optional(),
  cashfree: z.object({ paymentSessionId: z.string(), mode: z.enum(['sandbox', 'production']) }).optional(),
  razorpayOrderId: z.string().optional(),
  keyId: z.string().optional(),
});
export type InvoicePayResult = z.infer<typeof invoicePayResultSchema>;

export const paymentVerifyBodySchema = z.object({
  provider: z.enum(PAYMENT_PROVIDERS),
  orderId: z.string().min(1).max(100),
  paymentId: z.string().min(1).max(100).optional(),
  signature: z.string().min(1).max(512).optional(),
});
export type PaymentVerifyBody = z.infer<typeof paymentVerifyBodySchema>;

export const paymentVerifyResultSchema = z.object({
  status: z.enum(['paid', 'processing', 'failed']),
  provider: z.string(),
  orderId: z.string(),
  invoiceId: uuidSchema.optional(),
});
export type PaymentVerifyResult = z.infer<typeof paymentVerifyResultSchema>;

export const billingSummarySchema = z.object({
  outstandingPaise: paiseSchema,
  overduePaise: paiseSchema,
  openInvoices: z.number().int().nonnegative(),
  paidThisMonthPaise: paiseSchema,
  paidLifetimePaise: paiseSchema,
  creditBalancePaise: paiseSchema,
  unallocatedPaise: paiseSchema,
  lastPayment: z.object({ amountPaise: paiseSchema, paidAt: isoDateTimeSchema, provider: z.string() }).optional(),
  virtualAccount: z
    .object({
      provider: z.string(),
      accountNumber: z.string().optional(),
      ifsc: z.string().optional(),
      vpa: z.string().optional(),
      beneficiaryName: z.string().optional(),
    })
    .optional(),
});
export type BillingSummary = z.infer<typeof billingSummarySchema>;

export const payoutSchema = z.object({
  id: uuidSchema,
  campaignId: uuidSchema.nullish(),
  campaignTitle: z.string(),
  grossPaise: paiseSchema,
  commissionPaise: paiseSchema,
  tdsPaise: paiseSchema,
  netPaise: paiseSchema,
  status: z.enum(PAYOUT_STATUSES),
  expectedAt: isoDateSchema.nullish(),
  paidAt: isoDateTimeSchema.nullish(),
  utr: z.string().nullish(),
});
export type Payout = z.infer<typeof payoutSchema>;

export const payoutsSchema = z.object({
  summary: z.object({
    lifetimeEarningsPaise: paiseSchema,
    pendingPaise: paiseSchema,
    thisMonthPaise: paiseSchema,
    avgCycleDays: z.number().nonnegative(),
  }),
  upcoming: z.array(payoutSchema),
  history: z.array(payoutSchema),
});
export type Payouts = z.infer<typeof payoutsSchema>;

export const adminPayoutSchema = payoutSchema.extend({
  creatorId: uuidSchema,
  creatorName: z.string(),
  creatorHandle: z.string(),
  batchId: uuidSchema.nullish(),
  provider: z.enum(PAYMENT_PROVIDERS).nullish(),
  failureReason: z.string().nullish(),
  holdReason: z.string().nullish(),
  kycStatus: z.enum(KYC_STATUSES).nullish(),
});
export type AdminPayout = z.infer<typeof adminPayoutSchema>;

export const adminPayoutsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(PAYOUT_STATUSES).optional(),
  batchId: uuidSchema.optional(),
  creatorId: uuidSchema.optional(),
});
export type AdminPayoutsQuery = z.infer<typeof adminPayoutsQuerySchema>;

export const PAYOUT_BATCH_STATUSES = ['draft', 'approved', 'processing', 'completed', 'partially_failed', 'failed'] as const;
export type PayoutBatchStatus = (typeof PAYOUT_BATCH_STATUSES)[number];

export const payoutBatchSchema = z.object({
  id: uuidSchema,
  status: z.enum(PAYOUT_BATCH_STATUSES),
  cycleStart: isoDateSchema.nullish(),
  cycleEnd: isoDateSchema.nullish(),
  totalPaise: paiseSchema,
  count: z.number().int().nonnegative(),
  provider: z.enum(PAYMENT_PROVIDERS).nullish(),
  createdAt: isoDateTimeSchema,
  releasedAt: isoDateTimeSchema.nullish(),
  note: z.string().nullish(),
});
export type PayoutBatch = z.infer<typeof payoutBatchSchema>;

export const payoutBatchCreateBodySchema = z.union([
  z.object({ payoutIds: z.array(uuidSchema).min(1).max(1000), note: z.string().max(500).optional() }),
  z.object({ cycleEnd: isoDateSchema, note: z.string().max(500).optional() }),
]);
export type PayoutBatchCreateBody = z.infer<typeof payoutBatchCreateBodySchema>;

export const invoiceSchema = z.object({
  id: uuidSchema,
  number: z.string(),
  brandName: z.string(),
  campaignId: uuidSchema.nullish(),
  issuedAt: isoDateSchema,
  amountPaise: paiseSchema,
  gstPaise: paiseSchema,
  totalPaise: paiseSchema,
  status: z.enum(INVOICE_STATUSES),
  pdfUrl: z.string().nullish(),
});
export type Invoice = z.infer<typeof invoiceSchema>;

export const invoicesQuerySchema = paginationQuerySchema.extend({
  status: z.enum(INVOICE_STATUSES).optional(),
});
export type InvoicesQuery = z.infer<typeof invoicesQuerySchema>;

export const creatorInvoiceCreateBodySchema = z.object({
  brandName: z.string().trim().min(1).max(160),
  campaignId: uuidSchema.optional(),
  issuedAt: isoDateSchema.optional(),
  dueAt: isoDateSchema.optional(),
  lineItems: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(200),
        quantity: z.number().int().min(1).max(1000).default(1),
        unitPaise: paiseSchema,
      }),
    )
    .min(1)
    .max(50),
  gstRateBps: z.number().int().min(0).max(2800).default(0),
  recipientGstin: gstinSchema.optional(),
  placeOfSupply: z.string().max(60).optional(),
  notes: z.string().trim().max(1000).optional(),
  status: z.enum(['draft', 'pending']).default('draft'),
});
export type CreatorInvoiceCreateBody = z.infer<typeof creatorInvoiceCreateBodySchema>;

export const kycOverviewSchema = z.object({
  overallStatus: z.enum(KYC_STATUSES),
  docs: z.array(
    z.object({
      type: z.enum(KYC_DOC_TYPES),
      status: z.enum(KYC_STATUSES),
      last4: z.string().nullish(),
      rejectReason: z.string().nullish(),
      updatedAt: isoDateTimeSchema.nullish(),
    }),
  ),
  payoutAccount: z
    .object({
      holderName: z.string(),
      accountLast4: z.string(),
      ifsc: z.string(),
      verified: z.boolean(),
    })
    .nullish(),
});
export type KycOverview = z.infer<typeof kycOverviewSchema>;

export const kycPanBodySchema = z.object({
  pan: panSchema,
  nameOnPan: z.string().trim().min(2).max(100),
});
export type KycPanBody = z.infer<typeof kycPanBodySchema>;

export const kycDigilockerResultSchema = z.object({ redirectUrl: z.string() });
export type KycDigilockerResult = z.infer<typeof kycDigilockerResultSchema>;

export const kycDocTypeParamSchema = z.object({ type: z.enum(KYC_DOC_TYPES) });
export type KycDocTypeParam = z.infer<typeof kycDocTypeParamSchema>;

export const kycDocumentBodySchema = z.object({ key: z.string().min(1).max(512) });
export type KycDocumentBody = z.infer<typeof kycDocumentBodySchema>;

export const kycBankBodySchema = z.object({
  holderName: z.string().trim().min(2).max(100),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{9,18}$/, 'Enter a valid bank account number'),
  ifsc: ifscSchema,
});
export type KycBankBody = z.infer<typeof kycBankBodySchema>;

export const kycGstBodySchema = z.union([z.object({ gstin: gstinSchema }), z.object({ skip: z.literal(true) })]);
export type KycGstBody = z.infer<typeof kycGstBodySchema>;

export const adminKycQuerySchema = paginationQuerySchema.extend({
  status: z.enum(KYC_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
});
export type AdminKycQuery = z.infer<typeof adminKycQuerySchema>;

export const adminKycListItemSchema = z.object({
  creatorId: uuidSchema,
  name: z.string(),
  handle: z.string(),
  avatarUrl: z.string().nullish(),
  overallStatus: z.enum(KYC_STATUSES),
  submittedAt: isoDateTimeSchema.nullish(),
  pendingDocs: z.array(z.enum(KYC_DOC_TYPES)),
});
export type AdminKycListItem = z.infer<typeof adminKycListItemSchema>;

export const adminKycDetailSchema = kycOverviewSchema.extend({
  creatorId: uuidSchema,
  name: z.string(),
  handle: z.string(),
  nameOnPan: z.string().nullish(),
  panMasked: z.string().nullish(),
  gstinMasked: z.string().nullish(),
  vendorChecks: z.array(
    z.object({ type: z.enum(KYC_DOC_TYPES), method: z.string().nullish(), result: z.string().nullish(), at: isoDateTimeSchema.nullish() }),
  ),
});
export type AdminKycDetail = z.infer<typeof adminKycDetailSchema>;

export const kycDecisionBodySchema = z.object({
  reason: z.string().trim().max(1000).optional(),
  docTypes: z.array(z.enum(KYC_DOC_TYPES)).optional(),
});
export type KycDecisionBody = z.infer<typeof kycDecisionBodySchema>;

export const kycViewUrlResultSchema = z.object({ url: z.string(), expiresAt: isoDateTimeSchema });
export type KycViewUrlResult = z.infer<typeof kycViewUrlResultSchema>;

export const DISCREPANCY_STATUSES = ['open', 'resolved', 'waived'] as const;
export type DiscrepancyStatus = (typeof DISCREPANCY_STATUSES)[number];

export const discrepancySchema = z.object({
  id: uuidSchema,
  applicationId: uuidSchema.nullish(),
  campaignId: uuidSchema.nullish(),
  campaignTitle: z.string().nullish(),
  creatorId: uuidSchema,
  creatorName: z.string(),
  brandId: uuidSchema.nullish(),
  brandName: z.string().nullish(),
  creatorRatePaise: paiseSchema,
  declaredRatePaise: paiseSchema,
  differencePaise: z.number().int(),
  penaltyPaise: paiseSchema.nullish(),
  status: z.enum(DISCREPANCY_STATUSES),
  note: z.string().nullish(),
  createdAt: isoDateTimeSchema,
  resolvedAt: isoDateTimeSchema.nullish(),
});
export type Discrepancy = z.infer<typeof discrepancySchema>;

export const discrepanciesQuerySchema = paginationQuerySchema.extend({
  status: z.enum(DISCREPANCY_STATUSES).optional(),
});
export type DiscrepanciesQuery = z.infer<typeof discrepanciesQuerySchema>;

export const discrepancyCreateBodySchema = z.object({
  applicationId: uuidSchema,
  creatorRatePaise: paiseSchema,
  declaredRatePaise: paiseSchema,
  note: z.string().trim().max(1000).optional(),
});
export type DiscrepancyCreateBody = z.infer<typeof discrepancyCreateBodySchema>;

export const discrepancyResolveBodySchema = z.object({
  creatorRatePaise: paiseSchema,
  declaredRatePaise: paiseSchema,
  note: z.string().trim().max(1000).optional(),
});
export type DiscrepancyResolveBody = z.infer<typeof discrepancyResolveBodySchema>;

export const feeRuleSchema = z.object({
  id: uuidSchema,
  scope: z.enum(FEE_RULE_SCOPES),
  name: z.string(),
  percentBps: z.number().int().min(0).max(10_000),
  flatPaise: paiseSchema,
  minPaise: paiseSchema.nullish(),
  maxPaise: paiseSchema.nullish(),
  tier: z.enum(CREATOR_TIERS).nullish(),
  campaignType: z.enum(CAMPAIGN_TYPES).nullish(),
  effectiveFrom: isoDateTimeSchema,
  effectiveTo: isoDateTimeSchema.nullish(),
  active: z.boolean(),
});
export type FeeRule = z.infer<typeof feeRuleSchema>;

export const feeRuleInputSchema = z.object({
  id: uuidSchema.optional(),
  scope: z.enum(FEE_RULE_SCOPES),
  name: z.string().trim().min(2).max(100),
  percentBps: z.number().int().min(0).max(10_000),
  flatPaise: paiseSchema.default(0),
  minPaise: paiseSchema.nullable().optional(),
  maxPaise: paiseSchema.nullable().optional(),
  tier: z.enum(CREATOR_TIERS).nullable().optional(),
  campaignType: z.enum(CAMPAIGN_TYPES).nullable().optional(),
  effectiveFrom: isoDateTimeSchema.optional(),
  effectiveTo: isoDateTimeSchema.nullable().optional(),
  active: z.boolean().default(true),
});
export type FeeRuleInput = z.infer<typeof feeRuleInputSchema>;

export const feeRulesPutBodySchema = z.object({
  rules: z.array(feeRuleInputSchema).max(200),
});
export type FeeRulesPutBody = z.infer<typeof feeRulesPutBodySchema>;
