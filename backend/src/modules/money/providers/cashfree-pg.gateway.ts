import { Inject, Injectable } from '@nestjs/common';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import { obj, paiseToRupeeNumber, providerFetch, rupeesToPaiseBig, str } from './http.js';
import {
  ProviderError,
  type CustomerInfo,
  type GatewayPaymentResult,
  type PaymentGateway,
} from './provider.types.js';

type Json = Record<string, unknown>;

export function cfId(s: string, max = 45): string {
  return s.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, max);
}

function cfPhone(phone?: string | null): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : undefined;
}

@Injectable()
export class CashfreePgGateway implements PaymentGateway {
  readonly key = 'cashfree' as const;
  private acToken: { value: string; exp: number; mode: ProviderMode } | null = null;

  constructor(@Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig) {}

  configured(_mode: ProviderMode): boolean {
    return !!this.cfg.cashfree.appId && !!this.cfg.cashfree.secretKey;
  }

  private headers(idempotencyKey?: string): Record<string, string> {
    const { appId, secretKey, pgApiVersion } = this.cfg.cashfree;
    if (!appId || !secretKey) throw new ProviderError('cashfree', 'Cashfree PG credentials are not configured');
    const h: Record<string, string> = { 'x-client-id': appId, 'x-client-secret': secretKey, 'x-api-version': pgApiVersion };
    if (idempotencyKey) h['x-idempotency-key'] = idempotencyKey;
    return h;
  }

  private async call<T = Json>(mode: ProviderMode, method: 'GET' | 'POST', path: string, body?: unknown, idem?: string, allowStatus?: number[]) {
    return providerFetch<T>('cashfree', {
      method,
      url: `${this.cfg.baseUrls(mode).cashfreePg}${path}`,
      headers: this.headers(idem),
      body,
      allowStatus,
    });
  }

  async ping(mode: ProviderMode): Promise<void> {
    await this.call(mode, 'GET', '/orders/velvet_health_probe', undefined, undefined, [404]);
  }

  private customer(c: CustomerInfo) {
    const phone = cfPhone(c.phone);
    if (!phone) throw new ProviderError('cashfree', 'customer phone is required for Cashfree checkout', 422, false, 'CUSTOMER_PHONE_REQUIRED');
    return { customer_id: cfId(c.id, 50), customer_name: c.name.slice(0, 100), customer_email: c.email ?? undefined, customer_phone: phone };
  }

  async createOrder(
    input: { orderRef: string; amountPaise: bigint; receipt: string; notes: Record<string, string>; customer: CustomerInfo; returnUrl?: string; notifyUrl?: string },
    mode: ProviderMode,
  ) {
    const orderId = cfId(input.orderRef);
    const res = obj(
      await this.call(
        mode,
        'POST',
        '/orders',
        {
          order_id: orderId,
          order_amount: paiseToRupeeNumber(input.amountPaise),
          order_currency: 'INR',
          customer_details: this.customer(input.customer),
          order_meta: {
            return_url: input.returnUrl ? `${input.returnUrl}${input.returnUrl.includes('?') ? '&' : '?'}order_id={order_id}` : undefined,
            notify_url: input.notifyUrl,
          },
          order_note: input.receipt.slice(0, 200),
          order_tags: input.notes,
        },
        orderId,
      ),
    );
    const sessionId = str(res.payment_session_id);
    if (!sessionId) throw new ProviderError('cashfree', 'payment_session_id missing');
    return { providerOrderId: str(res.order_id) ?? orderId, paymentSessionId: sessionId, raw: res };
  }

  async verifyPayment(input: { providerOrderId: string }, mode: ProviderMode): Promise<GatewayPaymentResult> {
    return this.fetchOrder(input.providerOrderId, mode);
  }

  async fetchOrder(providerOrderId: string, mode: ProviderMode): Promise<GatewayPaymentResult> {
    const order = obj(await this.call(mode, 'GET', `/orders/${encodeURIComponent(providerOrderId)}`));
    const orderStatus = str(order.order_status);
    const paymentsRaw = await this.call<unknown>(mode, 'GET', `/orders/${encodeURIComponent(providerOrderId)}/payments`);
    const payments = Array.isArray(paymentsRaw) ? (paymentsRaw as Json[]) : [];
    const success = payments.find((p) => p.payment_status === 'SUCCESS');
    if (orderStatus === 'PAID' || success) {
      return {
        status: 'paid',
        providerOrderId,
        providerPaymentId: success ? str(success.cf_payment_id) : undefined,
        amountPaise: rupeesToPaiseBig(success?.payment_amount ?? order.order_amount),
        method: success ? str(success.payment_group) : undefined,
      };
    }
    if (orderStatus === 'EXPIRED' || orderStatus === 'TERMINATED') {
      return { status: 'failed', providerOrderId, failureReason: `order_status=${orderStatus}` };
    }
    const last = payments[0];
    return {
      status: last && (last.payment_status === 'FAILED' || last.payment_status === 'USER_DROPPED') ? 'failed' : 'pending',
      providerOrderId,
      providerPaymentId: last ? str(last.cf_payment_id) : undefined,
      failureReason: last ? str(last.payment_message) : undefined,
    };
  }

  async refund(input: { providerOrderId: string; amountPaise: bigint; refundRef: string; note?: string }, mode: ProviderMode) {
    const refundId = cfId(input.refundRef, 40);
    const res = obj(
      await this.call(
        mode,
        'POST',
        `/orders/${encodeURIComponent(input.providerOrderId)}/refunds`,
        { refund_amount: paiseToRupeeNumber(input.amountPaise), refund_id: refundId, refund_note: (input.note ?? 'Velvet Pitch refund').slice(0, 100) },
        refundId,
      ),
    );
    return { refundId: str(res.cf_refund_id) ?? refundId, status: str(res.refund_status) ?? 'PENDING' };
  }

  async createPaymentLink(
    input: { ref: string; amountPaise: bigint; description: string; customer: CustomerInfo; notes: Record<string, string>; expireAt?: Date; callbackUrl?: string },
    mode: ProviderMode,
  ) {
    const linkId = cfId(input.ref, 50);
    const c = this.customer(input.customer);
    const res = obj(
      await this.call(
        mode,
        'POST',
        '/links',
        {
          link_id: linkId,
          link_amount: paiseToRupeeNumber(input.amountPaise),
          link_currency: 'INR',
          link_purpose: input.description.slice(0, 500),
          customer_details: { customer_name: c.customer_name, customer_email: c.customer_email, customer_phone: c.customer_phone },
          link_partial_payments: false,
          link_notify: { send_email: !!c.customer_email, send_sms: true },
          link_notes: input.notes,
          link_expiry_time: input.expireAt?.toISOString(),
          link_meta: input.callbackUrl ? { return_url: input.callbackUrl } : undefined,
        },
        linkId,
      ),
    );
    const url = str(res.link_url);
    if (!url) throw new ProviderError('cashfree', 'link_url missing');
    return { linkId: str(res.link_id) ?? linkId, url };
  }

  private async autoCollectToken(mode: ProviderMode): Promise<string> {
    if (this.acToken && this.acToken.mode === mode && this.acToken.exp > Date.now() + 30_000) return this.acToken.value;
    const id = this.cfg.env.CASHFREE_AUTOCOLLECT_CLIENT_ID ?? this.cfg.cashfree.payoutClientId;
    const secret = this.cfg.env.CASHFREE_AUTOCOLLECT_CLIENT_SECRET ?? this.cfg.cashfree.payoutClientSecret;
    if (!id || !secret) throw new ProviderError('cashfree', 'Cashfree Auto Collect credentials are not configured');
    const res = obj(
      await providerFetch('cashfree', {
        method: 'POST',
        url: `${this.cfg.baseUrls(mode).cashfreeAutoCollect}/authorize`,
        headers: { 'X-Client-Id': id, 'X-Client-Secret': secret },
      }),
    );
    const token = str(obj(res.data).token);
    if (!token) throw new ProviderError('cashfree', `auto collect authorize failed: ${str(res.message) ?? 'no token'}`);
    this.acToken = { value: token, exp: Date.now() + 4 * 60_000, mode };
    return token;
  }

  async createVirtualAccount(input: { ref: string; customer: CustomerInfo; description: string; notes: Record<string, string> }, mode: ProviderMode) {
    const token = await this.autoCollectToken(mode);
    const vAccountId = input.ref.replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
    const phone = cfPhone(input.customer.phone);
    if (!phone) throw new ProviderError('cashfree', 'customer phone is required for Auto Collect', 422, false, 'CUSTOMER_PHONE_REQUIRED');
    const res = obj(
      await providerFetch('cashfree', {
        method: 'POST',
        url: `${this.cfg.baseUrls(mode).cashfreeAutoCollect}/createVA`,
        headers: { authorization: `Bearer ${token}` },
        body: { vAccountId, name: input.customer.name.slice(0, 100), phone, email: input.customer.email ?? undefined },
      }),
    );
    if (str(res.status) && str(res.status) !== 'SUCCESS') throw new ProviderError('cashfree', `createVA failed: ${str(res.message) ?? 'unknown'}`);
    const data = obj(res.data);
    return { ref: vAccountId, accountNumber: str(data.accountNumber), ifsc: str(data.ifsc) };
  }
}
