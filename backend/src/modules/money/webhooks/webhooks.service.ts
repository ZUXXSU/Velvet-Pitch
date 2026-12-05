import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { MONEY_CONFIG, type MoneyConfig } from '../money.config.js';
import { hmacHex, safeEqual, verifyCashfreeWebhook, verifyRazorpayWebhook } from '../domain/signatures.js';
import { mapCashfreeTransferStatus } from '../domain/state-machines.js';
import { toJson } from '../domain/money-math.js';
import { obj, rupeesToPaiseBig, str } from '../providers/http.js';
import { RazorpayxPayouts } from '../providers/razorpayx.payouts.js';
import { KycService } from '../kyc/kyc.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PayoutsService } from '../payouts/payouts.service.js';

type Json = Record<string, unknown>;
export type WebhookSource = 'razorpay' | 'razorpayx' | 'cashfree' | 'cashfree_payouts' | `kyc:${string}`;
type Headers = Record<string, string | string[] | undefined>;

function header(h: Headers, name: string): string | undefined {
  const v = h[name] ?? h[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002';
}

@Injectable()
export class WebhooksService {
  private readonly log = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly payouts: PayoutsService,
    private readonly kyc: KycService,
    private readonly razorpayx: RazorpayxPayouts,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  verify(source: WebhookSource, raw: Buffer, headers: Headers): boolean {
    switch (source) {
      case 'razorpay':
        return verifyRazorpayWebhook(raw, header(headers, 'x-razorpay-signature'), this.cfg.razorpay.webhookSecret);
      case 'razorpayx':
        return verifyRazorpayWebhook(raw, header(headers, 'x-razorpay-signature'), this.cfg.razorpayx.webhookSecret);
      case 'cashfree':
        return verifyCashfreeWebhook(raw, header(headers, 'x-webhook-signature'), header(headers, 'x-webhook-timestamp'), this.cfg.cashfree.webhookSecret);
      case 'cashfree_payouts':
        return verifyCashfreeWebhook(
          raw,
          header(headers, 'x-webhook-signature'),
          header(headers, 'x-webhook-timestamp'),
          this.cfg.cashfree.payoutClientSecret ?? this.cfg.cashfree.webhookSecret,
        );
      default: {
        const vendor = source.slice(4);
        if (vendor === 'cashfree') {
          return verifyCashfreeWebhook(
            raw,
            header(headers, 'x-webhook-signature'),
            header(headers, 'x-webhook-timestamp'),
            this.cfg.cashfree.verificationClientSecret ?? this.cfg.cashfree.webhookSecret,
          );
        }
        const secret = vendor === 'signzy' ? this.cfg.kyc.signzyWebhookSecret : vendor === 'idfy' ? this.cfg.kyc.idfyWebhookSecret : undefined;
        const sig = header(headers, 'x-kyc-signature') ?? header(headers, 'x-webhook-signature') ?? header(headers, 'x-signature');
        if (!secret || !sig) return false;
        return safeEqual(hmacHex(secret, raw), sig.trim().toLowerCase());
      }
    }
  }

  private eventIdentity(source: WebhookSource, raw: Buffer, headers: Headers, body: Json): { eventId: string; eventType: string } {
    const digest = createHash('sha256').update(raw).digest('hex');
    if (source === 'razorpay' || source === 'razorpayx') {
      return { eventId: header(headers, 'x-razorpay-event-id') ?? digest, eventType: str(body.event) ?? 'unknown' };
    }
    const type = str(body.type) ?? str(body.event) ?? str(body.event_type) ?? 'unknown';
    return { eventId: header(headers, 'x-idempotency-key') ?? header(headers, 'x-webhook-id') ?? digest, eventType: type };
  }

  async receive(source: WebhookSource, raw: Buffer | undefined, headers: Headers): Promise<{ ok: true; duplicate?: boolean; status: string }> {
    if (!raw || !raw.length) throw new AppError('WEBHOOK_BODY_MISSING', 'Empty webhook body', 400);
    if (!this.verify(source, raw, headers)) {
      this.log.warn(`Rejected ${source} webhook: invalid signature`);
      throw new AppError('WEBHOOK_SIGNATURE_INVALID', 'Invalid webhook signature', 401);
    }
    let body: Json;
    try {
      body = obj(JSON.parse(raw.toString('utf8')));
    } catch {
      throw new AppError('WEBHOOK_BODY_INVALID', 'Webhook body is not JSON', 400);
    }
    const { eventId, eventType } = this.eventIdentity(source, raw, headers, body);
    let record: { id: string; status: string };
    try {
      record = await this.prisma.webhookEvent.create({
        data: { provider: source, eventId, eventType, signatureValid: true, payload: toJson(body), status: 'received', attempts: 1 },
        select: { id: true, status: true },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const existing = await this.prisma.webhookEvent.findUniqueOrThrow({ where: { provider_eventId: { provider: source, eventId } }, select: { id: true, status: true } });
      if (existing.status === 'processed' || existing.status === 'ignored') return { ok: true, duplicate: true, status: existing.status };
      await this.prisma.webhookEvent.update({ where: { id: existing.id }, data: { attempts: { increment: 1 } } });
      record = existing;
    }
    try {
      const handled = await this.dispatch(source, eventType, body);
      const status = handled ? 'processed' : 'ignored';
      await this.prisma.webhookEvent.update({ where: { id: record.id }, data: { status, processedAt: new Date(), error: null } });
      return { ok: true, status };
    } catch (err) {
      await this.prisma.webhookEvent.update({ where: { id: record.id }, data: { status: 'failed', error: (err as Error).message.slice(0, 1000) } });
      this.log.error(`${source} webhook ${eventType} failed: ${(err as Error).message}`);
      throw new AppError('WEBHOOK_PROCESSING_FAILED', 'Webhook processing failed', 500);
    }
  }

  private dispatch(source: WebhookSource, type: string, body: Json): Promise<boolean> {
    switch (source) {
      case 'razorpay':
        return this.razorpayPg(type, body);
      case 'razorpayx':
        return this.razorpayX(type, body);
      case 'cashfree':
        return this.cashfreePg(type, body);
      case 'cashfree_payouts':
        return this.cashfreePayouts(type, body);
      default:
        return this.kycEvent(source.slice(4), type, body);
    }
  }

  private entity(body: Json, key: string): Json {
    return obj(obj(obj(body.payload)[key]).entity);
  }

  private async razorpayPg(type: string, body: Json): Promise<boolean> {
    const payment = this.entity(body, 'payment');
    const order = this.entity(body, 'order');
    switch (type) {
      case 'order.paid':
      case 'payment.captured': {
        const orderId = str(order.id) ?? str(payment.order_id);
        if (!orderId) return false;
        const handled = await this.payments.handleOrderEvent('razorpay', orderId, {
          status: 'paid',
          paymentId: str(payment.id),
          amountPaise: payment.amount !== undefined ? BigInt(Number(payment.amount)) : order.amount_paid !== undefined ? BigInt(Number(order.amount_paid)) : undefined,
          method: str(payment.method),
        });
        if (handled) return true;
        return this.razorpayLinkPaid(body, payment);
      }
      case 'payment.authorized': {
        const orderId = str(payment.order_id);
        return orderId ? this.payments.handleOrderEvent('razorpay', orderId, { status: 'attempted', paymentId: str(payment.id) }) : false;
      }
      case 'payment.failed': {
        const orderId = str(payment.order_id);
        return orderId ? this.payments.handleOrderEvent('razorpay', orderId, { status: 'failed', paymentId: str(payment.id), failureReason: str(payment.error_description) }) : false;
      }
      case 'payment_link.paid':
      case 'invoice.paid':
        return this.razorpayLinkPaid(body, payment);
      case 'virtual_account.credited': {
        const va = this.entity(body, 'virtual_account');
        const vaId = str(va.id);
        const paymentId = str(payment.id);
        if (!vaId || !paymentId || payment.amount === undefined) return false;
        return this.payments.handleVirtualAccountCredit('razorpay', vaId, {
          paymentId,
          amountPaise: BigInt(Number(payment.amount)),
          method: str(payment.method) ?? 'bank_transfer',
          paidAt: payment.created_at ? new Date(Number(payment.created_at) * 1000) : undefined,
        });
      }
      case 'refund.processed':
      case 'refund.failed': {
        const refund = this.entity(body, 'refund');
        return this.payments.handleRefundEvent('razorpay', {
          refundRef: str(refund.receipt) ?? str(obj(refund.notes).receipt),
          paymentId: str(refund.payment_id),
          status: type === 'refund.processed' ? 'processed' : 'failed',
        });
      }
      default:
        return false;
    }
  }

  private async razorpayLinkPaid(body: Json, payment: Json): Promise<boolean> {
    const link = this.entity(body, 'payment_link');
    const invoice = this.entity(body, 'invoice');
    const linkId = str(link.id) ?? str(invoice.payment_link_id) ?? str(invoice.id);
    if (!linkId) return false;
    return this.payments.handleOrderEvent('razorpay', linkId, {
      status: 'paid',
      paymentId: str(payment.id),
      amountPaise: payment.amount !== undefined ? BigInt(Number(payment.amount)) : link.amount_paid !== undefined ? BigInt(Number(link.amount_paid)) : undefined,
      method: str(payment.method),
    });
  }

  private async razorpayX(type: string, body: Json): Promise<boolean> {
    if (type.startsWith('payout.')) {
      const p = this.entity(body, 'payout');
      if (!str(p.id)) return false;
      const result = this.razorpayx.fromPayout(p);
      return this.payouts.handleProviderUpdate('razorpay', { providerPayoutId: result.providerPayoutId, payoutId: str(p.reference_id) }, result);
    }
    if (type === 'fund_account.validation.completed' || type === 'fund_account.validation.failed') {
      const v = this.entity(body, 'fund_account.validation');
      const fallback = Object.keys(v).length ? v : obj(obj(obj(body.payload).fund_account_validation).entity);
      const ref = str(fallback.id);
      if (!ref) return false;
      const acct = await this.prisma.payoutAccount.findFirst({ where: { verificationRef: ref, deletedAt: null }, select: { holderName: true } });
      return this.kyc.handleBankValidationEvent('razorpay', ref, this.razorpayx.fromValidation(fallback, acct?.holderName ?? ''));
    }
    return false;
  }

  private async cashfreePg(type: string, body: Json): Promise<boolean> {
    const data = obj(body.data);
    const order = obj(data.order);
    const payment = obj(data.payment);
    switch (type) {
      case 'PAYMENT_SUCCESS_WEBHOOK': {
        const orderId = str(order.order_id);
        if (!orderId) return false;
        const status = str(payment.payment_status);
        if (status && status !== 'SUCCESS') return false;
        const handled = await this.payments.handleOrderEvent('cashfree', orderId, {
          status: 'paid',
          paymentId: str(payment.cf_payment_id),
          amountPaise: rupeesToPaiseBig(payment.payment_amount ?? order.order_amount),
          method: str(payment.payment_group),
        });
        if (handled) return true;
        const linkId = str(obj(order.order_tags).link_id) ?? str(data.link_id);
        return linkId
          ? this.payments.handleOrderEvent('cashfree', linkId, { status: 'paid', paymentId: str(payment.cf_payment_id), amountPaise: rupeesToPaiseBig(payment.payment_amount) })
          : false;
      }
      case 'PAYMENT_FAILED_WEBHOOK':
      case 'PAYMENT_USER_DROPPED_WEBHOOK': {
        const orderId = str(order.order_id);
        return orderId
          ? this.payments.handleOrderEvent('cashfree', orderId, { status: type === 'PAYMENT_FAILED_WEBHOOK' ? 'failed' : 'attempted', paymentId: str(payment.cf_payment_id), failureReason: str(payment.payment_message) })
          : false;
      }
      case 'PAYMENT_LINK_EVENT': {
        const linkId = str(data.link_id);
        if (!linkId || str(data.link_status) !== 'PAID') return false;
        return this.payments.handleOrderEvent('cashfree', linkId, { status: 'paid', amountPaise: rupeesToPaiseBig(data.link_amount_paid ?? data.link_amount) });
      }
      case 'REFUND_STATUS_WEBHOOK': {
        const refund = obj(data.refund);
        const status = str(refund.refund_status);
        if (status !== 'SUCCESS' && status !== 'CANCELLED') return false;
        return this.payments.handleRefundEvent('cashfree', { refundRef: str(refund.refund_id), providerOrderId: str(refund.order_id), status: status === 'SUCCESS' ? 'processed' : 'failed' });
      }
      case 'AMOUNT_COLLECTED':
      case 'VBA_AMOUNT_COLLECTED': {
        const vaId = str(data.vAccountId) ?? str(data.virtual_account_id);
        const ref = str(data.referenceId) ?? str(data.utr) ?? str(data.cf_payment_id);
        const amount = rupeesToPaiseBig(data.amount);
        if (!vaId || !ref || amount === undefined) return false;
        return this.payments.handleVirtualAccountCredit('cashfree', vaId, { paymentId: ref, amountPaise: amount, method: 'bank_transfer' });
      }
      default:
        return false;
    }
  }

  private async cashfreePayouts(type: string, body: Json): Promise<boolean> {
    const data = obj(body.data);
    const transferId = str(data.transfer_id);
    if (!transferId) return false;
    const status = mapCashfreeTransferStatus(str(data.status) ?? type.replace(/^TRANSFER_/, ''));
    if (!status) return false;
    return this.payouts.handleProviderUpdate(
      'cashfree',
      { providerPayoutId: transferId },
      { providerPayoutId: transferId, status, utr: str(data.transfer_utr), failureReason: str(data.status_description) },
    );
  }

  private async kycEvent(vendor: string, type: string, body: Json): Promise<boolean> {
    const data = obj(body.data);
    const ref = str(data.reference_id) ?? str(data.request_id) ?? str(body.request_id) ?? str(data.requestId);
    const verificationId = str(data.verification_id);
    if (/digilocker/i.test(type) || /digilocker/i.test(str(data.document_type) ?? '') || verificationId?.startsWith('hcdl_')) {
      const byVid = verificationId
        ? await this.prisma.kycVerification.findFirst({ where: { check: 'digilocker', provider: vendor, summary: { path: ['verificationId'], equals: verificationId } }, select: { state: true } })
        : null;
      const r = await this.kyc.completeDigilocker(byVid?.state ? { state: byVid.state } : { providerRef: ref, provider: vendor });
      return r.status !== 'failed' || !!r.creatorId;
    }
    if (/bank/i.test(type) && ref) {
      const status = str(data.account_status) ?? str(data.status);
      return this.kyc.handleBankValidationEvent(vendor, ref, {
        status: status === 'VALID' || status === 'completed' ? 'valid' : status === 'INVALID' || status === 'failed' ? 'invalid' : 'pending',
        registeredName: str(data.name_at_bank) ?? str(data.registered_name),
        ref,
      });
    }
    return false;
  }
}
