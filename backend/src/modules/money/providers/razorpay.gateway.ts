import { Inject, Injectable } from '@nestjs/common';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import { verifyRazorpayCheckout } from '../domain/signatures.js';
import { basicAuth, obj, providerFetch, str } from './http.js';
import {
  ProviderError,
  type CustomerInfo,
  type GatewayPaymentResult,
  type PaymentGateway,
} from './provider.types.js';

type Json = Record<string, unknown>;

@Injectable()
export class RazorpayGateway implements PaymentGateway {
  readonly key = 'razorpay' as const;

  constructor(@Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig) {}

  configured(mode: ProviderMode): boolean {
    const { keyId, keySecret } = this.cfg.razorpay;
    if (!keyId || !keySecret) return false;
    if (keyId.startsWith('rzp_live_')) return mode === 'live';
    if (keyId.startsWith('rzp_test_')) return mode === 'test';
    return true;
  }

  keyId(): string | undefined {
    return this.cfg.razorpay.keyId;
  }

  private base(mode: ProviderMode): string {
    return `${this.cfg.baseUrls(mode).razorpayApi}/v1`;
  }

  private auth(): string {
    const { keyId, keySecret } = this.cfg.razorpay;
    if (!keyId || !keySecret) throw new ProviderError('razorpay', 'Razorpay credentials are not configured');
    return basicAuth(keyId, keySecret);
  }

  private async call<T = Json>(mode: ProviderMode, method: 'GET' | 'POST', path: string, body?: unknown, headers?: Record<string, string>, allowStatus?: number[]): Promise<T | null> {
    return providerFetch<T>('razorpay', {
      method,
      url: `${this.base(mode)}${path}`,
      headers: { authorization: this.auth(), ...headers },
      body,
      allowStatus,
    });
  }

  async ping(mode: ProviderMode): Promise<void> {
    await this.call(mode, 'GET', '/orders?count=1');
  }

  async createOrder(
    input: { orderRef: string; amountPaise: bigint; receipt: string; notes: Record<string, string>; customer: CustomerInfo },
    mode: ProviderMode,
  ) {
    const res = obj(
      await this.call(mode, 'POST', '/orders', {
        amount: Number(input.amountPaise),
        currency: 'INR',
        receipt: input.receipt.slice(0, 40),
        notes: { ...input.notes, orderRef: input.orderRef },
        payment_capture: 1,
      }),
    );
    const id = str(res.id);
    if (!id) throw new ProviderError('razorpay', 'order id missing in response');
    return { providerOrderId: id, raw: res };
  }

  async verifyPayment(input: { providerOrderId: string; paymentId?: string; signature?: string }, mode: ProviderMode): Promise<GatewayPaymentResult> {
    if (!input.paymentId || !verifyRazorpayCheckout(input.providerOrderId, input.paymentId, input.signature, this.cfg.razorpay.keySecret)) {
      return { status: 'failed', providerOrderId: input.providerOrderId, failureReason: 'INVALID_SIGNATURE' };
    }
    const payment = obj(await this.call(mode, 'GET', `/payments/${encodeURIComponent(input.paymentId)}`));
    return this.fromPayment(input.providerOrderId, payment);
  }

  async fetchOrder(providerOrderId: string, mode: ProviderMode): Promise<GatewayPaymentResult> {
    const order = obj(await this.call(mode, 'GET', `/orders/${encodeURIComponent(providerOrderId)}`));
    const payments = obj(await this.call(mode, 'GET', `/orders/${encodeURIComponent(providerOrderId)}/payments`));
    const items = Array.isArray(payments.items) ? (payments.items as Json[]) : [];
    const captured = items.find((p) => p.status === 'captured');
    if (captured) return this.fromPayment(providerOrderId, captured);
    if (order.status === 'paid') return { status: 'paid', providerOrderId, amountPaise: BigInt(Number(order.amount_paid ?? order.amount ?? 0)) };
    const failed = items.length > 0 && items.every((p) => p.status === 'failed');
    const last = items[0];
    return {
      status: failed ? 'failed' : 'pending',
      providerOrderId,
      providerPaymentId: last ? str(last.id) : undefined,
      failureReason: failed && last ? str(last.error_description) : undefined,
    };
  }

  private fromPayment(providerOrderId: string, p: Json): GatewayPaymentResult {
    const status = str(p.status);
    const orderId = str(p.order_id);
    if (orderId && orderId !== providerOrderId) {
      return { status: 'failed', providerOrderId, failureReason: 'ORDER_MISMATCH' };
    }
    return {
      status: status === 'captured' ? 'paid' : status === 'failed' ? 'failed' : 'pending',
      providerOrderId,
      providerPaymentId: str(p.id),
      amountPaise: p.amount !== undefined ? BigInt(Number(p.amount)) : undefined,
      method: str(p.method),
      failureReason: str(p.error_description),
    };
  }

  async refund(input: { providerOrderId: string; providerPaymentId?: string; amountPaise: bigint; refundRef: string; note?: string }, mode: ProviderMode) {
    let paymentId = input.providerPaymentId;
    if (!paymentId) {
      const r = await this.fetchOrder(input.providerOrderId, mode);
      paymentId = r.status === 'paid' ? r.providerPaymentId : undefined;
    }
    if (!paymentId) throw new ProviderError('razorpay', 'no captured payment to refund');
    const res = obj(
      await this.call(
        mode,
        'POST',
        `/payments/${encodeURIComponent(paymentId)}/refund`,
        { amount: Number(input.amountPaise), receipt: input.refundRef.slice(0, 40), notes: { reason: (input.note ?? '').slice(0, 250) } },
        { 'X-Refund-Idempotency': input.refundRef },
      ),
    );
    return { refundId: str(res.id) ?? input.refundRef, status: str(res.status) ?? 'pending' };
  }

  async createPaymentLink(
    input: { ref: string; amountPaise: bigint; description: string; customer: CustomerInfo; notes: Record<string, string>; expireAt?: Date; callbackUrl?: string },
    mode: ProviderMode,
  ) {
    const res = obj(
      await this.call(mode, 'POST', '/payment_links', {
        amount: Number(input.amountPaise),
        currency: 'INR',
        accept_partial: false,
        reference_id: input.ref.slice(0, 40),
        description: input.description.slice(0, 2048),
        customer: { name: input.customer.name, email: input.customer.email ?? undefined, contact: input.customer.phone ?? undefined },
        notify: { email: !!input.customer.email, sms: !!input.customer.phone },
        reminder_enable: true,
        notes: input.notes,
        expire_by: input.expireAt ? Math.floor(input.expireAt.getTime() / 1000) : undefined,
        callback_url: input.callbackUrl,
        callback_method: input.callbackUrl ? 'get' : undefined,
      }),
    );
    const id = str(res.id);
    const url = str(res.short_url);
    if (!id || !url) throw new ProviderError('razorpay', 'payment link response incomplete');
    return { linkId: id, url };
  }

  async createVirtualAccount(input: { ref: string; customer: CustomerInfo; description: string; notes: Record<string, string> }, mode: ProviderMode) {
    const res = obj(
      await this.call(mode, 'POST', '/virtual_accounts', {
        receivers: { types: ['bank_account'] },
        description: input.description.slice(0, 2048),
        notes: { ...input.notes, ref: input.ref },
      }),
    );
    const id = str(res.id);
    if (!id) throw new ProviderError('razorpay', 'virtual account id missing');
    const receivers = Array.isArray(res.receivers) ? (res.receivers as Json[]) : [];
    const bank = receivers.find((r) => r.entity === 'bank_account');
    const vpa = receivers.find((r) => r.entity === 'vpa');
    return { ref: id, accountNumber: bank ? str(bank.account_number) : undefined, ifsc: bank ? str(bank.ifsc) : undefined, vpa: vpa ? str(vpa.address) : undefined };
  }
}
