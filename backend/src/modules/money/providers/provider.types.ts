import type { PayoutState } from '../domain/state-machines.js';
import type { ProviderMode } from '../money.config.js';

export type ProviderKey = 'razorpay' | 'cashfree' | 'signzy' | 'idfy';
export type PaymentProviderKey = 'razorpay' | 'cashfree';

export const CAPABILITIES = [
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
export type Capability = (typeof CAPABILITIES)[number];

export const CAPABILITY_PROVIDERS: Record<Capability, readonly ProviderKey[]> = {
  brand_checkout: ['razorpay', 'cashfree'],
  payment_links: ['razorpay', 'cashfree'],
  virtual_accounts: ['razorpay', 'cashfree'],
  refunds: ['razorpay', 'cashfree'],
  payouts: ['razorpay', 'cashfree'],
  bank_verification: ['razorpay', 'cashfree', 'signzy', 'idfy'],
  kyc_pan: ['cashfree', 'signzy', 'idfy'],
  kyc_gstin: ['cashfree', 'signzy', 'idfy'],
  kyc_digilocker: ['cashfree', 'signzy', 'idfy'],
};

export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    message: string,
    readonly status?: number,
    readonly retryable = false,
    readonly code?: string,
    readonly body?: unknown,
  ) {
    super(`[${provider}] ${message}`);
    this.name = 'ProviderError';
  }
}

export interface ProviderAdapterBase {
  readonly key: ProviderKey;
  configured(mode: ProviderMode): boolean;
  ping(mode: ProviderMode): Promise<void>;
}

export interface CustomerInfo {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  gstin?: string | null;
}

export type GatewayPaymentStatus = 'paid' | 'pending' | 'failed';

export interface GatewayPaymentResult {
  status: GatewayPaymentStatus;
  providerOrderId: string;
  providerPaymentId?: string;
  amountPaise?: bigint;
  method?: string;
  failureReason?: string;
}

export interface PaymentGateway extends ProviderAdapterBase {
  readonly key: PaymentProviderKey;
  createOrder(
    input: { orderRef: string; amountPaise: bigint; receipt: string; notes: Record<string, string>; customer: CustomerInfo; returnUrl?: string; notifyUrl?: string },
    mode: ProviderMode,
  ): Promise<{ providerOrderId: string; paymentSessionId?: string; raw: unknown }>;
  verifyPayment(input: { providerOrderId: string; paymentId?: string; signature?: string }, mode: ProviderMode): Promise<GatewayPaymentResult>;
  fetchOrder(providerOrderId: string, mode: ProviderMode): Promise<GatewayPaymentResult>;
  refund(
    input: { providerOrderId: string; providerPaymentId?: string; amountPaise: bigint; refundRef: string; note?: string },
    mode: ProviderMode,
  ): Promise<{ refundId: string; status: string }>;
  createPaymentLink(
    input: { ref: string; amountPaise: bigint; description: string; customer: CustomerInfo; notes: Record<string, string>; expireAt?: Date; callbackUrl?: string },
    mode: ProviderMode,
  ): Promise<{ linkId: string; url: string }>;
  createVirtualAccount(
    input: { ref: string; customer: CustomerInfo; description: string; notes: Record<string, string> },
    mode: ProviderMode,
  ): Promise<{ ref: string; accountNumber?: string; ifsc?: string; vpa?: string }>;
}

export type BeneficiaryRefs = Record<string, Record<string, string> | undefined>;

export interface BankValidationResult {
  status: 'valid' | 'invalid' | 'pending';
  registeredName?: string;
  nameMatchScore?: number;
  ref?: string;
  reason?: string;
}

export interface TransferResult {
  providerPayoutId: string;
  status: PayoutState;
  utr?: string;
  failureReason?: string;
}

export interface PayoutProvider extends ProviderAdapterBase {
  readonly key: PaymentProviderKey;
  upsertBeneficiary(
    input: { creatorId: string; name: string; email?: string | null; phone?: string | null; accountNumber: string; ifsc: string; refs: BeneficiaryRefs },
    mode: ProviderMode,
  ): Promise<BeneficiaryRefs>;
  validateBank(input: { refId: string; name: string; accountNumber: string; ifsc: string; refs: BeneficiaryRefs }, mode: ProviderMode): Promise<BankValidationResult & { refs: BeneficiaryRefs }>;
  transfer(
    input: { payoutId: string; idempotencyKey: string; amountPaise: bigint; transferMode: 'IMPS' | 'NEFT'; narration: string; refs: BeneficiaryRefs },
    mode: ProviderMode,
  ): Promise<TransferResult>;
  getTransfer(input: { payoutId: string; providerPayoutId?: string | null }, mode: ProviderMode): Promise<TransferResult | null>;
}

export interface PanResult {
  valid: boolean;
  registeredName?: string;
  nameMatchScore?: number;
  panStatus: 'valid' | 'inoperative' | 'invalid';
  aadhaarSeeding: 'linked' | 'not_linked' | 'unknown';
  ref?: string;
}

export interface GstinResult {
  valid: boolean;
  legalName?: string;
  tradeName?: string;
  stateCode?: string;
  gstStatus?: string;
  ref?: string;
}

export interface DigilockerResult {
  status: 'success' | 'pending' | 'failed';
  aadhaarLast4?: string;
  name?: string;
  ref?: string;
  reason?: string;
}

export interface KycProvider extends ProviderAdapterBase {
  verifyPan(input: { pan: string; name: string }, mode: ProviderMode): Promise<PanResult>;
  verifyGstin(input: { gstin: string }, mode: ProviderMode): Promise<GstinResult>;
  digilockerSession(input: { verificationId: string; redirectUrl: string }, mode: ProviderMode): Promise<{ url: string; ref: string }>;
  digilockerFetch(input: { verificationId: string; ref?: string | null }, mode: ProviderMode): Promise<DigilockerResult>;
  verifyBank(input: { refId: string; accountNumber: string; ifsc: string; name: string }, mode: ProviderMode): Promise<BankValidationResult>;
}

export interface ParsedWebhook {
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
}
