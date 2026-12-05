import { bus } from './events.js';
import type { Store } from './store.js';
import { lastTwo, rid } from './util.js';

export type PaymentOutcome =
  | 'success'
  | 'fail'
  | 'pending_success'
  | 'pending_fail'
  | 'duplicate_webhook'
  | 'reorder_webhook'
  | 'user_dropped'
  | 'http500'
  | 'timeout'
  | 'no_webhook';

export type PayoutOutcome =
  | 'processed'
  | 'failed'
  | 'pending'
  | 'pending_processed'
  | 'pending_failed'
  | 'reversed'
  | 'queued'
  | 'rejected'
  | 'http500'
  | 'timeout_success'
  | 'no_webhook'
  | 'invalid_ifsc'
  | 'invalid_account';

export type RefundOutcome = 'processed' | 'failed' | 'pending_processed' | 'pending_failed' | 'duplicate_webhook' | 'http500' | 'no_webhook';

export const PAYMENT_OUTCOMES: PaymentOutcome[] = ['success', 'fail', 'pending_success', 'pending_fail', 'duplicate_webhook', 'reorder_webhook', 'user_dropped', 'http500', 'timeout', 'no_webhook'];
export const PAYOUT_OUTCOMES: PayoutOutcome[] = ['processed', 'failed', 'pending', 'pending_processed', 'pending_failed', 'reversed', 'queued', 'rejected', 'http500', 'timeout_success', 'no_webhook', 'invalid_ifsc', 'invalid_account'];
export const REFUND_OUTCOMES: RefundOutcome[] = ['processed', 'failed', 'pending_processed', 'pending_failed', 'duplicate_webhook', 'http500', 'no_webhook'];
export const VALIDATION_OUTCOMES = ['active', 'invalid', 'name_mismatch', 'failed'];
export const VRS_OUTCOMES = ['valid', 'invalid', 'name_mismatch', 'pending', 'failed'];

export function amountPaymentOutcome(paise: number): PaymentOutcome | undefined {
  const m: Record<number, PaymentOutcome> = {
    11: 'fail',
    12: 'pending_success',
    13: 'pending_fail',
    14: 'duplicate_webhook',
    15: 'reorder_webhook',
    16: 'user_dropped',
    17: 'http500',
    18: 'timeout',
    19: 'no_webhook',
  };
  return m[lastTwo(paise)];
}

export function amountPayoutOutcome(paise: number): PayoutOutcome | undefined {
  const m: Record<number, PayoutOutcome> = {
    11: 'failed',
    12: 'pending_processed',
    13: 'pending_failed',
    14: 'reversed',
    15: 'queued',
    16: 'rejected',
    17: 'http500',
    18: 'timeout_success',
    19: 'no_webhook',
  };
  return m[lastTwo(paise)];
}

export function amountRefundOutcome(paise: number): RefundOutcome | undefined {
  const m: Record<number, RefundOutcome> = {
    11: 'failed',
    12: 'pending_processed',
    13: 'pending_failed',
    14: 'duplicate_webhook',
    17: 'http500',
    19: 'no_webhook',
  };
  return m[lastTwo(paise)];
}

export interface FailReason {
  reason: string;
  description: string;
  source: string;
  step: string;
}

export const RAZORPAY_FAIL_REASONS: Record<string, FailReason> = {
  payment_failed: { reason: 'payment_failed', description: 'Payment failed', source: 'customer', step: 'payment_authorization' },
  card_declined: { reason: 'card_declined', description: 'Your payment could not be completed as this card was declined by the bank.', source: 'bank', step: 'payment_authorization' },
  insufficient_funds: { reason: 'insufficient_funds', description: 'Payment failed due to insufficient funds in your account.', source: 'customer', step: 'payment_authorization' },
  payment_cancelled: { reason: 'payment_cancelled', description: 'You may have cancelled the payment or there was a delay in response from the bank.', source: 'customer', step: 'payment_authentication' },
  payment_timed_out: { reason: 'payment_timed_out', description: 'The payment could not be completed on time.', source: 'customer', step: 'payment_authentication' },
  authentication_failed: { reason: 'authentication_failed', description: 'Payment processing failed because cardholder authentication failed.', source: 'customer', step: 'payment_authentication' },
  incorrect_otp: { reason: 'incorrect_otp', description: 'Payment failed because the OTP entered was incorrect.', source: 'customer', step: 'payment_authentication' },
  gateway_technical_error: { reason: 'gateway_technical_error', description: 'Payment processing failed due to an error at the payment gateway.', source: 'gateway', step: 'payment_authorization' },
  bank_technical_error: { reason: 'bank_technical_error', description: 'Payment processing failed due to an error at the bank.', source: 'bank', step: 'payment_authorization' },
  card_number_invalid: { reason: 'card_number_invalid', description: 'Your payment has been cancelled as the card number is invalid.', source: 'customer', step: 'payment_initiation' },
  card_disabled_for_online_payments: { reason: 'card_disabled_for_online_payments', description: 'Your card is not enabled for online payments.', source: 'customer', step: 'payment_authorization' },
  invalid_vpa: { reason: 'invalid_vpa', description: 'Payment failed because the UPI ID is invalid.', source: 'customer', step: 'payment_initiation' },
};

export const RAZORPAY_FAILURE_CARDS: Record<string, string> = {
  '4100280000090000': 'payment_timed_out',
  '5305620000060000': 'payment_timed_out',
  '4100280000080001': 'insufficient_funds',
  '5305620000050001': 'insufficient_funds',
  '4100280000070002': 'payment_cancelled',
  '5305620000040002': 'payment_cancelled',
  '4100280000060003': 'card_declined',
  '5305620000030003': 'card_declined',
  '4100280000030006': 'card_disabled_for_online_payments',
  '5305620000000006': 'card_disabled_for_online_payments',
  '4100280000010008': 'card_number_invalid',
  '5305620000080008': 'card_number_invalid',
  '4100280000020007': 'gateway_technical_error',
  '5305620000090007': 'gateway_technical_error',
  '4100280000000009': 'authentication_failed',
  '5305620000070009': 'authentication_failed',
};

export const RAZORPAY_SUCCESS_CARDS = ['4100280000001007', '5555510000081006', '6527658900001005', '5555555555554444', '5105105105105100', '4012888888881881'];

export const CASHFREE_FAIL_REASONS: Record<string, { code: string; description: string; reason: string; source: string }> = {
  TRANSACTION_DECLINED: { code: 'TRANSACTION_DECLINED', description: 'Transaction declined by the bank', reason: 'payment_declined', source: 'bank' },
  INSUFFICIENT_FUNDS: { code: 'INSUFFICIENT_FUNDS', description: 'Insufficient funds in the account', reason: 'insufficient_funds', source: 'customer' },
  AUTHENTICATION_FAILED: { code: 'AUTHENTICATION_FAILED', description: 'Customer authentication failed', reason: 'authentication_failed', source: 'customer' },
  INVALID_VPA: { code: 'INVALID_VPA', description: 'The UPI ID entered is invalid', reason: 'invalid_vpa', source: 'customer' },
  TIMED_OUT: { code: 'TIMED_OUT', description: 'Payment timed out', reason: 'timed_out', source: 'customer' },
  BANK_PROCESSING_FAILURE: { code: 'BANK_PROCESSING_FAILURE', description: 'Bank was unable to process the transaction', reason: 'bank_error', source: 'bank' },
};

export type BankOutcome =
  | 'success'
  | 'reversed'
  | 'invalid_ifsc'
  | 'invalid_account'
  | 'pending'
  | 'pending_success'
  | 'pending_failure'
  | 'timeout_success'
  | 'bank_failure';

export const CASHFREE_BANK_TABLE: Array<{ account: string; ifsc: string; outcome: BankOutcome; note: string }> = [
  { account: '026291800001191', ifsc: 'YESB0000262', outcome: 'success', note: 'Success' },
  { account: '00011020001772', ifsc: 'HDFC0000001', outcome: 'success', note: 'Success' },
  { account: '1233943142', ifsc: 'ICIC0000009', outcome: 'success', note: 'Success' },
  { account: '388108022658', ifsc: 'ICIC0000009', outcome: 'success', note: 'Success' },
  { account: '7766671735000', ifsc: 'SBIN0000004', outcome: 'reversed', note: 'Success then reversed' },
  { account: '02014457596969', ifsc: 'CITI0000001', outcome: 'reversed', note: 'Success then reversed' },
  { account: '2640101002729', ifsc: 'CNRR0002640', outcome: 'invalid_ifsc', note: 'Fail: invalid IFSC' },
  { account: '026291800001190', ifsc: 'YESB0000262', outcome: 'invalid_account', note: 'Fail: invalid account' },
  { account: '007711000031', ifsc: 'HDFC0000077', outcome: 'pending', note: 'Pending' },
  { account: '00224412311300', ifsc: 'YESB0000001', outcome: 'pending_success', note: 'Pending then success' },
  { account: '7766666351000', ifsc: 'YESB0000001', outcome: 'pending_failure', note: 'Pending then failure' },
  { account: '34978321547298', ifsc: 'KKBK0000001', outcome: 'timeout_success', note: '25 s timeout then success' },
  { account: '000100289877623', ifsc: 'SBIN0008752', outcome: 'bank_failure', note: 'Fails at the bank' },
];

export function bankOutcome(account: string | undefined, ifsc: string | undefined): BankOutcome | undefined {
  if (!account) return undefined;
  const hit = CASHFREE_BANK_TABLE.find((r) => r.account === account && (!ifsc || r.ifsc.toUpperCase() === ifsc.toUpperCase()));
  if (hit) return hit.outcome;
  const byAccount = CASHFREE_BANK_TABLE.find((r) => r.account === account);
  if (byAccount && ifsc && byAccount.ifsc.toUpperCase() !== ifsc.toUpperCase()) return 'invalid_ifsc';
  return undefined;
}

export const VALID_PANS = ['ABCPV1234D', 'XYZPP4321W', 'AZJPG7110R', 'ABCCD8000T', 'XYZHP2000L', 'AAAHU4383C', 'AMJCL2021N'];
export const INVALID_PANS = ['DEFPV0126D', 'TUVPP5678W', 'LMNCD8010T', 'EFGHH2020L'];
export const VALID_GSTINS = ['29AAICP2912R1ZR', '05BBICP2912R1ZR'];
export const INVALID_GSTINS = ['29AAIZP2912R1ZR', '05BBICA2912R1ZR'];

export const CASHFREE_PG_TEST = {
  cards: [
    { network: 'VISA', number: '4706131211212123', outcome: 'success' },
    { network: 'MASTERCARD', number: '5409162669381034', outcome: 'success' },
    { network: 'RUPAY', number: '6074825972083818', outcome: 'success' },
  ],
  expiry: '03/2028',
  cvv: '123',
  otp: '111000',
  upi: { success: 'testsuccess@gocash', failure: 'testfailure@gocash', invalid: 'testinvalid@gocash' },
  netbanking: { bank: 'TEST Bank', code: '3333' },
};

export interface ArmedScenario {
  id: string;
  provider?: string;
  resource: string;
  field?: string;
  equals?: string;
  outcome: string;
  times: number;
  remaining: number;
  delayMs?: number;
  reason?: string;
  createdAt: string;
}

export interface ScenarioInput {
  match?: { provider?: string; resource?: string; field?: string; equals?: unknown };
  provider?: string;
  resource?: string;
  field?: string;
  equals?: unknown;
  outcome?: string;
  times?: number;
  delayMs?: number;
  reason?: string;
}

export class Scenarios {
  private failedOnce = new Set<string>();

  constructor(private readonly store: Store) {}

  list(): ArmedScenario[] {
    return this.store.kvGet<ArmedScenario[]>('scenarios') ?? [];
  }

  private save(list: ArmedScenario[]): void {
    this.store.kvSet('scenarios', list);
    bus.emit('scenario', { count: list.length });
  }

  add(input: ScenarioInput): ArmedScenario {
    const m = input.match ?? {};
    const resource = String(m.resource ?? input.resource ?? '').trim();
    const outcome = String(input.outcome ?? '').trim();
    if (!resource || !outcome) throw new Error('resource and outcome are required');
    const times = Math.max(1, Math.floor(Number(input.times ?? 1)) || 1);
    const equals = m.equals ?? input.equals;
    const sc: ArmedScenario = {
      id: rid('scn', 10),
      provider: (m.provider ?? input.provider) || undefined,
      resource,
      field: (m.field ?? input.field) || undefined,
      equals: equals === undefined || equals === null || equals === '' ? undefined : String(equals),
      outcome,
      times,
      remaining: times,
      delayMs: input.delayMs !== undefined && Number.isFinite(Number(input.delayMs)) ? Number(input.delayMs) : undefined,
      reason: input.reason || undefined,
      createdAt: new Date().toISOString(),
    };
    this.save([...this.list(), sc]);
    return sc;
  }

  remove(id: string): boolean {
    const list = this.list();
    const next = list.filter((s) => s.id !== id);
    if (next.length === list.length) return false;
    this.save(next);
    return true;
  }

  clear(): void {
    this.save([]);
  }

  consume(provider: string, resource: string, ctx: Record<string, unknown>): ArmedScenario | undefined {
    const list = this.list();
    const idx = list.findIndex(
      (s) =>
        s.remaining > 0 &&
        s.resource === resource &&
        (!s.provider || s.provider === provider) &&
        (!s.field || (ctx[s.field] !== undefined && String(ctx[s.field]) === String(s.equals ?? ''))),
    );
    if (idx < 0) return undefined;
    const hit = { ...list[idx], remaining: list[idx].remaining - 1 };
    const next = [...list];
    if (hit.remaining <= 0) next.splice(idx, 1);
    else next[idx] = hit;
    this.save(next);
    return hit;
  }

  failOnce(key: string): boolean {
    if (this.failedOnce.has(key)) return false;
    this.failedOnce.add(key);
    return true;
  }

  resetTransient(): void {
    this.failedOnce.clear();
  }
}

export function cheatSheet(): Record<string, unknown> {
  return {
    amountSuffix: {
      note: 'Last two digits of the amount in paise. 00-10 and 20-99 behave normally.',
      payments: { '11': 'fail', '12': 'pending 30s then success', '13': 'pending 30s then fail', '14': 'success, webhook delivered twice', '15': 'success, webhooks out of order', '16': 'user dropped', '17': 'order create returns 500 once', '18': 'order create sleeps 35s', '19': 'success, no webhook' },
      payouts: { '11': 'failed', '12': 'pending then processed', '13': 'pending then failed', '14': 'processed then reversed after 60s', '15': 'queued (low balance)', '16': 'rejected', '17': '500 once', '18': 'sleeps 25s then success', '19': 'processed, no webhook' },
      refunds: { '11': 'failed', '12': 'pending then processed', '13': 'pending then failed', '14': 'processed, duplicate webhook', '17': '500 once', '19': 'no webhook' },
    },
    razorpay: {
      successCards: RAZORPAY_SUCCESS_CARDS,
      failureCards: RAZORPAY_FAILURE_CARDS,
      upi: { 'success@razorpay': 'success', 'failure@razorpay': 'failure' },
      fundAccountValidation: { 'ends with 0000': 'invalid', 'ends with 9999': 'active, registered_name SOMEONE ELSE', otherwise: 'Cashfree bank table, else active with contact name' },
    },
    cashfreePg: CASHFREE_PG_TEST,
    cashfreeBank: CASHFREE_BANK_TABLE,
    cashfreeVpa: { 'success@upi': 'success', 'failure@upi': 'failure' },
    secureId: {
      validPans: VALID_PANS,
      invalidPans: INVALID_PANS,
      validGstins: VALID_GSTINS,
      invalidGstins: INVALID_GSTINS,
      digilockerMobile: '9988xxxxxx authenticates',
      unknownValues: 'fail unless PAYMENTS_LENIENT_VRS=true',
    },
  };
}
