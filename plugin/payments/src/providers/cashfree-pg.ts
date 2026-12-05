import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  body,
  cashfreeHeaderAuth,
  cfError,
  header,
  idemLookup,
  idemMatches,
  idemSave,
  origin,
  params,
  sendCf,
  type Ctx,
} from '../context.js';
import { CASHFREE_FAIL_REASONS, amountPaymentOutcome, amountRefundOutcome, type PaymentOutcome, type RefundOutcome } from '../scenarios.js';
import { digits, istIso, numeric, obj, randomFrom, sleep, str, toPaise, type Json } from '../util.js';
import type { Fault } from '../webhooks.js';
import { cardNetwork, parseChoice, type PayChoice } from './common.js';

const PROVIDER = 'cashfree';
const SESSION_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export class CfBad extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string,
    readonly type = 'invalid_request_error',
  ) {
    super(message);
  }
}

export type CfPayResult = {
  ok: boolean;
  pending?: boolean;
  dismissed?: boolean;
  order?: Json;
  payment?: Json;
  message?: string;
  returnUrl?: string;
  error?: { code: string; message: string; type: string };
};

function requireStr(b: Json, key: string, label = key): string {
  const v = str(b[key]);
  if (!v) throw new CfBad(400, `${label} : is missing in the request`, `${label}_missing`);
  return v;
}

export function normalizePhone(v: unknown): string | undefined {
  const s = str(v);
  if (!s) return undefined;
  const d = s.replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : undefined;
}

export class CashfreePgService {
  constructor(private readonly ctx: Ctx) {}

  private now(): number {
    return this.ctx.clock.now();
  }

  private put(type: string, id: string, d: Json, parentId?: string): Json {
    return this.ctx.store.put(type, id, d, { provider: PROVIDER, parentId });
  }

  order(id: string): Json | undefined {
    return this.ctx.store.get('cf_order', id);
  }

  orderBySession(sid: string): Json | undefined {
    return this.ctx.store.find('cf_order', (o) => o.payment_session_id === sid);
  }

  private customer(b: Json): Json {
    const c = obj(b.customer_details);
    if (Object.keys(c).length === 0) throw new CfBad(400, 'customer_details : is missing in the request', 'customer_details_missing');
    const id = str(c.customer_id);
    if (!id) throw new CfBad(400, 'customer_details.customer_id : is missing in the request', 'customer_details.customer_id_missing');
    if (!/^[A-Za-z0-9_-]{1,50}$/.test(id)) throw new CfBad(400, 'customer_details.customer_id : should be alphanumeric with _ and - only', 'customer_details.customer_id_invalid');
    const phoneRaw = str(c.customer_phone);
    if (!phoneRaw) throw new CfBad(400, 'customer_details.customer_phone : is missing in the request', 'customer_details.customer_phone_missing');
    const phone = normalizePhone(phoneRaw);
    if (!phone) throw new CfBad(400, 'customer_details.customer_phone : invalid value provided', 'customer_details.customer_phone_invalid');
    const email = str(c.customer_email);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new CfBad(400, 'customer_details.customer_email : invalid value provided', 'customer_details.customer_email_invalid');
    return {
      customer_id: id,
      customer_name: str(c.customer_name) ?? null,
      customer_email: email ?? null,
      customer_phone: phoneRaw,
      customer_uid: null,
    };
  }

  createOrder(b: Json, base: string): Json {
    const amount = numeric(b.order_amount);
    if (amount === undefined) throw new CfBad(400, 'order_amount : is missing in the request', 'order_amount_missing');
    if (amount < 1) throw new CfBad(400, 'order_amount : should be greater than or equal to 1.00', 'order_amount_invalid');
    if (Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) {
      throw new CfBad(400, 'order_amount : should have at most 2 decimal places', 'order_amount_invalid');
    }
    const currency = requireStr(b, 'order_currency');
    if (currency !== 'INR') throw new CfBad(400, 'order_currency : invalid value provided', 'order_currency_invalid');
    const customer = this.customer(b);
    const orderId = str(b.order_id) ?? `order_${digits(6)}${randomFrom(SESSION_ALPHABET, 20)}`;
    if (!/^[A-Za-z0-9_-]{3,50}$/.test(orderId)) throw new CfBad(400, 'order_id : should be alphanumeric with _ and - only, 3 to 50 characters', 'order_id_invalid');
    if (this.order(orderId)) throw new CfBad(409, 'order with same id is already present', 'order_already_exists');
    const meta = obj(b.order_meta);
    const expiryInput = str(b.order_expiry_time);
    const expiryMs = expiryInput && Number.isFinite(Date.parse(expiryInput)) ? Date.parse(expiryInput) : this.now() + 30 * 86_400_000;
    if (expiryMs < this.now() + 15 * 60_000) throw new CfBad(400, 'order_expiry_time : should be at least 15 minutes from now', 'order_expiry_time_invalid');
    const sid = `session_${randomFrom(SESSION_ALPHABET, 72)}`;
    const order: Json = {
      cart_details: null,
      cf_order_id: digits(10),
      created_at: istIso(this.now()),
      customer_details: customer,
      entity: 'order',
      order_amount: amount,
      order_currency: currency,
      order_expiry_time: istIso(expiryMs),
      order_id: orderId,
      order_meta: {
        return_url: str(meta.return_url) ?? null,
        notify_url: str(meta.notify_url) ?? null,
        payment_methods: str(meta.payment_methods) ?? null,
      },
      order_note: str(b.order_note) ?? null,
      order_splits: Array.isArray(b.order_splits) ? b.order_splits : [],
      order_status: 'ACTIVE',
      order_tags: Object.keys(obj(b.order_tags)).length > 0 ? obj(b.order_tags) : null,
      payment_session_id: sid,
      terminal_data: null,
      _checkout_url: `${base}/_checkout/cashfree/session/${sid}`,
      _amount_paid: 0,
      _amount_refunded: 0,
    };
    this.put('cf_order', orderId, order);
    this.ctx.jobs.schedule('cf.order.expire', expiryMs - this.now(), { orderId });
    return order;
  }

  createFailOnce(b: Json): 'http500' | 'timeout' | undefined {
    const amount = numeric(b.order_amount);
    if (amount === undefined) return undefined;
    const paise = toPaise(amount);
    let outcome = amountPaymentOutcome(paise);
    if (outcome !== 'http500' && outcome !== 'timeout') {
      const armed = this.ctx.scenarios.consume(PROVIDER, 'order', { amount: paise, order_id: b.order_id });
      outcome = armed ? (armed.outcome as PaymentOutcome) : undefined;
    }
    if (outcome === 'http500') return this.ctx.scenarios.failOnce(`cf.order:${str(b.order_id) ?? paise}`) ? 'http500' : undefined;
    if (outcome === 'timeout') return 'timeout';
    return undefined;
  }

  private flowFor(order: Json, choice: PayChoice): { outcome: PaymentOutcome; code?: string } {
    if (choice.outcome === 'fail') {
      const code = choice.reason && CASHFREE_FAIL_REASONS[choice.reason] ? choice.reason : 'TRANSACTION_DECLINED';
      return { outcome: 'fail', code };
    }
    if (choice.outcome === 'drop') return { outcome: 'user_dropped' };
    if (choice.vpa === 'testfailure@gocash' || choice.vpa === 'failure@upi') return { outcome: 'fail', code: 'TRANSACTION_DECLINED' };
    if (choice.vpa === 'testinvalid@gocash') return { outcome: 'fail', code: 'INVALID_VPA' };
    const paise = toPaise(Number(order.order_amount));
    const byAmount = amountPaymentOutcome(paise);
    if (byAmount && byAmount !== 'http500' && byAmount !== 'timeout') return { outcome: byAmount, code: byAmount === 'fail' ? 'TRANSACTION_DECLINED' : undefined };
    const armed = this.ctx.scenarios.consume(PROVIDER, 'payment', {
      order_id: order.order_id,
      amount: paise,
      method: choice.method,
      vpa: choice.vpa,
      customer_id: obj(order.customer_details).customer_id,
    });
    if (armed) return { outcome: armed.outcome as PaymentOutcome, code: armed.reason };
    return { outcome: 'success' };
  }

  private paymentMethod(choice: PayChoice): { group: string; method: Json } {
    if (choice.method === 'card') {
      const num = choice.card?.number ?? '4706131211212123';
      return {
        group: 'credit_card',
        method: {
          card: {
            channel: 'link',
            card_number: `${num.slice(0, 6)}XXXXXX${num.slice(-4)}`,
            card_network: cardNetwork(num).toLowerCase().replace(/\s+/g, '_'),
            card_type: 'credit_card',
            card_sub_type: 'R',
            card_country: 'IN',
            card_bank_name: 'Others',
            card_network_reference_id: digits(12),
            instrument_id: null,
          },
        },
      };
    }
    if (choice.method === 'netbanking') {
      return { group: 'net_banking', method: { netbanking: { channel: 'link', netbanking_bank_code: '3333', netbanking_bank_name: 'TEST Bank' } } };
    }
    if (choice.method === 'wallet') return { group: 'wallet', method: { app: { channel: 'link', provider: choice.wallet ?? 'phonepe', phone: '9999999999' } } };
    return { group: 'upi', method: { upi: { channel: 'collect', upi_id: choice.vpa ?? 'testsuccess@gocash' } } };
  }

  private newPayment(order: Json, choice: PayChoice): Json {
    const pm = this.paymentMethod(choice);
    const id = digits(13);
    const amount = Number(order.order_amount) - Number(order._amount_paid ?? 0);
    return {
      auth_id: null,
      authorization: null,
      bank_reference: digits(10),
      cf_payment_id: id,
      entity: 'payment',
      error_details: null,
      international_payment: { international: false },
      is_captured: false,
      order_amount: order.order_amount,
      order_currency: order.order_currency,
      order_id: order.order_id,
      payment_amount: amount,
      payment_completion_time: null,
      payment_currency: order.order_currency,
      payment_gateway_details: {
        gateway_name: 'CASHFREE',
        gateway_order_id: String(order.cf_order_id),
        gateway_payment_id: id,
        gateway_order_reference_id: null,
        gateway_settlement: 'CASHFREE',
        gateway_status_code: null,
      },
      payment_group: pm.group,
      payment_message: 'Transaction pending',
      payment_method: pm.method,
      payment_offers: null,
      payment_status: 'PENDING',
      payment_surcharge: null,
      payment_time: istIso(this.now()),
    };
  }

  private webhookData(order: Json, p: Json): Json {
    const c = obj(order.customer_details);
    const data: Json = {
      order: { order_id: order.order_id, order_amount: order.order_amount, order_currency: order.order_currency, order_tags: order.order_tags ?? null },
      payment: {
        cf_payment_id: p.cf_payment_id,
        payment_status: p.payment_status,
        payment_amount: p.payment_amount,
        payment_currency: p.payment_currency,
        payment_message: p.payment_message,
        payment_time: p.payment_time,
        bank_reference: p.bank_reference,
        auth_id: p.auth_id,
        payment_method: p.payment_method,
        payment_group: p.payment_group,
        international_payment: p.international_payment,
        payment_surcharge: null,
      },
      customer_details: {
        customer_name: c.customer_name ?? null,
        customer_id: c.customer_id ?? null,
        customer_email: c.customer_email ?? null,
        customer_phone: c.customer_phone ?? null,
      },
      payment_gateway_details: p.payment_gateway_details,
      payment_offers: null,
    };
    if (p.error_details) data.error_details = p.error_details;
    return data;
  }

  private succeed(order: Json, p: Json, flow: PaymentOutcome, link?: Json): void {
    p.payment_status = 'SUCCESS';
    p.is_captured = true;
    p.payment_message = 'Simulated response message';
    p.payment_completion_time = istIso(this.now());
    this.put('cf_payment', String(p.cf_payment_id), p, String(order.order_id));
    order._amount_paid = Number(order._amount_paid ?? 0) + Number(p.payment_amount);
    if (Number(order._amount_paid) + 1e-9 >= Number(order.order_amount)) order.order_status = 'PAID';
    this.put('cf_order', String(order.order_id), order);
    const faults: Fault[] = flow === 'duplicate_webhook' ? ['duplicate'] : flow === 'reorder_webhook' ? ['reorder'] : [];
    this.ctx.webhooks.cashfree('cashfree', 'PAYMENT_SUCCESS_WEBHOOK', this.webhookData(order, p), {
      entityType: 'cf_order',
      entityId: String(order.order_id),
      suppress: flow === 'no_webhook',
      faults,
    });
    if (link) this.markLinkPaid(link, order, p, flow === 'no_webhook');
  }

  private fail(order: Json, p: Json, code: string, suppress = false): { code: string; message: string; type: string } {
    const r = CASHFREE_FAIL_REASONS[code] ?? CASHFREE_FAIL_REASONS.TRANSACTION_DECLINED;
    p.payment_status = 'FAILED';
    p.payment_message = r.description;
    p.payment_completion_time = istIso(this.now());
    p.error_details = {
      error_code: r.code,
      error_description: r.description,
      error_reason: r.reason,
      error_source: r.source,
      error_code_raw: r.code,
      error_description_raw: r.description,
      error_subcode_raw: null,
    };
    this.put('cf_payment', String(p.cf_payment_id), p, String(order.order_id));
    this.ctx.webhooks.cashfree('cashfree', 'PAYMENT_FAILED_WEBHOOK', this.webhookData(order, p), { entityType: 'cf_order', entityId: String(order.order_id), suppress });
    return { code: r.code.toLowerCase(), message: r.description, type: 'payment_error' };
  }

  private drop(order: Json, p: Json): void {
    p.payment_status = 'USER_DROPPED';
    p.payment_message = 'User dropped and did not complete the two factor authentication';
    this.put('cf_payment', String(p.cf_payment_id), p, String(order.order_id));
    this.ctx.webhooks.cashfree('cashfree', 'PAYMENT_USER_DROPPED_WEBHOOK', this.webhookData(order, p), { entityType: 'cf_order', entityId: String(order.order_id) });
  }

  returnUrl(order: Json): string | undefined {
    const r = str(obj(order.order_meta).return_url);
    return r ? r.replace(/\{order_id\}/g, encodeURIComponent(String(order.order_id))) : undefined;
  }

  pay(sessionId: string, raw: Json, opts: { link?: Json } = {}): CfPayResult {
    const order = this.orderBySession(sessionId);
    if (!order) return { ok: false, error: { code: 'payment_session_id_invalid', message: 'payment_session_id is not present or is invalid', type: 'request_failed' } };
    if (order.order_status !== 'ACTIVE') {
      return { ok: false, order, returnUrl: this.returnUrl(order), error: { code: 'order_not_active', message: `order is ${String(order.order_status)}`, type: 'invalid_request_error' } };
    }
    const choice = parseChoice(raw);
    if (choice.outcome === 'dismiss') return { ok: false, dismissed: true, order, error: { code: 'payment_cancelled', message: 'User closed the checkout', type: 'user_aborted' } };
    const flow = this.flowFor(order, choice);
    const p = this.newPayment(order, choice);
    this.put('cf_payment', String(p.cf_payment_id), p, String(order.order_id));
    const returnUrl = this.returnUrl(order);
    if (flow.outcome === 'user_dropped') {
      this.drop(order, p);
      return { ok: false, order, payment: p, returnUrl, error: { code: 'payment_dropped', message: String(p.payment_message), type: 'user_aborted' } };
    }
    if (flow.outcome === 'fail') {
      const error = this.fail(order, p, flow.code ?? 'TRANSACTION_DECLINED');
      return { ok: false, order, payment: p, returnUrl, error };
    }
    if (flow.outcome === 'pending_success' || flow.outcome === 'pending_fail') {
      this.ctx.jobs.schedule('cf.payment.resolve', this.ctx.settings.get().pendingMs, {
        paymentId: p.cf_payment_id,
        to: flow.outcome === 'pending_success' ? 'success' : 'fail',
        code: flow.code ?? 'TIMED_OUT',
        linkId: opts.link?.link_id ?? null,
      });
      return { ok: true, pending: true, order, payment: p, returnUrl, message: 'Payment is pending' };
    }
    this.succeed(order, p, flow.outcome, opts.link);
    return { ok: true, order, payment: p, returnUrl, message: String(p.payment_message) };
  }

  resolvePending(paymentId: string, to: 'success' | 'fail', code?: string): Json | undefined {
    const p = this.ctx.store.get('cf_payment', paymentId);
    if (!p || p.payment_status !== 'PENDING') return p;
    const order = this.order(String(p.order_id));
    if (!order) return p;
    const link = order._link_id ? this.ctx.store.get('cf_link', String(order._link_id)) : undefined;
    if (to === 'success') this.succeed(order, p, 'success', link);
    else this.fail(order, p, code ?? 'TIMED_OUT');
    return p;
  }

  setOrderStatus(orderId: string, status: 'EXPIRED' | 'TERMINATED'): Json {
    const order = this.order(orderId);
    if (!order) throw new CfBad(404, 'order not found for this merchant', 'order_not_found');
    if (order.order_status !== 'ACTIVE') throw new CfBad(400, `order is already ${String(order.order_status)}`, 'order_not_active');
    order.order_status = status;
    this.put('cf_order', orderId, order);
    for (const p of this.ctx.store.list('cf_payment', (x) => x.order_id === orderId && x.payment_status === 'PENDING')) {
      p.payment_status = 'CANCELLED';
      p.payment_message = `Order ${status.toLowerCase()}`;
      this.put('cf_payment', String(p.cf_payment_id), p, orderId);
    }
    return order;
  }

  createRefund(orderId: string, b: Json, idemKey?: string): Json {
    const order = this.order(orderId);
    if (!order) throw new CfBad(404, 'order not found for this merchant', 'order_not_found');
    if (order.order_status !== 'PAID') throw new CfBad(400, 'refund can only be initiated for a paid order', 'order_not_paid');
    const amount = numeric(b.refund_amount);
    if (amount === undefined) throw new CfBad(400, 'refund_amount : is missing in the request', 'refund_amount_missing');
    if (amount < 1) throw new CfBad(400, 'refund_amount : should be greater than or equal to 1.00', 'refund_amount_invalid');
    const refundId = requireStr(b, 'refund_id');
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(refundId)) throw new CfBad(400, 'refund_id : invalid value provided', 'refund_id_invalid');
    if (this.ctx.store.get('cf_refund', `${orderId}:${refundId}`)) throw new CfBad(409, 'refund with same refund_id already exists', 'refund_already_exists');
    const remaining = Number(order.order_amount) - Number(order._amount_refunded ?? 0);
    if (amount - remaining > 1e-9) throw new CfBad(400, 'refund_amount : should be less than or equal to the order amount', 'refund_amount_invalid');
    const paise = toPaise(amount);
    let outcome: RefundOutcome = amountRefundOutcome(paise) ?? 'processed';
    if (outcome === 'processed') {
      const armed = this.ctx.scenarios.consume(PROVIDER, 'refund', { order_id: orderId, refund_id: refundId, amount: paise });
      if (armed) outcome = armed.outcome as RefundOutcome;
    }
    if (outcome === 'http500' && this.ctx.scenarios.failOnce(`cf.refund:${orderId}:${idemKey ?? refundId}`)) {
      throw new CfBad(500, 'internal server error, please retry', 'internal_error', 'api_error');
    }
    const payment = this.ctx.store.find('cf_payment', (p) => p.order_id === orderId && p.payment_status === 'SUCCESS');
    const speed = (str(b.refund_speed) ?? 'STANDARD').toUpperCase() === 'INSTANT' ? 'INSTANT' : 'STANDARD';
    const r: Json = {
      cf_payment_id: payment?.cf_payment_id ?? null,
      cf_refund_id: digits(8),
      created_at: istIso(this.now()),
      entity: 'refund',
      forex_conversion_handling_charge: null,
      forex_conversion_handling_tax: null,
      metadata: null,
      order_id: orderId,
      processed_at: null,
      refund_amount: amount,
      refund_arn: null,
      refund_charge: 0,
      refund_currency: order.order_currency,
      refund_id: refundId,
      refund_mode: speed,
      refund_note: str(b.refund_note) ?? null,
      refund_speed: { requested: speed, accepted: speed, processed: null, message: null },
      refund_splits: [],
      refund_status: 'PENDING',
      refund_type: 'MERCHANT_INITIATED',
      status_description: 'In Progress',
    };
    this.put('cf_refund', `${orderId}:${refundId}`, r, orderId);
    order._amount_refunded = Number(order._amount_refunded ?? 0) + amount;
    this.put('cf_order', orderId, order);
    const s = this.ctx.settings.get();
    const delay = outcome === 'pending_processed' || outcome === 'pending_failed' ? s.pendingMs : s.lifecycleStepMs;
    this.ctx.jobs.schedule('cf.refund.finish', delay, {
      key: `${orderId}:${refundId}`,
      to: outcome === 'failed' || outcome === 'pending_failed' ? 'CANCELLED' : 'SUCCESS',
      suppress: outcome === 'no_webhook',
      duplicate: outcome === 'duplicate_webhook',
    });
    return r;
  }

  finishRefund(key: string, to: 'SUCCESS' | 'CANCELLED', opts: { suppress?: boolean; duplicate?: boolean } = {}): Json {
    const r = this.ctx.store.get('cf_refund', key);
    if (!r) throw new CfBad(404, 'refund not found', 'refund_not_found');
    if (r.refund_status !== 'PENDING' && r.refund_status !== 'ONHOLD') return r;
    r.refund_status = to;
    r.processed_at = istIso(this.now());
    if (to === 'SUCCESS') {
      r.refund_arn = digits(12);
      r.status_description = 'Refund processed successfully';
      r.refund_speed = { ...obj(r.refund_speed), processed: obj(r.refund_speed).accepted ?? 'STANDARD', message: null };
    } else {
      r.status_description = 'Refund cancelled';
      const order = this.order(String(r.order_id));
      if (order) {
        order._amount_refunded = Math.max(0, Number(order._amount_refunded ?? 0) - Number(r.refund_amount));
        this.put('cf_order', String(order.order_id), order);
      }
    }
    this.put('cf_refund', key, r);
    this.ctx.webhooks.cashfree('cashfree', 'REFUND_STATUS_WEBHOOK', { refund: r }, {
      entityType: 'cf_refund',
      entityId: key,
      suppress: opts.suppress,
      faults: opts.duplicate ? ['duplicate'] : [],
    });
    return r;
  }

  createLink(b: Json, base: string): Json {
    const linkId = requireStr(b, 'link_id');
    if (!/^[A-Za-z0-9_-]{1,50}$/.test(linkId)) throw new CfBad(400, 'link_id : invalid value provided', 'link_id_invalid');
    if (this.ctx.store.get('cf_link', linkId)) throw new CfBad(409, 'link_id already exists', 'link_id_already_exists');
    const amount = numeric(b.link_amount);
    if (amount === undefined) throw new CfBad(400, 'link_amount : is missing in the request', 'link_amount_missing');
    if (amount < 1) throw new CfBad(400, 'link_amount : should be greater than or equal to 1.00', 'link_amount_invalid');
    const currency = requireStr(b, 'link_currency');
    if (currency !== 'INR') throw new CfBad(400, 'link_currency : invalid value provided', 'link_currency_invalid');
    const purpose = requireStr(b, 'link_purpose');
    const c = obj(b.customer_details);
    const phone = str(c.customer_phone);
    if (!phone) throw new CfBad(400, 'customer_details.customer_phone : is missing in the request', 'customer_details.customer_phone_missing');
    if (!normalizePhone(phone)) throw new CfBad(400, 'customer_details.customer_phone : invalid value provided', 'customer_details.customer_phone_invalid');
    const expiryInput = str(b.link_expiry_time);
    const expiryMs = expiryInput && Number.isFinite(Date.parse(expiryInput)) ? Date.parse(expiryInput) : this.now() + 30 * 86_400_000;
    if (expiryMs <= this.now()) throw new CfBad(400, 'link_expiry_time : should be in the future', 'link_expiry_time_invalid');
    const notify = obj(b.link_notify);
    const meta = obj(b.link_meta);
    const link: Json = {
      cf_link_id: digits(7),
      customer_details: {
        customer_name: str(c.customer_name) ?? null,
        customer_phone: phone,
        customer_email: str(c.customer_email) ?? null,
      },
      enable_invoice: false,
      entity: 'link',
      link_amount: amount,
      link_amount_paid: 0,
      link_auto_reminders: b.link_auto_reminders === true,
      link_created_at: istIso(this.now()),
      link_currency: currency,
      link_expiry_time: istIso(expiryMs),
      link_id: linkId,
      link_meta: {
        notify_url: str(meta.notify_url) ?? null,
        payment_methods: str(meta.payment_methods) ?? null,
        return_url: str(meta.return_url) ?? null,
        upi_intent: meta.upi_intent === true ? 'true' : 'false',
      },
      link_minimum_partial_amount: numeric(b.link_minimum_partial_amount) ?? null,
      link_notes: Object.keys(obj(b.link_notes)).length > 0 ? obj(b.link_notes) : null,
      link_notify: { send_email: notify.send_email === true, send_sms: notify.send_sms === true },
      link_partial_payments: b.link_partial_payments === true,
      link_purpose: purpose,
      link_qrcode: null,
      link_status: 'ACTIVE',
      link_url: `${base}/_checkout/cashfree/link/${encodeURIComponent(linkId)}`,
      order_splits: [],
      terms_and_conditions: str(b.terms_and_conditions) ?? null,
      thank_you_msg: str(b.thank_you_msg) ?? null,
    };
    this.put('cf_link', linkId, link);
    this.ctx.jobs.schedule('cf.link.expire', expiryMs - this.now(), { linkId });
    return link;
  }

  linkOrder(link: Json, base: string): Json {
    const current = str(link._order_id) ? this.order(String(link._order_id)) : undefined;
    if (current && current.order_status === 'ACTIVE') return current;
    const c = obj(link.customer_details);
    const due = Math.round((Number(link.link_amount) - Number(link.link_amount_paid ?? 0)) * 100) / 100;
    const order = this.createOrder(
      {
        order_id: `CFPay_${String(link.link_id).slice(0, 30)}_${randomFrom(SESSION_ALPHABET, 8)}`,
        order_amount: due,
        order_currency: link.link_currency,
        customer_details: { customer_id: `cust_${normalizePhone(c.customer_phone) ?? 'link'}`, customer_phone: c.customer_phone, customer_name: c.customer_name, customer_email: c.customer_email },
        order_meta: { return_url: obj(link.link_meta).return_url ?? undefined },
        order_tags: { link_id: String(link.link_id), cf_link_id: String(link.cf_link_id) },
      },
      base,
    );
    order._link_id = link.link_id;
    this.put('cf_order', String(order.order_id), order);
    link._order_id = order.order_id;
    link._order_ids = [...((link._order_ids as string[]) ?? []), String(order.order_id)];
    this.put('cf_link', String(link.link_id), link);
    return order;
  }

  payLink(linkId: string, raw: Json, base: string): CfPayResult & { link?: Json } {
    const link = this.ctx.store.get('cf_link', linkId);
    if (!link) return { ok: false, error: { code: 'link_not_found', message: 'link does not exist', type: 'invalid_request_error' } };
    if (link.link_status !== 'ACTIVE' && link.link_status !== 'PARTIALLY_PAID') {
      return { ok: false, link, error: { code: 'link_not_active', message: `link is ${String(link.link_status)}`, type: 'invalid_request_error' } };
    }
    const order = this.linkOrder(link, base);
    const result = this.pay(String(order.payment_session_id), raw, { link });
    const fresh = this.ctx.store.get('cf_link', linkId) ?? link;
    const ret = str(obj(fresh.link_meta).return_url);
    return { ...result, link: fresh, returnUrl: ret ? ret.replace(/\{link_id\}/g, encodeURIComponent(linkId)) : result.returnUrl };
  }

  private markLinkPaid(link: Json, order: Json, p: Json, suppress: boolean): void {
    link.link_amount_paid = Math.round((Number(link.link_amount_paid ?? 0) + Number(p.payment_amount)) * 100) / 100;
    link.link_status = Number(link.link_amount_paid) + 1e-9 >= Number(link.link_amount) ? 'PAID' : 'PARTIALLY_PAID';
    this.put('cf_link', String(link.link_id), link);
    this.emitLinkEvent(link, order, suppress);
  }

  private emitLinkEvent(link: Json, order: Json | undefined, suppress = false): void {
    const data: Json = { ...link };
    if (order) {
      data.order = {
        order_amount: order.order_amount,
        order_id: order.order_id,
        order_expiry_time: order.order_expiry_time,
        order_hash: randomFrom(SESSION_ALPHABET, 20),
        transaction_amount: order.order_amount,
        transaction_id: Number(this.ctx.store.find('cf_payment', (x) => x.order_id === order.order_id && x.payment_status === 'SUCCESS')?.cf_payment_id ?? 0),
        transaction_status: order.order_status === 'PAID' ? 'SUCCESS' : 'PENDING',
      };
    }
    this.ctx.webhooks.cashfree('cashfree', 'PAYMENT_LINK_EVENT', data, { entityType: 'cf_link', entityId: String(link.link_id), suppress, extraDelayMs: 300 }, { version: 1 });
  }

  setLinkStatus(linkId: string, status: 'CANCELLED' | 'EXPIRED'): Json {
    const link = this.ctx.store.get('cf_link', linkId);
    if (!link) throw new CfBad(404, 'link does not exist', 'link_not_found');
    if (link.link_status !== 'ACTIVE' && link.link_status !== 'PARTIALLY_PAID') {
      throw new CfBad(400, `link is already ${String(link.link_status)}`, 'link_not_active');
    }
    link.link_status = status;
    this.put('cf_link', linkId, link);
    const order = str(link._order_id) ? this.order(String(link._order_id)) : undefined;
    if (order && order.order_status === 'ACTIVE') this.setOrderStatus(String(order.order_id), 'TERMINATED');
    this.emitLinkEvent(link, undefined);
    return link;
  }
}

export function registerCashfreePg(app: FastifyInstance, ctx: Ctx): CashfreePgService {
  const svc = new CashfreePgService(ctx);
  const creds = ctx.cfg.credentials.cashfreePg;

  ctx.jobs.register('cf.payment.resolve', (d) => {
    svc.resolvePending(String(d.paymentId), d.to === 'success' ? 'success' : 'fail', str(d.code));
  });
  ctx.jobs.register('cf.refund.finish', (d) => {
    svc.finishRefund(String(d.key), d.to === 'CANCELLED' ? 'CANCELLED' : 'SUCCESS', { suppress: d.suppress === true, duplicate: d.duplicate === true });
  });
  ctx.jobs.register('cf.order.expire', (d) => {
    const o = svc.order(String(d.orderId));
    if (o && o.order_status === 'ACTIVE') svc.setOrderStatus(String(d.orderId), 'EXPIRED');
  });
  ctx.jobs.register('cf.link.expire', (d) => {
    const l = ctx.store.get('cf_link', String(d.linkId));
    if (l && (l.link_status === 'ACTIVE' || l.link_status === 'PARTIALLY_PAID')) svc.setLinkStatus(String(d.linkId), 'EXPIRED');
  });

  ctx.transitions.register('cf_order', 'pay', (id, b) => {
    const o = svc.order(id);
    if (!o) throw new CfBad(404, 'order not found for this merchant', 'order_not_found');
    return svc.pay(String(o.payment_session_id), { ...b, outcome: 'success' });
  });
  ctx.transitions.register('cf_order', 'fail', (id, b) => {
    const o = svc.order(id);
    if (!o) throw new CfBad(404, 'order not found for this merchant', 'order_not_found');
    return svc.pay(String(o.payment_session_id), { ...b, outcome: 'fail', reason: str(b.reason) ?? 'TRANSACTION_DECLINED' });
  });
  ctx.transitions.register('cf_order', 'drop', (id) => {
    const o = svc.order(id);
    if (!o) throw new CfBad(404, 'order not found for this merchant', 'order_not_found');
    return svc.pay(String(o.payment_session_id), { outcome: 'drop' });
  });
  ctx.transitions.register('cf_order', 'expire', (id) => svc.setOrderStatus(id, 'EXPIRED'));
  ctx.transitions.register('cf_order', 'terminate', (id) => svc.setOrderStatus(id, 'TERMINATED'));
  ctx.transitions.register('cf_payment', 'succeed', (id) => svc.resolvePending(id, 'success'));
  ctx.transitions.register('cf_payment', 'fail', (id, b) => svc.resolvePending(id, 'fail', str(b.reason)));
  ctx.transitions.register('cf_refund', 'success', (id) => svc.finishRefund(id, 'SUCCESS'));
  ctx.transitions.register('cf_refund', 'cancel', (id) => svc.finishRefund(id, 'CANCELLED'));
  ctx.transitions.register('cf_link', 'pay', (id, b) => svc.payLink(id, { ...b, outcome: 'success' }, ctx.cfg.publicBase ?? `http://localhost:${ctx.cfg.port}`));
  ctx.transitions.register('cf_link', 'cancel', (id) => svc.setLinkStatus(id, 'CANCELLED'));
  ctx.transitions.register('cf_link', 'expire', (id) => svc.setLinkStatus(id, 'EXPIRED'));

  type H = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown;
  const pg = (fn: H): H => async (req, reply) => {
    if (!cashfreeHeaderAuth(ctx, req, reply, [{ id: creds.appId, secret: creds.secretKey }], { status: 401, message: 'authentication Failed', code: 'request_failed', type: 'authentication_error' })) {
      return reply;
    }
    if (!header(req, 'x-api-version')) return cfError(reply, 400, 'x-api-version : is missing in the request', 'request_failed', 'invalid_request_error');
    try {
      return await fn(req, reply);
    } catch (e) {
      if (e instanceof CfBad) return cfError(reply, e.status, e.message, e.code, e.type);
      throw e;
    }
  };

  const idempotent = (scope: string, req: FastifyRequest, payload: unknown): { replay?: Json; key?: string } => {
    const key = header(req, 'x-idempotency-key');
    if (!key) return {};
    const rec = idemLookup(ctx, scope, key);
    if (!rec) return { key };
    if (!idemMatches(rec, payload)) throw new CfBad(422, 'request with same idempotency key but different payload received', 'idempotency_error');
    const cur = rec.entityType && rec.entityId ? ctx.store.get(rec.entityType, rec.entityId) : undefined;
    return { replay: cur ?? (rec.response as Json), key };
  };

  app.post('/pg/orders', pg(async (req, reply) => {
    const b = body(req);
    const idem = idempotent('cf.order', req, b);
    if (idem.replay) {
      req.scenario = 'idempotent_replay';
      return sendCf(reply, 200, idem.replay);
    }
    const fault = svc.createFailOnce(b);
    if (fault === 'http500') {
      req.scenario = 'http500';
      return cfError(reply, 500, 'internal server error, please retry', 'internal_error', 'api_error');
    }
    if (fault === 'timeout') {
      req.scenario = 'timeout';
      await sleep(ctx.settings.get().timeoutSleepMs);
    }
    const order = svc.createOrder(b, origin(ctx, req));
    if (idem.key) idemSave(ctx, 'cf.order', idem.key, b, { status: 200, response: order, entityType: 'cf_order', entityId: String(order.order_id) });
    return sendCf(reply, 200, order);
  }));

  app.get('/pg/orders/:order_id', pg((req, reply) => {
    const o = svc.order(params(req).order_id);
    return o ? sendCf(reply, 200, o) : cfError(reply, 404, 'order not found for this merchant', 'order_not_found');
  }));

  app.patch('/pg/orders/:order_id', pg((req, reply) => {
    const id = params(req).order_id;
    if (!svc.order(id)) return cfError(reply, 404, 'order not found for this merchant', 'order_not_found');
    const status = str(body(req).order_status);
    if (status !== 'TERMINATED') throw new CfBad(400, 'order_status : invalid value provided', 'order_status_invalid');
    return sendCf(reply, 200, svc.setOrderStatus(id, 'TERMINATED'));
  }));

  app.post('/pg/orders/:order_id/terminate', pg((req, reply) => {
    const id = params(req).order_id;
    if (!svc.order(id)) return cfError(reply, 404, 'order not found for this merchant', 'order_not_found');
    return sendCf(reply, 200, svc.setOrderStatus(id, 'TERMINATED'));
  }));

  app.get('/pg/orders/:order_id/payments', pg((req, reply) => {
    const id = params(req).order_id;
    if (!svc.order(id)) return cfError(reply, 404, 'order not found for this merchant', 'order_not_found');
    return sendCf(reply, 200, ctx.store.list('cf_payment', (p) => p.order_id === id));
  }));

  app.get('/pg/orders/:order_id/payments/:cf_payment_id', pg((req, reply) => {
    const { order_id, cf_payment_id } = params(req);
    const p = ctx.store.get('cf_payment', cf_payment_id);
    return p && p.order_id === order_id ? sendCf(reply, 200, p) : cfError(reply, 404, 'payment not found for this order', 'payment_not_found');
  }));

  app.post('/pg/orders/:order_id/refunds', pg((req, reply) => {
    const id = params(req).order_id;
    const b = body(req);
    const idem = idempotent('cf.refund', req, { id, ...b });
    if (idem.replay) return sendCf(reply, 200, idem.replay);
    const r = svc.createRefund(id, b, idem.key);
    if (idem.key) idemSave(ctx, 'cf.refund', idem.key, { id, ...b }, { status: 200, response: r, entityType: 'cf_refund', entityId: `${id}:${String(r.refund_id)}` });
    return sendCf(reply, 200, r);
  }));

  app.get('/pg/orders/:order_id/refunds', pg((req, reply) => {
    const id = params(req).order_id;
    if (!svc.order(id)) return cfError(reply, 404, 'order not found for this merchant', 'order_not_found');
    return sendCf(reply, 200, ctx.store.list('cf_refund', (r) => r.order_id === id));
  }));

  app.get('/pg/orders/:order_id/refunds/:refund_id', pg((req, reply) => {
    const { order_id, refund_id } = params(req);
    const r = ctx.store.get('cf_refund', `${order_id}:${refund_id}`);
    return r ? sendCf(reply, 200, r) : cfError(reply, 404, 'refund not found', 'refund_not_found');
  }));

  app.post('/pg/links', pg((req, reply) => {
    const b = body(req);
    const idem = idempotent('cf.link', req, b);
    if (idem.replay) return sendCf(reply, 200, idem.replay);
    const link = svc.createLink(b, origin(ctx, req));
    if (idem.key) idemSave(ctx, 'cf.link', idem.key, b, { status: 200, response: link, entityType: 'cf_link', entityId: String(link.link_id) });
    return sendCf(reply, 200, link);
  }));

  app.get('/pg/links/:link_id', pg((req, reply) => {
    const l = ctx.store.get('cf_link', params(req).link_id);
    return l ? sendCf(reply, 200, l) : cfError(reply, 404, 'link does not exist', 'link_not_found');
  }));

  app.post('/pg/links/:link_id/cancel', pg((req, reply) => {
    if (!ctx.store.get('cf_link', params(req).link_id)) return cfError(reply, 404, 'link does not exist', 'link_not_found');
    return sendCf(reply, 200, svc.setLinkStatus(params(req).link_id, 'CANCELLED'));
  }));

  app.get('/pg/links/:link_id/orders', pg((req, reply) => {
    const l = ctx.store.get('cf_link', params(req).link_id);
    if (!l) return cfError(reply, 404, 'link does not exist', 'link_not_found');
    const ids = (l._order_ids as string[]) ?? [];
    return sendCf(reply, 200, ids.map((id) => svc.order(id)).filter((o): o is Json => !!o).reverse());
  }));

  app.post('/pg/orders/sessions', pg((req, reply) => {
    const b = body(req);
    const sid = str(b.payment_session_id);
    if (!sid || !svc.orderBySession(sid)) throw new CfBad(400, 'payment_session_id : invalid value provided', 'payment_session_id_invalid');
    const order = svc.orderBySession(sid) as Json;
    return sendCf(reply, 200, {
      action: 'custom',
      cf_payment_id: null,
      channel: 'link',
      data: { url: String(order._checkout_url), payload: null, content_type: null, method: 'GET' },
      payment_amount: order.order_amount,
      payment_method: Object.keys(obj(b.payment_method))[0] ?? 'link',
    });
  }));

  return svc;
}
