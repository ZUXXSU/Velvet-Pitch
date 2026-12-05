
export type PayoutState = 'on_hold' | 'queued' | 'processing' | 'paid' | 'failed' | 'reversed';
export type InvoiceState = 'draft' | 'pending' | 'paid' | 'void';
export type OrderState = 'created' | 'attempted' | 'authorized' | 'paid' | 'failed' | 'expired' | 'refunded';
export type BatchState = 'draft' | 'approved' | 'processing' | 'completed' | 'partially_failed' | 'failed' | 'cancelled';

const PAYOUT: Record<PayoutState, readonly PayoutState[]> = {
  on_hold: ['queued', 'failed'],
  queued: ['on_hold', 'processing', 'failed'],
  processing: ['paid', 'failed', 'reversed', 'queued'],
  paid: ['reversed'],
  failed: ['queued'],
  reversed: ['queued'],
};

const PAYOUT_FROM_PROVIDER: Record<PayoutState, readonly PayoutState[]> = {
  on_hold: [],
  queued: ['processing', 'paid', 'failed', 'reversed'],
  processing: ['paid', 'failed', 'reversed'],
  paid: ['reversed'],
  failed: [],
  reversed: [],
};

const INVOICE: Record<InvoiceState, readonly InvoiceState[]> = {
  draft: ['pending', 'paid', 'void'],
  pending: ['paid', 'void'],
  paid: [],
  void: [],
};

const ORDER: Record<OrderState, readonly OrderState[]> = {
  created: ['attempted', 'authorized', 'paid', 'failed', 'expired'],
  attempted: ['authorized', 'paid', 'failed', 'expired'],
  authorized: ['paid', 'failed'],
  paid: ['refunded'],
  failed: ['paid'],
  expired: ['paid'],
  refunded: [],
};

const BATCH: Record<BatchState, readonly BatchState[]> = {
  draft: ['approved', 'processing', 'cancelled'],
  approved: ['processing', 'cancelled'],
  processing: ['completed', 'partially_failed', 'failed'],
  completed: [],
  partially_failed: ['processing'],
  failed: ['processing'],
  cancelled: [],
};

function check<S extends string>(table: Record<S, readonly S[]>, from: string, to: string): boolean {
  if (from === to) return false;
  const allowed = (table as Record<string, readonly string[] | undefined>)[from];
  return !!allowed && allowed.includes(to);
}

export const canTransitionPayout = (from: string, to: string, viaProvider = true): boolean =>
  check(viaProvider ? PAYOUT_FROM_PROVIDER : PAYOUT, from, to);
export const canTransitionInvoice = (from: string, to: string): boolean => check(INVOICE, from, to);
export const canTransitionOrder = (from: string, to: string): boolean => check(ORDER, from, to);
export const canTransitionBatch = (from: string, to: string): boolean => check(BATCH, from, to);

export function mapRazorpayxPayoutStatus(s: string): PayoutState | null {
  switch (s) {
    case 'queued':
    case 'pending':
    case 'scheduled':
      return 'queued';
    case 'processing':
      return 'processing';
    case 'processed':
      return 'paid';
    case 'reversed':
      return 'reversed';
    case 'failed':
    case 'rejected':
    case 'cancelled':
      return 'failed';
    default:
      return null;
  }
}

export function mapCashfreeTransferStatus(s: string): PayoutState | null {
  switch (s.toUpperCase()) {
    case 'RECEIVED':
    case 'PENDING':
    case 'APPROVAL_PENDING':
    case 'SCHEDULED':
      return 'processing';
    case 'SUCCESS':
    case 'COMPLETED':
      return 'paid';
    case 'REVERSED':
      return 'reversed';
    case 'FAILED':
    case 'REJECTED':
    case 'MANUALLY_REJECTED':
      return 'failed';
    default:
      return null;
  }
}
