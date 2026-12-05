'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { brandApi } from '../endpoints/brand';
import { paymentsApi } from '../endpoints/common';
import { ApiError } from '../http';
import { qk } from '../keys';
import type { CheckoutOrder, PaymentsConfig, PaymentVerifyResult } from '../types';

const RAZORPAY_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
const CASHFREE_SRC = 'https://sdk.cashfree.com/js/v3/cashfree.js';

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}
interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', cb: (resp: { error?: { description?: string; code?: string } }) => void) => void;
}
type RazorpayCtor = new (opts: Record<string, unknown>) => RazorpayInstance;

interface CashfreeCheckoutResult {
  error?: { message?: string; code?: string };
  paymentDetails?: { paymentMessage?: string };
  redirect?: boolean;
}
type CashfreeFactory = (opts: { mode: 'sandbox' | 'production' }) => {
  checkout: (opts: { paymentSessionId: string; redirectTarget: '_modal' | '_self' | '_blank' }) => Promise<CashfreeCheckoutResult>;
};

declare global {
  interface Window {
    Razorpay?: RazorpayCtor;
    Cashfree?: CashfreeFactory;
  }
}

const scriptCache = new Map<string, Promise<void>>();

export function loadScript(src: string): Promise<void> {
  const cached = scriptCache.get(src);
  if (cached) return cached;
  const p = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing?.dataset.loaded === 'true') return resolve();
    const s = existing ?? document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => {
      s.dataset.loaded = 'true';
      resolve();
    };
    s.onerror = () => {
      scriptCache.delete(src);
      reject(new ApiError(0, 'CHECKOUT_UNAVAILABLE', 'Could not load the payment window. Check your connection or ad-blocker.'));
    };
    if (!existing) document.head.appendChild(s);
  });
  scriptCache.set(src, p);
  return p;
}

export interface CheckoutPrefill {
  name?: string;
  email?: string;
  contact?: string;
}

export interface PaymentCheckoutOptions {
  merchantName?: string;
  description?: string;
  prefill?: CheckoutPrefill;
  themeColor?: string;
}

function scriptFor(config: PaymentsConfig | undefined, provider: CheckoutOrder['provider'], fallback: string): string {
  const c = config?.brandCheckout;
  return c && c.provider === provider && c.scriptUrl ? c.scriptUrl : fallback;
}

async function openRazorpay(order: CheckoutOrder, opts: PaymentCheckoutOptions, scriptUrl: string): Promise<{ paymentId: string; signature: string }> {
  const rz = order.razorpay;
  if (!rz) throw new ApiError(500, 'CHECKOUT_MISCONFIGURED', 'Payment provider details are missing.');
  await loadScript(scriptUrl);
  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new ApiError(0, 'CHECKOUT_UNAVAILABLE', 'Razorpay failed to initialise.');
  return new Promise((resolve, reject) => {
    let settled = false;
    const instance = new Razorpay({
      key: rz.keyId,
      order_id: rz.orderId,
      amount: order.amountPaise,
      currency: order.currency || 'INR',
      name: opts.merchantName ?? rz.name ?? 'Velvet Pitch',
      description: opts.description ?? rz.description,
      prefill: { ...rz.prefill, ...opts.prefill },
      theme: { color: opts.themeColor ?? '#E46C93' },
      handler: (resp: RazorpaySuccess) => {
        settled = true;
        resolve({ paymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature });
      },
      modal: {
        ondismiss: () => {
          if (!settled) reject(new ApiError(0, 'PAYMENT_CANCELLED', 'Payment was cancelled.'));
        },
      },
    });
    instance.on('payment.failed', (resp) => {
      settled = true;
      reject(new ApiError(402, resp.error?.code ?? 'PAYMENT_FAILED', resp.error?.description ?? 'Payment failed. Please try again.'));
    });
    instance.open();
  });
}

async function openCashfree(order: CheckoutOrder, scriptUrl: string): Promise<void> {
  const cf = order.cashfree;
  if (!cf) throw new ApiError(500, 'CHECKOUT_MISCONFIGURED', 'Payment provider details are missing.');
  await loadScript(scriptUrl);
  const factory = window.Cashfree;
  if (!factory) throw new ApiError(0, 'CHECKOUT_UNAVAILABLE', 'Cashfree failed to initialise.');
  const result = await factory({ mode: cf.mode }).checkout({ paymentSessionId: cf.paymentSessionId, redirectTarget: '_modal' });
  if (result?.error) {
    const msg = result.error.message ?? 'Payment was not completed.';
    const cancelled = /cancel|closed|dismiss/i.test(msg) || result.error.code === 'payment_aborted';
    throw new ApiError(cancelled ? 0 : 402, cancelled ? 'PAYMENT_CANCELLED' : (result.error.code ?? 'PAYMENT_FAILED'), msg);
  }
}

export async function openProviderCheckout(
  checkout: { provider: string; amountPaise: number; currency?: string; razorpay?: unknown; cashfree?: unknown; orderId: string },
  description: string,
  config?: PaymentsConfig,
): Promise<{ paymentId?: string; signature?: string }> {
  const order = { ...checkout, currency: checkout.currency ?? 'INR' } as unknown as CheckoutOrder;
  if (checkout.provider === 'razorpay') return openRazorpay(order, { description }, scriptFor(config, 'razorpay', RAZORPAY_SRC));
  if (checkout.provider === 'cashfree') {
    await openCashfree(order, scriptFor(config, 'cashfree', CASHFREE_SRC));
    return {};
  }
  throw new ApiError(500, 'UNSUPPORTED_PROVIDER', `Unsupported payment provider: ${String(checkout.provider)}`);
}

export function usePaymentCheckout(opts: PaymentCheckoutOptions = {}) {
  const qc = useQueryClient();
  return useMutation<PaymentVerifyResult, ApiError | Error, { invoiceId: string; description?: string }>({
    mutationFn: async ({ invoiceId, description }) => {
      const [order, config] = await Promise.all([
        brandApi.payInvoice(invoiceId),
        qc.fetchQuery({ queryKey: qk.paymentsConfig, queryFn: paymentsApi.config, staleTime: 5 * 60_000 }).catch(() => undefined),
      ]);
      if (order.provider === 'razorpay') {
        const { paymentId, signature } = await openRazorpay(
          order,
          { ...opts, description: description ?? opts.description },
          scriptFor(config, 'razorpay', RAZORPAY_SRC),
        );
        return brandApi.verifyPayment({ provider: 'razorpay', orderId: order.orderId, paymentId, signature });
      }
      if (order.provider === 'cashfree') {
        await openCashfree(order, scriptFor(config, 'cashfree', CASHFREE_SRC));
        return brandApi.verifyPayment({ provider: 'cashfree', orderId: order.orderId });
      }
      throw new ApiError(500, 'UNSUPPORTED_PROVIDER', `Unsupported payment provider: ${String(order.provider)}`);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.brand.billing }),
  });
}
