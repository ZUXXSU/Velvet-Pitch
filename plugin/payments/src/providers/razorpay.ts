import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  body,
  collection,
  header,
  idemLookup,
  idemMatches,
  idemSave,
  origin,
  pageOf,
  params,
  query,
  razorpayAuth,
  razorpaySecretForKey,
  rzpError,
  rzpNotFound,
  sendRzp,
  type Ctx,
} from '../context.js';
import {
  RAZORPAY_FAILURE_CARDS,
  RAZORPAY_FAIL_REASONS,
  amountPaymentOutcome,
  amountRefundOutcome,
  type PaymentOutcome,
  type RefundOutcome,
} from '../scenarios.js';
import { digits, hmacHex, int, istDate, obj, rid, sleep, str, unix, alnumUpper, type Json } from '../util.js';
import type { Fault } from '../webhooks.js';
import { cardIssuer, cardNetwork, isInternationalCard, parseChoice, type PayChoice } from './common.js';

const PROVIDER = 'razorpay';

export class RzpBad extends Error {
  constructor(
    message: string,
    readonly field?: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export type RzpPayResult =
  | { ok: true; pending: boolean; payment: Json; order: Json; handler: Record<string, string> }
  | { ok: false; dismissed?: boolean; error: Json; payment?: Json; order?: Json };

interface Flow {
  outcome: PaymentOutcome;
  reason?: string;
}

function notesOf(v: unknown): Json | unknown[] {
  const o = obj(v);
  return Object.keys(o).length > 0 ? o : [];
}

export class RazorpayService {
  constructor(private readonly ctx: Ctx) {}

  private nowS(): number {
    return unix(this.ctx.clock.now());
  }

  private put(type: string, d: Json, parentId?: string): Json {
    return this.ctx.store.put(type, String(d.id), d, { provider: PROVIDER, parentId });
  }

  order(id: string): Json | undefined {
    return this.ctx.store.get('rzp_order', id);
  }

  payment(id: string): Json | undefined {
    return this.ctx.store.get('rzp_payment', id);
  }

  createOrder(b: Json, keyId: string | undefined): Json {
    const amount = int(b.amount);
    if (amount === undefined) throw new RzpBad('The amount field is required.', 'amount');
    if (amount < 100) throw new RzpBad('The amount must be atleast INR 1.00', 'amount');
    const currency = str(b.currency);
    if (!currency) throw new RzpBad('The currency field is required.', 'currency');
    if (currency !== 'INR') throw new RzpBad('Currency is not supported', 'currency');
    const receipt = str(b.receipt);
    if (receipt && receipt.length > 40) throw new RzpBad('The receipt may not be greater than 40 characters.', 'receipt');
    const notes = obj(b.notes);
    if (Object.keys(notes).length > 15) throw new RzpBad('Number of fields in notes should be less than or equal to 15', 'notes');
    const pc = b.payment_capture;
    const auto = !(pc === 0 || pc === '0' || pc === false || pc === 'false');
    const order: Json = {
      id: rid('order'),
      entity: 'order',
      amount,
      amount_paid: 0,
      amount_due: amount,
      currency,
      receipt: receipt ?? null,
      offer_id: null,
      status: 'created',
      attempts: 0,
      notes: notesOf(notes),
      created_at: this.nowS(),
      _auto_capture: auto,
      _key_id: keyId,
      _partial: b.partial_payment === true || b.partial_payment === 1 || b.partial_payment === '1',
    };
    return this.put('rzp_order', order);
  }

  private flowFor(order: Json, choice: PayChoice): Flow {
    if (choice.outcome === 'fail') return { outcome: 'fail', reason: choice.reason && RAZORPAY_FAIL_REASONS[choice.reason] ? choice.reason : 'payment_failed' };
    if (choice.outcome === 'dismiss' || choice.outcome === 'drop') return { outcome: 'user_dropped' };
    if (choice.card && RAZORPAY_FAILURE_CARDS[choice.card.number]) return { outcome: 'fail', reason: RAZORPAY_FAILURE_CARDS[choice.card.number] };
    if (choice.vpa === 'failure@razorpay') return { outcome: 'fail', reason: 'payment_failed' };
    if (choice.method === 'card' && choice.card && choice.card.number.length < 12) return { outcome: 'fail', reason: 'card_number_invalid' };
    const amount = Number(order.amount);
    const byAmount = amountPaymentOutcome(amount);
    if (byAmount && byAmount !== 'http500' && byAmount !== 'timeout') return { outcome: byAmount, reason: byAmount === 'fail' ? 'payment_failed' : undefined };
    const armed = this.ctx.scenarios.consume(PROVIDER, 'payment', {
      order_id: order.id,
      amount,
      method: choice.method,
      vpa: choice.vpa,
      email: choice.email,
      contact: choice.contact,
      receipt: order.receipt,
    });
    if (armed) return { outcome: armed.outcome as PaymentOutcome, reason: armed.reason };
    return { outcome: 'success' };
  }

  private newPayment(order: Json, choice: PayChoice, description?: string): Json {
    const method = choice.method === 'card' || choice.method === 'netbanking' || choice.method === 'wallet' ? choice.method : 'upi';
    const cardNum = choice.card?.number ?? '4100280000001007';
    const card =
      method === 'card'
        ? {
            id: rid('card'),
            entity: 'card',
            name: choice.card?.name ?? 'Test Card',
            last4: cardNum.slice(-4),
            network: cardNetwork(cardNum),
            type: 'credit',
            issuer: cardIssuer(cardNum),
            international: isInternationalCard(cardNum),
            emi: false,
            sub_type: 'consumer',
            token_iin: null,
          }
        : undefined;
    const p: Json = {
      id: rid('pay'),
      entity: 'payment',
      amount: Number(order.amount_due ?? order.amount),
      currency: order.currency ?? 'INR',
      status: 'created',
      order_id: order.id,
      invoice_id: null,
      international: card ? card.international : false,
      method,
      amount_refunded: 0,
      refund_status: null,
      captured: false,
      description: description ?? null,
      card_id: card ? card.id : null,
      bank: method === 'netbanking' ? (choice.bank ?? 'HDFC') : null,
      wallet: method === 'wallet' ? (choice.wallet ?? 'paytm') : null,
      vpa: method === 'upi' ? (choice.vpa ?? 'success@razorpay') : null,
      email: choice.email ?? 'void@razorpay.com',
      contact: choice.contact ?? '+919000090000',
      notes: order.notes ?? [],
      fee: null,
      tax: null,
      error_code: null,
      error_description: null,
      error_source: null,
      error_step: null,
      error_reason: null,
      acquirer_data: {},
      created_at: this.nowS(),
    };
    if (card) p.card = card;
    if (method === 'upi') p.upi = { payer_account_type: 'bank_account', vpa: p.vpa };
    return p;
  }

  private acquirer(p: Json): Json {
    if (p.method === 'upi') return { rrn: digits(12), upi_transaction_id: alnumUpper(32) };
    if (p.method === 'card') return { auth_code: digits(6) };
    if (p.method === 'netbanking') return { bank_transaction_id: digits(10) };
    if (p.method === 'bank_transfer') return { rrn: digits(12) };
    return { transaction_id: null };
  }

  private authorize(p: Json, order: Json | undefined): void {
    const amount = Number(p.amount);
    p.status = 'authorized';
    p.fee = Math.round(amount * 0.0236);
    p.tax = Math.round(amount * 0.0036);
    p.acquirer_data = this.acquirer(p);
    this.put('rzp_payment', p, str(p.order_id));
    if (order) {
      order.status = 'attempted';
      this.put('rzp_order', order);
    }
  }

  private captureInternal(p: Json, order: Json | undefined): void {
    p.status = 'captured';
    p.captured = true;
    p._captured_at = this.nowS();
    this.put('rzp_payment', p, str(p.order_id));
    if (order) {
      const paid = Number(order.amount_paid ?? 0) + Number(p.amount);
      order.amount_paid = paid;
      order.amount_due = Math.max(0, Number(order.amount) - paid);
      order.status = order.amount_due === 0 ? 'paid' : 'attempted';
      this.put('rzp_order', order);
    }
    this.scheduleSettlement();
  }

  private failInternal(p: Json, order: Json | undefined, reasonKey: string): Json {
    const r = RAZORPAY_FAIL_REASONS[reasonKey] ?? RAZORPAY_FAIL_REASONS.payment_failed;
    p.status = 'failed';
    p.error_code = 'BAD_REQUEST_ERROR';
    p.error_description = r.description;
    p.error_source = r.source;
    p.error_step = r.step;
    p.error_reason = r.reason;
    this.put('rzp_payment', p, str(p.order_id));
    if (order && order.status === 'created') {
      order.status = 'attempted';
      this.put('rzp_order', order);
    }
    return {
      code: 'BAD_REQUEST_ERROR',
      description: r.description,
      source: r.source,
      step: r.step,
      reason: r.reason,
      metadata: { order_id: p.order_id ?? null, payment_id: p.id },
    };
  }

  private emitSuccess(p: Json, order: Json | undefined, flow: PaymentOutcome, extra?: { link?: Json }): void {
    const suppress = flow === 'no_webhook';
    const reorder = flow === 'reorder_webhook';
    const dup: Fault[] = flow === 'duplicate_webhook' ? ['duplicate'] : [];
    const meta = { entityType: 'rzp_payment', entityId: String(p.id), suppress };
    const authorized = { ...p, status: 'authorized', captured: false };
    this.ctx.webhooks.razorpay('razorpay', 'payment.authorized', { payment: authorized }, { ...meta, extraDelayMs: reorder ? 3000 : 0 });
    if (p.status === 'captured') {
      this.ctx.webhooks.razorpay('razorpay', 'payment.captured', { payment: p }, { ...meta, extraDelayMs: 300, faults: dup });
      if (order && order.status === 'paid') {
        this.ctx.webhooks.razorpay('razorpay', 'order.paid', { payment: p, order }, { ...meta, extraDelayMs: 600, faults: dup });
      }
    }
    if (extra?.link) {
      this.ctx.webhooks.razorpay('razorpay', 'payment_link.paid', { payment_link: extra.link, order: order ?? {}, payment: p }, { ...meta, extraDelayMs: 900, faults: dup });
    }
  }

  private completeSuccess(p: Json, order: Json | undefined, flow: PaymentOutcome, link?: Json): void {
    this.authorize(p, order);
    if (!order || order._auto_capture !== false) this.captureInternal(p, order);
    if (link) this.markLinkPaid(link, p, order);
    this.emitSuccess(p, order, flow, { link: link ? this.ctx.store.get('rzp_link', String(link.id)) : undefined });
  }

  private completeFailure(p: Json, order: Json | undefined, reasonKey: string, suppress = false): Json {
    const error = this.failInternal(p, order, reasonKey);
    this.ctx.webhooks.razorpay('razorpay', 'payment.failed', { payment: p }, { entityType: 'rzp_payment', entityId: String(p.id), suppress });
    return error;
  }

  handlerPayload(order: Json, p: Json, keyId: string | undefined): Record<string, string> {
    const secret = razorpaySecretForKey(this.ctx, keyId ?? str(order._key_id)) ?? this.ctx.cfg.credentials.razorpay.keySecret;
    return {
      razorpay_payment_id: String(p.id),
      razorpay_order_id: String(order.id),
      razorpay_signature: hmacHex(secret, `${order.id}|${p.id}`),
    };
  }

  pay(orderId: string, rawChoice: Json, keyId: string | undefined, opts: { description?: string; link?: Json } = {}): RzpPayResult {
    const order = this.order(orderId);
    if (!order) return { ok: false, error: this.err('The id provided does not exist', orderId) };
    if (order.status === 'paid') return { ok: false, error: this.err('Order has already been paid', orderId), order };
    const choice = parseChoice(rawChoice);
    const flow = this.flowFor(order, choice);
    if (flow.outcome === 'user_dropped') return { ok: false, dismissed: true, error: this.err('Payment processing cancelled by user', orderId, 'payment_cancelled'), order };
    order.attempts = Number(order.attempts ?? 0) + 1;
    this.put('rzp_order', order);
    const p = this.newPayment(order, choice, opts.description);
    if (opts.link) p._link_id = opts.link.id;
    this.put('rzp_payment', p, orderId);
    if (flow.outcome === 'fail') {
      const error = this.completeFailure(p, order, flow.reason ?? 'payment_failed');
      return { ok: false, error, payment: p, order };
    }
    if (flow.outcome === 'pending_success' || flow.outcome === 'pending_fail') {
      this.ctx.jobs.schedule('rzp.payment.resolve', this.ctx.settings.get().pendingMs, {
        paymentId: p.id,
        to: flow.outcome === 'pending_success' ? 'success' : 'fail',
        reason: flow.reason ?? 'payment_timed_out',
        linkId: opts.link?.id ?? null,
      });
      return { ok: true, pending: true, payment: p, order, handler: this.handlerPayload(order, p, keyId) };
    }
    this.completeSuccess(p, order, flow.outcome, opts.link);
    return { ok: true, pending: false, payment: p, order, handler: this.handlerPayload(order, p, keyId) };
  }

  private err(description: string, orderId: string, reason = 'input_validation_failed'): Json {
    return { code: 'BAD_REQUEST_ERROR', description, source: 'business', step: 'payment_initiation', reason, metadata: { order_id: orderId } };
  }

  resolvePending(paymentId: string, to: 'success' | 'fail', reason?: string): Json | undefined {
    const p = this.payment(paymentId);
    if (!p || p.status !== 'created') return p;
    const order = p.order_id ? this.order(String(p.order_id)) : undefined;
    const link = p._link_id ? this.ctx.store.get('rzp_link', String(p._link_id)) : undefined;
    if (to === 'success') this.completeSuccess(p, order, 'success', link);
    else this.completeFailure(p, order, reason ?? 'payment_timed_out');
    return p;
  }

  capture(paymentId: string, amount?: number, currency?: string): Json {
    const p = this.payment(paymentId);
    if (!p) throw new RzpBad('The id provided does not exist');
    if (p.status === 'captured' || p.status === 'refunded') throw new RzpBad('This payment has already been captured');
    if (p.status !== 'authorized') throw new RzpBad('Only payments which have been authorized and not yet captured can be captured');
    if (amount !== undefined && amount !== Number(p.amount)) throw new RzpBad('Capture amount must be equal to the amount authorized', 'amount');
    if (currency !== undefined && currency !== p.currency) throw new RzpBad('Currency should be same as payment currency', 'currency');
    const order = p.order_id ? this.order(String(p.order_id)) : undefined;
    this.captureInternal(p, order);
    const meta = { entityType: 'rzp_payment', entityId: paymentId };
    this.ctx.webhooks.razorpay('razorpay', 'payment.captured', { payment: p }, meta);
    if (order && order.status === 'paid') this.ctx.webhooks.razorpay('razorpay', 'order.paid', { payment: p, order }, { ...meta, extraDelayMs: 300 });
    return p;
  }

  failPayment(paymentId: string, reason = 'payment_failed'): Json {
    const p = this.payment(paymentId);
    if (!p) throw new RzpBad('The id provided does not exist');
    if (p.status !== 'created' && p.status !== 'authorized') throw new RzpBad(`Payment in ${String(p.status)} state cannot be failed`);
    const order = p.order_id ? this.order(String(p.order_id)) : undefined;
    this.completeFailure(p, order, reason);
    return p;
  }

  createRefund(paymentId: string, b: Json, idemKey: string | undefined): Json {
    const p = this.payment(paymentId);
    if (!p) throw new RzpBad('The id provided does not exist');
    if (p.status !== 'captured' && p.status !== 'refunded') throw new RzpBad('The payment has not been captured yet. Only captured payments can be refunded');
    const remaining = Number(p.amount) - Number(p.amount_refunded ?? 0);
    if (remaining <= 0) throw new RzpBad('The payment has been fully refunded already');
    const amount = b.amount === undefined || b.amount === null ? remaining : int(b.amount);
    if (amount === undefined || amount < 100) throw new RzpBad('The amount must be atleast INR 1.00', 'amount');
    if (amount > remaining) throw new RzpBad('The refund amount provided is greater than amount captured', 'amount');
    const speed = str(b.speed) === 'optimum' ? 'optimum' : 'normal';
    let outcome: RefundOutcome = amountRefundOutcome(amount) ?? 'processed';
    if (outcome === 'processed') {
      const armed = this.ctx.scenarios.consume(PROVIDER, 'refund', { payment_id: paymentId, amount, receipt: b.receipt });
      if (armed) outcome = armed.outcome as RefundOutcome;
    }
    if (outcome === 'http500' && this.ctx.scenarios.failOnce(`rzp.refund:${paymentId}:${idemKey ?? amount}`)) {
      throw new RzpBad('We are facing some trouble completing your request at the moment. Please try again shortly.', undefined, 500);
    }
    const r: Json = {
      id: rid('rfnd'),
      entity: 'refund',
      amount,
      currency: p.currency,
      payment_id: paymentId,
      notes: notesOf(b.notes),
      receipt: str(b.receipt) ?? null,
      acquirer_data: { arn: null },
      created_at: this.nowS(),
      batch_id: null,
      status: 'pending',
      speed_processed: 'normal',
      speed_requested: speed,
      _outcome: outcome,
    };
    this.put('rzp_refund', r, paymentId);
    p.amount_refunded = Number(p.amount_refunded ?? 0) + amount;
    p.refund_status = p.amount_refunded === Number(p.amount) ? 'full' : 'partial';
    if (p.refund_status === 'full') p.status = 'refunded';
    this.put('rzp_payment', p, str(p.order_id));
    const suppress = outcome === 'no_webhook';
    const faults: Fault[] = outcome === 'duplicate_webhook' ? ['duplicate'] : [];
    this.ctx.webhooks.razorpay('razorpay', 'refund.created', { refund: r, payment: p }, { entityType: 'rzp_refund', entityId: String(r.id), suppress });
    const s = this.ctx.settings.get();
    const delay = outcome === 'pending_processed' || outcome === 'pending_failed' ? s.pendingMs : s.lifecycleStepMs;
    const to = outcome === 'failed' || outcome === 'pending_failed' ? 'failed' : 'processed';
    this.ctx.jobs.schedule('rzp.refund.finish', delay, { refundId: r.id, to, suppress, faults });
    return r;
  }

  finishRefund(refundId: string, to: 'processed' | 'failed', opts: { suppress?: boolean; faults?: Fault[] } = {}): Json {
    const r = this.ctx.store.get('rzp_refund', refundId);
    if (!r) throw new RzpBad('The id provided does not exist');
    if (r.status !== 'pending') return r;
    const p = this.payment(String(r.payment_id));
    if (to === 'processed') {
      r.status = 'processed';
      r.speed_processed = r.speed_requested === 'optimum' ? 'instant' : 'normal';
      r.acquirer_data = { arn: digits(23) };
      r._processed_at = this.nowS();
    } else {
      r.status = 'failed';
      if (p) {
        p.amount_refunded = Math.max(0, Number(p.amount_refunded ?? 0) - Number(r.amount));
        p.refund_status = Number(p.amount_refunded) === 0 ? null : 'partial';
        if (p.status === 'refunded') p.status = 'captured';
        this.put('rzp_payment', p, str(p.order_id));
      }
    }
    this.put('rzp_refund', r, str(r.payment_id));
    this.ctx.webhooks.razorpay('razorpay', to === 'processed' ? 'refund.processed' : 'refund.failed', { refund: r, payment: p ?? {} }, {
      entityType: 'rzp_refund',
      entityId: refundId,
      suppress: opts.suppress,
      faults: opts.faults,
    });
    if (to === 'processed') this.scheduleSettlement();
    return r;
  }

  createLink(b: Json, keyId: string | undefined, base: string): Json {
    const amount = int(b.amount);
    if (amount === undefined) throw new RzpBad('The amount field is required.', 'amount');
    if (amount < 100) throw new RzpBad('The amount must be atleast INR 1.00', 'amount');
    const currency = str(b.currency) ?? 'INR';
    if (currency !== 'INR') throw new RzpBad('Currency is not supported', 'currency');
    const ref = str(b.reference_id) ?? '';
    if (ref.length > 40) throw new RzpBad('The reference id may not be greater than 40 characters.', 'reference_id');
    if (ref && this.ctx.store.find('rzp_link', (l) => l.reference_id === ref && l.status !== 'cancelled')) {
      throw new RzpBad(`Payment Link with reference id ${ref} already exists`, 'reference_id');
    }
    const expireBy = int(b.expire_by) ?? 0;
    if (expireBy && expireBy < this.nowS() + 15 * 60) throw new RzpBad('expire_by should be at least 15 minutes after current time', 'expire_by');
    const customer = obj(b.customer);
    const notify = obj(b.notify);
    const id = rid('plink');
    const link: Json = {
      accept_partial: b.accept_partial === true,
      amount,
      amount_paid: 0,
      callback_method: str(b.callback_method) ?? '',
      callback_url: str(b.callback_url) ?? '',
      cancelled_at: 0,
      created_at: this.nowS(),
      currency,
      customer: { name: str(customer.name) ?? '', email: str(customer.email) ?? '', contact: str(customer.contact) ?? '' },
      description: str(b.description) ?? '',
      expire_by: expireBy,
      expired_at: 0,
      first_min_partial_amount: int(b.first_min_partial_amount) ?? 0,
      id,
      notes: Object.keys(obj(b.notes)).length > 0 ? obj(b.notes) : null,
      notify: { email: notify.email === true, sms: notify.sms === true, whatsapp: notify.whatsapp === true },
      order_id: '',
      payments: null,
      reference_id: ref,
      reminder_enable: b.reminder_enable === true,
      reminders: [],
      short_url: `${base}/_checkout/razorpay/link/${id}`,
      status: 'created',
      updated_at: this.nowS(),
      upi_link: b.upi_link === true,
      user_id: '',
      whatsapp_link: false,
      _key_id: keyId,
    };
    this.put('rzp_link', link);
    if (expireBy) this.ctx.jobs.schedule('rzp.link.expire', (expireBy - this.nowS()) * 1000, { linkId: id });
    return link;
  }

  private markLinkPaid(link: Json, p: Json, order: Json | undefined): void {
    const paid = Number(link.amount_paid ?? 0) + Number(p.amount);
    link.amount_paid = paid;
    link.status = paid >= Number(link.amount) ? 'paid' : 'partially_paid';
    link.order_id = order?.id ?? link.order_id;
    const entry = { amount: p.amount, created_at: p.created_at, method: p.method, payment_id: p.id, plink_id: link.id, status: 'captured', updated_at: this.nowS() };
    link.payments = [...(Array.isArray(link.payments) ? link.payments : []), entry];
    link.updated_at = this.nowS();
    this.put('rzp_link', link);
  }

  linkOrder(link: Json): Json {
    const existing = str(link._order_id) ? this.order(String(link._order_id)) : undefined;
    if (existing && existing.status !== 'paid') return existing;
    const due = Number(link.amount) - Number(link.amount_paid ?? 0);
    const order = this.createOrder({ amount: due, currency: link.currency, receipt: link.reference_id || undefined, notes: link.notes ?? {} }, str(link._key_id));
    link._order_id = order.id;
    this.put('rzp_link', link);
    return order;
  }

  payLink(linkId: string, rawChoice: Json): { result: RzpPayResult; link?: Json; redirect?: string; params?: Record<string, string> } {
    const link = this.ctx.store.get('rzp_link', linkId);
    if (!link) return { result: { ok: false, error: this.err('The id provided does not exist', '') } };
    if (link.status !== 'created' && link.status !== 'partially_paid') {
      return { result: { ok: false, error: this.err(`Payment link is ${String(link.status)}`, String(link._order_id ?? '')) }, link };
    }
    const order = this.linkOrder(link);
    const result = this.pay(String(order.id), rawChoice, str(link._key_id), { description: String(link.description ?? ''), link });
    const fresh = this.ctx.store.get('rzp_link', linkId) ?? link;
    if (!result.ok || result.pending) return { result, link: fresh };
    const secret = razorpaySecretForKey(this.ctx, str(fresh._key_id)) ?? this.ctx.cfg.credentials.razorpay.keySecret;
    const status = String(fresh.status);
    const ref = String(fresh.reference_id ?? '');
    const paramsOut: Record<string, string> = {
      razorpay_payment_id: String(result.payment.id),
      razorpay_payment_link_id: linkId,
      razorpay_payment_link_reference_id: ref,
      razorpay_payment_link_status: status,
      razorpay_signature: hmacHex(secret, `${linkId}|${ref}|${status}|${String(result.payment.id)}`),
    };
    const cb = str(fresh.callback_url);
    let redirect: string | undefined;
    if (cb) {
      const u = new URL(cb);
      for (const [k, v] of Object.entries(paramsOut)) u.searchParams.set(k, v);
      redirect = u.toString();
    }
    return { result, link: fresh, redirect, params: paramsOut };
  }

  cancelLink(linkId: string): Json {
    const link = this.ctx.store.get('rzp_link', linkId);
    if (!link) throw new RzpBad('The id provided does not exist');
    if (link.status !== 'created' && link.status !== 'partially_paid') throw new RzpBad(`Payment link cannot be cancelled in ${String(link.status)} state`);
    link.status = 'cancelled';
    link.cancelled_at = this.nowS();
    link.updated_at = this.nowS();
    this.put('rzp_link', link);
    this.ctx.webhooks.razorpay('razorpay', 'payment_link.cancelled', { payment_link: link }, { entityType: 'rzp_link', entityId: linkId });
    return link;
  }

  expireLink(linkId: string): Json | undefined {
    const link = this.ctx.store.get('rzp_link', linkId);
    if (!link || (link.status !== 'created' && link.status !== 'partially_paid')) return link;
    link.status = 'expired';
    link.expired_at = this.nowS();
    link.updated_at = this.nowS();
    this.put('rzp_link', link);
    this.ctx.webhooks.razorpay('razorpay', 'payment_link.expired', { payment_link: link }, { entityType: 'rzp_link', entityId: linkId });
    return link;
  }

  createVa(b: Json): Json {
    const receivers = obj(b.receivers);
    const types = Array.isArray(receivers.types) ? receivers.types.map((t) => String(t)) : [];
    if (types.length === 0) throw new RzpBad('The receivers.types field is required.', 'receivers');
    const bad = types.find((t) => t !== 'bank_account' && t !== 'vpa');
    if (bad) throw new RzpBad(`Invalid receiver type: ${bad}`, 'receivers');
    const list: Json[] = [];
    if (types.includes('bank_account')) {
      list.push({
        id: rid('ba'),
        entity: 'bank_account',
        ifsc: 'RATN0VAAPIS',
        bank_name: 'RBL Bank',
        name: str(b.name) ?? this.ctx.cfg.merchantName,
        notes: [],
        account_number: `2223330${digits(9)}`,
      });
    }
    if (types.includes('vpa')) {
      const descriptor = str(obj(receivers.vpa).descriptor);
      const username = `rpy.${descriptor ? descriptor.toLowerCase().replace(/[^a-z0-9]/g, '') : `payto00000${digits(10)}`}`;
      list.push({ id: rid('vpa'), entity: 'vpa', username, handle: 'icici', address: `${username}@icici` });
    }
    const closeBy = int(b.close_by) ?? null;
    const va: Json = {
      id: rid('va'),
      name: str(b.name) ?? this.ctx.cfg.merchantName,
      entity: 'virtual_account',
      status: 'active',
      description: str(b.description) ?? null,
      amount_expected: int(b.amount_expected) ?? null,
      notes: notesOf(b.notes),
      amount_paid: 0,
      customer_id: str(b.customer_id) ?? null,
      receivers: list,
      allowed_payers: Array.isArray(b.allowed_payers) ? b.allowed_payers : [],
      close_by: closeBy,
      closed_at: null,
      created_at: this.nowS(),
    };
    this.put('rzp_va', va);
    if (closeBy) this.ctx.jobs.schedule('rzp.va.close', Math.max(0, (closeBy - this.nowS()) * 1000), { vaId: va.id });
    return va;
  }

  closeVa(vaId: string): Json {
    const va = this.ctx.store.get('rzp_va', vaId);
    if (!va) throw new RzpBad('The id provided does not exist');
    if (va.status === 'closed') throw new RzpBad('Virtual account is already closed');
    va.status = 'closed';
    va.closed_at = this.nowS();
    this.put('rzp_va', va);
    this.ctx.webhooks.razorpay('razorpay', 'virtual_account.closed', { virtual_account: va }, { entityType: 'rzp_va', entityId: vaId });
    return va;
  }

  creditVa(vaId: string, b: Json): { payment: Json; transfer: Json; va: Json } {
    const va = this.ctx.store.get('rzp_va', vaId);
    if (!va) throw new RzpBad('The id provided does not exist');
    if (va.status !== 'active') throw new RzpBad('Virtual account is not active');
    const amount = int(b.amount);
    if (!amount || amount < 100) throw new RzpBad('The amount must be atleast INR 1.00', 'amount');
    const mode = (str(b.mode) ?? 'NEFT').toUpperCase();
    const isUpi = mode === 'UPI';
    const receivers = Array.isArray(va.receivers) ? (va.receivers as Json[]) : [];
    if (isUpi && !receivers.some((r) => r.entity === 'vpa')) throw new RzpBad('Virtual account has no VPA receiver');
    if (!isUpi && !receivers.some((r) => r.entity === 'bank_account')) throw new RzpBad('Virtual account has no bank account receiver');
    const flow = amountPaymentOutcome(amount);
    const payer = obj(b.payer);
    const p: Json = {
      id: rid('pay'),
      entity: 'payment',
      amount,
      currency: 'INR',
      status: 'captured',
      order_id: null,
      invoice_id: null,
      international: false,
      method: isUpi ? 'upi' : 'bank_transfer',
      amount_refunded: 0,
      refund_status: null,
      captured: true,
      description: `${mode} payment to virtual account`,
      card_id: null,
      bank: null,
      wallet: null,
      vpa: isUpi ? (str(payer.vpa) ?? 'payer@okhdfcbank') : null,
      email: 'void@razorpay.com',
      contact: '+919000090000',
      customer_id: va.customer_id ?? null,
      notes: [],
      fee: Math.round(amount * 0.003),
      tax: Math.round(amount * 0.00054),
      error_code: null,
      error_description: null,
      error_source: null,
      error_step: null,
      error_reason: null,
      acquirer_data: { rrn: digits(12) },
      created_at: this.nowS(),
      _virtual_account_id: vaId,
      _captured_at: this.nowS(),
    };
    this.put('rzp_payment', p, vaId);
    va.amount_paid = Number(va.amount_paid ?? 0) + amount;
    if (va.amount_expected && Number(va.amount_paid) >= Number(va.amount_expected)) va.status = 'paid';
    this.put('rzp_va', va);
    const transfer: Json = isUpi
      ? {
          id: rid('ut'),
          entity: 'upi_transfer',
          amount,
          payer_vpa: p.vpa,
          payer_account: str(payer.account_number) ?? null,
          payer_bank: str(payer.bank) ?? 'HDFC Bank',
          payer_ifsc: str(payer.ifsc) ?? 'HDFC0000001',
          payment_id: p.id,
          npci_reference_id: digits(12),
          virtual_account_id: vaId,
          virtual_account: va,
        }
      : {
          id: rid('bt'),
          entity: 'bank_transfer',
          payment_id: p.id,
          mode,
          bank_reference: `${mode === 'RTGS' ? 'UTIBR' : 'N'}${digits(15)}`,
          amount,
          payer_bank_account: {
            id: rid('ba'),
            entity: 'bank_account',
            ifsc: str(payer.ifsc) ?? 'HDFC0000001',
            bank_name: str(payer.bank) ?? 'HDFC Bank',
            name: str(payer.name) ?? 'Brand Payer Pvt Ltd',
            notes: [],
            account_number: str(payer.account_number) ?? '50200012345678',
          },
          virtual_account_id: vaId,
          virtual_account: va,
        };
    this.ctx.store.put(isUpi ? 'rzp_upi_transfer' : 'rzp_bank_transfer', String(transfer.id), transfer, { provider: PROVIDER, parentId: String(p.id) });
    const suppress = flow === 'no_webhook';
    const faults: Fault[] = flow === 'duplicate_webhook' ? ['duplicate'] : [];
    const meta = { entityType: 'rzp_va', entityId: vaId, suppress, faults };
    const key = isUpi ? 'upi_transfer' : 'bank_transfer';
    this.ctx.webhooks.razorpay('razorpay', 'payment.captured', { payment: p }, meta);
    this.ctx.webhooks.razorpay('razorpay', 'virtual_account.credited', { payment: p, virtual_account: va, [key]: transfer }, { ...meta, extraDelayMs: 300 });
    this.scheduleSettlement();
    return { payment: p, transfer, va };
  }

  scheduleSettlement(): void {
    const pending = this.ctx.store.kvGet<boolean>('rzp.settlement.scheduled');
    if (pending) return;
    this.ctx.store.kvSet('rzp.settlement.scheduled', true);
    this.ctx.jobs.schedule('rzp.settlement', this.ctx.settings.get().settlementDelayMs, {});
  }

  settleNow(): Json | undefined {
    this.ctx.store.kvSet('rzp.settlement.scheduled', false);
    const payments = this.ctx.store.list('rzp_payment', (p) => (p.status === 'captured' || p.status === 'refunded') && !p._settlement_id);
    const refunds = this.ctx.store.list('rzp_refund', (r) => r.status === 'processed' && !r._settlement_id);
    if (payments.length === 0 && refunds.length === 0) return undefined;
    const credit = payments.reduce((s, p) => s + Number(p.amount) - Number(p.fee ?? 0), 0);
    const debit = refunds.reduce((s, r) => s + Number(r.amount), 0);
    const fees = payments.reduce((s, p) => s + Number(p.fee ?? 0), 0);
    const tax = payments.reduce((s, p) => s + Number(p.tax ?? 0), 0);
    const now = this.nowS();
    const settlement: Json = {
      id: rid('setl'),
      entity: 'settlement',
      amount: credit - debit,
      status: 'processed',
      fees,
      tax,
      utr: `${alnumUpper(4)}${digits(12)}`,
      created_at: now,
      _payment_ids: payments.map((p) => p.id),
      _refund_ids: refunds.map((r) => r.id),
    };
    this.put('rzp_settlement', settlement);
    for (const p of payments) {
      p._settlement_id = settlement.id;
      p._settled_at = now;
      this.put('rzp_payment', p, str(p.order_id));
    }
    for (const r of refunds) {
      r._settlement_id = settlement.id;
      r._settled_at = now;
      this.put('rzp_refund', r, str(r.payment_id));
    }
    this.ctx.webhooks.razorpay('razorpay', 'settlement.processed', { settlement }, { entityType: 'rzp_settlement', entityId: String(settlement.id) });
    return settlement;
  }

  reconItems(settlementFilter: (s: Json) => boolean): Json[] {
    const settlements = this.ctx.store.list('rzp_settlement', settlementFilter);
    const items: Json[] = [];
    for (const s of settlements) {
      for (const pid of (s._payment_ids as string[]) ?? []) {
        const p = this.payment(pid);
        if (!p) continue;
        const order = p.order_id ? this.order(String(p.order_id)) : undefined;
        const card = obj(p.card);
        items.push({
          entity_id: p.id,
          type: 'payment',
          debit: 0,
          credit: Number(p.amount) - Number(p.fee ?? 0),
          amount: p.amount,
          currency: p.currency,
          fee: p.fee ?? 0,
          tax: p.tax ?? 0,
          on_hold: false,
          settled: true,
          created_at: p.created_at,
          settled_at: s.created_at,
          settlement_id: s.id,
          posted_at: null,
          credit_type: 'default',
          description: p.description ?? null,
          notes: p.notes ?? [],
          payment_id: p.id,
          settlement_utr: s.utr,
          order_id: p.order_id ?? null,
          order_receipt: order?.receipt ?? null,
          method: p.method,
          upi_transaction_id: obj(p.acquirer_data).upi_transaction_id ?? null,
          card_network: str(card.network) ?? null,
          card_issuer: str(card.issuer) ?? null,
          card_type: str(card.type) ?? null,
          dispute_id: null,
        });
      }
      for (const rid_ of (s._refund_ids as string[]) ?? []) {
        const r = this.ctx.store.get('rzp_refund', rid_);
        if (!r) continue;
        items.push({
          entity_id: r.id,
          type: 'refund',
          debit: r.amount,
          credit: 0,
          amount: r.amount,
          currency: r.currency,
          fee: 0,
          tax: 0,
          on_hold: false,
          settled: true,
          created_at: r.created_at,
          settled_at: s.created_at,
          settlement_id: s.id,
          posted_at: null,
          credit_type: 'default',
          description: null,
          notes: r.notes ?? [],
          payment_id: r.payment_id,
          settlement_utr: s.utr,
          order_id: null,
          order_receipt: null,
          method: null,
          upi_transaction_id: null,
          card_network: null,
          card_issuer: null,
          card_type: null,
          dispute_id: null,
        });
      }
    }
    return items;
  }

  createFailOnce(b: Json): 'http500' | 'timeout' | undefined {
    const amount = int(b.amount) ?? 0;
    let outcome = amountPaymentOutcome(amount);
    if (outcome !== 'http500' && outcome !== 'timeout') {
      const armed = this.ctx.scenarios.consume(PROVIDER, 'order', { amount, receipt: b.receipt, currency: b.currency });
      outcome = armed ? (armed.outcome as PaymentOutcome) : undefined;
    }
    if (outcome === 'http500') return this.ctx.scenarios.failOnce(`rzp.order:${str(b.receipt) ?? amount}`) ? 'http500' : undefined;
    if (outcome === 'timeout') return 'timeout';
    return undefined;
  }
}

function timeRange(q: Record<string, string>): (createdAt: number) => boolean {
  const from = Number(q.from ?? 0) || 0;
  const to = Number(q.to ?? 0) || 0;
  return (c) => (!from || c >= from) && (!to || c <= to);
}

export function registerRazorpay(app: FastifyInstance, ctx: Ctx): RazorpayService {
  const svc = new RazorpayService(ctx);

  ctx.jobs.register('rzp.payment.resolve', (d) => {
    svc.resolvePending(String(d.paymentId), d.to === 'success' ? 'success' : 'fail', str(d.reason));
  });
  ctx.jobs.register('rzp.refund.finish', (d) => {
    svc.finishRefund(String(d.refundId), d.to === 'failed' ? 'failed' : 'processed', { suppress: d.suppress === true, faults: (d.faults as Fault[]) ?? [] });
  });
  ctx.jobs.register('rzp.link.expire', (d) => {
    svc.expireLink(String(d.linkId));
  });
  ctx.jobs.register('rzp.va.close', (d) => {
    const va = ctx.store.get('rzp_va', String(d.vaId));
    if (va && va.status === 'active') svc.closeVa(String(d.vaId));
  });
  ctx.jobs.register('rzp.settlement', () => {
    svc.settleNow();
  });

  ctx.transitions.register('rzp_order', 'pay', (id, b) => svc.pay(id, { ...b, outcome: 'success' }, undefined));
  ctx.transitions.register('rzp_order', 'fail', (id, b) => svc.pay(id, { ...b, outcome: 'fail', reason: str(b.reason) ?? 'payment_failed' }, undefined));
  ctx.transitions.register('rzp_payment', 'capture', (id) => svc.capture(id));
  ctx.transitions.register('rzp_payment', 'fail', (id, b) => svc.failPayment(id, str(b.reason) ?? 'payment_failed'));
  ctx.transitions.register('rzp_payment', 'succeed', (id) => svc.resolvePending(id, 'success'));
  ctx.transitions.register('rzp_payment', 'refund', (id, b) => svc.createRefund(id, b, undefined));
  ctx.transitions.register('rzp_refund', 'process', (id) => svc.finishRefund(id, 'processed'));
  ctx.transitions.register('rzp_refund', 'fail', (id) => svc.finishRefund(id, 'failed'));
  ctx.transitions.register('rzp_link', 'pay', (id, b) => svc.payLink(id, { ...b, outcome: 'success' }));
  ctx.transitions.register('rzp_link', 'cancel', (id) => svc.cancelLink(id));
  ctx.transitions.register('rzp_link', 'expire', (id) => svc.expireLink(id));
  ctx.transitions.register('rzp_va', 'credit', (id, b) => svc.creditVa(id, { amount: b.amount ?? 100000, mode: b.mode ?? 'NEFT', payer: b.payer }));
  ctx.transitions.register('rzp_va', 'close', (id) => svc.closeVa(id));
  ctx.transitions.register('rzp_settlement', 'run', () => svc.settleNow() ?? { message: 'nothing to settle' });

  type H = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown;
  const pg = (fn: H): H => async (req, reply) => {
    if (!razorpayAuth(ctx, req, reply, 'pg')) return reply;
    try {
      return await fn(req, reply);
    } catch (e) {
      if (e instanceof RzpBad) {
        if (e.status >= 500) return rzpError(reply, e.status, e.message, { code: 'SERVER_ERROR' });
        return rzpError(reply, e.status, e.message, { field: e.field });
      }
      throw e;
    }
  };

  app.post('/v1/orders', pg(async (req, reply) => {
    const b = body(req);
    const fault = svc.createFailOnce(b);
    if (fault === 'http500') {
      req.scenario = 'http500';
      return rzpError(reply, 500, 'We are facing some trouble completing your request at the moment. Please try again shortly.', { code: 'SERVER_ERROR' });
    }
    if (fault === 'timeout') {
      req.scenario = 'timeout';
      await sleep(ctx.settings.get().timeoutSleepMs);
    }
    return sendRzp(reply, 200, svc.createOrder(b, req.credential));
  }));

  app.get('/v1/orders', pg((req, reply) => {
    const q = query(req);
    const inRange = timeRange(q);
    const items = ctx.store.list('rzp_order', (o) => inRange(Number(o.created_at)) && (!q.receipt || o.receipt === q.receipt) && (!q.authorized || o.status !== 'created'));
    return sendRzp(reply, 200, collection(pageOf(items, q)));
  }));

  app.get('/v1/orders/:id', pg((req, reply) => {
    const o = svc.order(params(req).id);
    return o ? sendRzp(reply, 200, o) : rzpNotFound(reply);
  }));

  app.patch('/v1/orders/:id', pg((req, reply) => {
    const o = svc.order(params(req).id);
    if (!o) return rzpNotFound(reply);
    const notes = obj(body(req).notes);
    o.notes = notesOf({ ...obj(o.notes), ...notes });
    ctx.store.put('rzp_order', String(o.id), o, { provider: PROVIDER });
    return sendRzp(reply, 200, o);
  }));

  app.get('/v1/orders/:id/payments', pg((req, reply) => {
    const id = params(req).id;
    if (!svc.order(id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, collection(ctx.store.list('rzp_payment', (p) => p.order_id === id)));
  }));

  app.get('/v1/payments', pg((req, reply) => {
    const q = query(req);
    const inRange = timeRange(q);
    return sendRzp(reply, 200, collection(pageOf(ctx.store.list('rzp_payment', (p) => inRange(Number(p.created_at))), q)));
  }));

  app.get('/v1/payments/:id', pg((req, reply) => {
    const p = svc.payment(params(req).id);
    return p ? sendRzp(reply, 200, p) : rzpNotFound(reply);
  }));

  app.patch('/v1/payments/:id', pg((req, reply) => {
    const p = svc.payment(params(req).id);
    if (!p) return rzpNotFound(reply);
    p.notes = notesOf({ ...obj(p.notes), ...obj(body(req).notes) });
    ctx.store.put('rzp_payment', String(p.id), p, { provider: PROVIDER });
    return sendRzp(reply, 200, p);
  }));

  app.post('/v1/payments/:id/capture', pg((req, reply) => {
    const b = body(req);
    if (!svc.payment(params(req).id)) return rzpNotFound(reply);
    const amount = int(b.amount);
    if (amount === undefined) throw new RzpBad('The amount field is required.', 'amount');
    return sendRzp(reply, 200, svc.capture(params(req).id, amount, str(b.currency)));
  }));

  app.post('/v1/payments/:id/refund', pg((req, reply) => {
    const id = params(req).id;
    if (!svc.payment(id)) return rzpNotFound(reply);
    const b = body(req);
    const key = header(req, 'x-refund-idempotency');
    if (key) {
      const rec = idemLookup(ctx, 'rzp.refund', key);
      if (rec) {
        if (!idemMatches(rec, { id, ...b })) throw new RzpBad('Different request body sent for the same Idempotency Header');
        const cur = rec.entityId ? ctx.store.get('rzp_refund', rec.entityId) : undefined;
        return sendRzp(reply, rec.status, cur ?? rec.response);
      }
    }
    const r = svc.createRefund(id, b, key);
    if (key) idemSave(ctx, 'rzp.refund', key, { id, ...b }, { status: 200, response: r, entityType: 'rzp_refund', entityId: String(r.id) });
    return sendRzp(reply, 200, r);
  }));

  app.get('/v1/payments/:id/refunds', pg((req, reply) => {
    const id = params(req).id;
    if (!svc.payment(id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, collection(pageOf(ctx.store.list('rzp_refund', (r) => r.payment_id === id), query(req))));
  }));

  app.get('/v1/payments/:id/refunds/:rid', pg((req, reply) => {
    const r = ctx.store.get('rzp_refund', params(req).rid);
    return r && r.payment_id === params(req).id ? sendRzp(reply, 200, r) : rzpNotFound(reply);
  }));

  app.get('/v1/payments/:id/bank_transfer', pg((req, reply) => {
    const id = params(req).id;
    const t = ctx.store.find('rzp_bank_transfer', (x) => x.payment_id === id);
    return t ? sendRzp(reply, 200, t) : rzpNotFound(reply);
  }));

  app.get('/v1/payments/:id/upi_transfer', pg((req, reply) => {
    const id = params(req).id;
    const t = ctx.store.find('rzp_upi_transfer', (x) => x.payment_id === id);
    return t ? sendRzp(reply, 200, t) : rzpNotFound(reply);
  }));

  app.get('/v1/refunds', pg((req, reply) => {
    const q = query(req);
    const inRange = timeRange(q);
    return sendRzp(reply, 200, collection(pageOf(ctx.store.list('rzp_refund', (r) => inRange(Number(r.created_at))), q)));
  }));

  app.get('/v1/refunds/:id', pg((req, reply) => {
    const r = ctx.store.get('rzp_refund', params(req).id);
    return r ? sendRzp(reply, 200, r) : rzpNotFound(reply);
  }));

  app.post('/v1/payment_links', pg((req, reply) => sendRzp(reply, 200, svc.createLink(body(req), req.credential, origin(ctx, req)))));

  app.get('/v1/payment_links', pg((req, reply) => {
    const q = query(req);
    const items = ctx.store.list('rzp_link', (l) => (!q.payment_id || (Array.isArray(l.payments) && (l.payments as Json[]).some((p) => p.payment_id === q.payment_id))) && (!q.reference_id || l.reference_id === q.reference_id));
    return sendRzp(reply, 200, { payment_links: items });
  }));

  app.get('/v1/payment_links/:id', pg((req, reply) => {
    const l = ctx.store.get('rzp_link', params(req).id);
    return l ? sendRzp(reply, 200, l) : rzpNotFound(reply);
  }));

  app.patch('/v1/payment_links/:id', pg((req, reply) => {
    const l = ctx.store.get('rzp_link', params(req).id);
    if (!l) return rzpNotFound(reply);
    const b = body(req);
    if (l.status !== 'created' && l.status !== 'partially_paid') throw new RzpBad(`Payment link cannot be updated in ${String(l.status)} state`);
    if (str(b.reference_id) !== undefined) l.reference_id = str(b.reference_id);
    if (int(b.expire_by) !== undefined) {
      l.expire_by = int(b.expire_by);
      ctx.jobs.cancelWhere((j) => j.kind === 'rzp.link.expire' && j.data.linkId === l.id);
      ctx.jobs.schedule('rzp.link.expire', Math.max(0, (Number(l.expire_by) - unix(ctx.clock.now())) * 1000), { linkId: l.id });
    }
    if (typeof b.reminder_enable === 'boolean') l.reminder_enable = b.reminder_enable;
    if (b.notes !== undefined) l.notes = obj(b.notes);
    if (typeof b.accept_partial === 'boolean') l.accept_partial = b.accept_partial;
    l.updated_at = unix(ctx.clock.now());
    ctx.store.put('rzp_link', String(l.id), l, { provider: PROVIDER });
    return sendRzp(reply, 200, l);
  }));

  app.post('/v1/payment_links/:id/cancel', pg((req, reply) => {
    if (!ctx.store.get('rzp_link', params(req).id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, svc.cancelLink(params(req).id));
  }));

  app.post('/v1/payment_links/:id/notify_by/:medium', pg((req, reply) => {
    if (!ctx.store.get('rzp_link', params(req).id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, { success: true });
  }));

  app.post('/v1/virtual_accounts', pg((req, reply) => sendRzp(reply, 200, svc.createVa(body(req)))));

  app.get('/v1/virtual_accounts', pg((req, reply) => {
    const q = query(req);
    return sendRzp(reply, 200, collection(pageOf(ctx.store.list('rzp_va'), q)));
  }));

  app.get('/v1/virtual_accounts/:id', pg((req, reply) => {
    const va = ctx.store.get('rzp_va', params(req).id);
    return va ? sendRzp(reply, 200, va) : rzpNotFound(reply);
  }));

  app.patch('/v1/virtual_accounts/:id', pg((req, reply) => {
    const va = ctx.store.get('rzp_va', params(req).id);
    if (!va) return rzpNotFound(reply);
    const b = body(req);
    if (b.status === 'closed') return sendRzp(reply, 200, svc.closeVa(String(va.id)));
    if (b.notes !== undefined) va.notes = notesOf(b.notes);
    if (str(b.description)) va.description = str(b.description);
    ctx.store.put('rzp_va', String(va.id), va, { provider: PROVIDER });
    return sendRzp(reply, 200, va);
  }));

  app.post('/v1/virtual_accounts/:id/close', pg((req, reply) => {
    if (!ctx.store.get('rzp_va', params(req).id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, svc.closeVa(params(req).id));
  }));

  app.get('/v1/virtual_accounts/:id/payments', pg((req, reply) => {
    const id = params(req).id;
    if (!ctx.store.get('rzp_va', id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, collection(pageOf(ctx.store.list('rzp_payment', (p) => p._virtual_account_id === id), query(req))));
  }));

  app.get('/v1/settlements', pg((req, reply) => {
    const q = query(req);
    const inRange = timeRange(q);
    return sendRzp(reply, 200, collection(pageOf(ctx.store.list('rzp_settlement', (s) => inRange(Number(s.created_at))), q)));
  }));

  app.get('/v1/settlements/recon/combined', pg((req, reply) => {
    const q = query(req);
    const year = Number(q.year);
    const month = Number(q.month);
    if (!year) throw new RzpBad('The year field is required.', 'year');
    if (!month) throw new RzpBad('The month field is required.', 'month');
    const day = q.day ? Number(q.day) : undefined;
    const prefix = `${year}-${String(month).padStart(2, '0')}${day ? `-${String(day).padStart(2, '0')}` : ''}`;
    const items = svc.reconItems((s) => istDate(Number(s.created_at) * 1000).startsWith(prefix));
    return sendRzp(reply, 200, collection(pageOf(items, q, 1000)));
  }));

  app.get('/v1/settlements/:id', pg((req, reply) => {
    const s = ctx.store.get('rzp_settlement', params(req).id);
    return s ? sendRzp(reply, 200, s) : rzpNotFound(reply);
  }));

  return svc;
}
