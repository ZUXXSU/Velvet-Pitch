import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { formatInr } from '@velvet/shared/money';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AppError } from '../../../common/errors.js';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import { addDays, startOfIstMonth, toJson } from '../domain/money-math.js';
import { canTransitionOrder, type OrderState } from '../domain/state-machines.js';
import { amountDue, requireBrand } from '../dto/mappers.js';
import type { PaymentVerifyInput } from '../dto/schemas.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import { IntegrationSettingsService } from '../integrations/integration-settings.service.js';
import { ProviderRouter } from '../integrations/provider-router.js';
import type { CustomerInfo, GatewayPaymentResult, PaymentProviderKey } from '../providers/provider.types.js';
import { MoneyNotifier } from '../shared/money-notifier.service.js';
import type { Tx } from '../shared/tx.js';

const PAYER_ROLES = new Set(['owner', 'finance']);
const ORDER_REUSE_MS = 30 * 60_000;

export interface CheckoutPayload {
  provider: PaymentProviderKey;
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  invoiceId: string;
  invoiceNumber: string;
  mode: ProviderMode;
  razorpay?: { keyId: string; orderId: string; name: string; description: string; prefill: { name?: string; email?: string; contact?: string } };
  cashfree?: { paymentSessionId: string; mode: 'sandbox' | 'production' };
  razorpayOrderId?: string;
  keyId?: string;
}

@Injectable()
export class PaymentsService {
  private readonly log = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly router: ProviderRouter,
    private readonly settings: IntegrationSettingsService,
    private readonly invoices: InvoicesService,
    private readonly notifier: MoneyNotifier,
    private readonly audit: AuditService,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  async publicConfig() {
    const s = await this.settings.get('brand_checkout');
    let provider: PaymentProviderKey = s.primaryProvider === 'cashfree' ? 'cashfree' : 'razorpay';
    let enabled = s.enabled;
    if (enabled) {
      try {
        const routes = await this.router.for('brand_checkout');
        provider = routes[0]!.provider as PaymentProviderKey;
      } catch {
        enabled = false;
      }
    }
    const urls = this.cfg.baseUrls(s.mode);
    return {
      brandCheckout: {
        enabled,
        provider,
        keyId: provider === 'razorpay' ? this.cfg.razorpay.keyId : undefined,
        mode: s.mode,
        scriptUrl: provider === 'razorpay' ? urls.razorpayCheckout : urls.cashfreeSdk,
        cashfreeMode: provider === 'cashfree' ? (s.mode === 'live' ? 'production' : 'sandbox') : undefined,
      },
    };
  }

  private async brandCustomer(brandId: string, actingUserId?: string): Promise<CustomerInfo> {
    const brand = await this.prisma.brand.findUnique({ where: { id: brandId }, select: { id: true, name: true, legalName: true, billingEmail: true, gstin: true } });
    if (!brand) throw new AppError('BRAND_NOT_FOUND', 'Brand not found', 404);
    const users = await this.prisma.brandMember.findMany({
      where: { brandId, removedAt: null, OR: [{ role: 'owner' }, ...(actingUserId ? [{ userId: actingUserId }] : [])] },
      select: { userId: true, role: true, user: { select: { email: true, phone: true } } },
    });
    const acting = users.find((u) => u.userId === actingUserId);
    const owner = users.find((u) => u.role === 'owner');
    return {
      id: brand.id,
      name: brand.legalName ?? brand.name,
      email: brand.billingEmail ?? acting?.user.email ?? owner?.user.email ?? null,
      phone: acting?.user.phone ?? owner?.user.phone ?? null,
      gstin: brand.gstin,
    };
  }

  async payInvoice(user: AuthUser, invoiceId: string): Promise<CheckoutPayload> {
    const brandId = requireBrand(user);
    if (user.brandRole && !PAYER_ROLES.has(user.brandRole)) throw new AppError('FORBIDDEN', 'Only owners and finance members can pay invoices', 403);
    const inv = await this.invoices.getForBrand(brandId, invoiceId);
    if (inv.status === 'paid') throw new AppError('INVOICE_ALREADY_PAID', 'Invoice is already paid', 409);
    if (inv.status === 'void') throw new AppError('INVOICE_VOID', 'Invoice is void', 409);
    const due = amountDue(inv);
    if (due <= 0n) throw new AppError('INVOICE_ALREADY_PAID', 'Nothing is due on this invoice', 409);

    const routes = await this.router.for('brand_checkout');
    const reusable = await this.prisma.paymentOrder.findFirst({
      where: {
        invoiceId,
        brandId,
        kind: 'order',
        status: { in: ['created', 'attempted'] },
        amountPaise: due,
        provider: { in: routes.map((r) => r.provider as PaymentProviderKey) },
        createdAt: { gte: new Date(Date.now() - ORDER_REUSE_MS) },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (reusable && reusable.provider === routes[0]!.provider) {
      return this.checkoutPayload(reusable.provider as PaymentProviderKey, reusable.providerOrderId, reusable.paymentSessionId, due, inv, reusable.mode as ProviderMode, brandId, user.userId);
    }

    const customer = await this.brandCustomer(brandId, user.userId);
    const orderRef = `hc_${randomUUID().replace(/-/g, '')}`;
    const returnBase = this.cfg.publicWebUrl ? `${this.cfg.publicWebUrl.replace(/\/$/, '')}/billing/` : undefined;
    const notifyUrl = this.cfg.publicApiUrl ? `${this.cfg.publicApiUrl.replace(/\/$/, '')}/v1/webhooks/cashfree` : undefined;
    const { result, route } = await this.router.run('brand_checkout', (r) =>
      this.router.gateway(r.provider).createOrder(
        {
          orderRef,
          amountPaise: due,
          receipt: inv.number,
          notes: { invoiceId: inv.id, invoiceNumber: inv.number, brandId, campaignId: inv.campaignId ?? '' },
          customer,
          returnUrl: returnBase,
          notifyUrl,
        },
        r.mode,
      ),
    );
    const order = await this.prisma.paymentOrder.create({
      data: {
        brandId,
        invoiceId: inv.id,
        provider: route.provider as PaymentProviderKey,
        kind: 'order',
        providerOrderId: result.providerOrderId,
        paymentSessionId: result.paymentSessionId ?? null,
        amountPaise: due,
        currency: 'INR',
        status: 'created',
        mode: route.mode,
        receipt: inv.number,
        notes: toJson({ orderRef, invoiceNumber: inv.number, fallback: route.isFallback }),
        idempotencyKey: orderRef,
        createdById: user.userId,
      },
    });
    return this.checkoutPayload(order.provider as PaymentProviderKey, order.providerOrderId, order.paymentSessionId, due, inv, route.mode, brandId, user.userId);
  }

  private async checkoutPayload(
    provider: PaymentProviderKey,
    providerOrderId: string,
    paymentSessionId: string | null,
    due: bigint,
    inv: { id: string; number: string; brandName: string },
    mode: ProviderMode,
    brandId: string,
    userId: string,
  ): Promise<CheckoutPayload> {
    const base: CheckoutPayload = { provider, orderId: providerOrderId, amountPaise: Number(due), currency: 'INR', invoiceId: inv.id, invoiceNumber: inv.number, mode };
    if (provider === 'razorpay') {
      const keyId = this.cfg.razorpay.keyId;
      if (!keyId) throw new AppError('PROVIDER_NOT_CONFIGURED', 'Razorpay is not configured', 503);
      const c = await this.brandCustomer(brandId, userId);
      return {
        ...base,
        razorpay: {
          keyId,
          orderId: providerOrderId,
          name: this.cfg.supplier.legalName,
          description: `Invoice ${inv.number}`,
          prefill: { name: c.name, email: c.email ?? undefined, contact: c.phone ?? undefined },
        },
        razorpayOrderId: providerOrderId,
        keyId,
      };
    }
    if (!paymentSessionId) throw new AppError('PROVIDER_ERROR', 'Cashfree session missing', 502);
    return { ...base, cashfree: { paymentSessionId, mode: mode === 'live' ? 'production' : 'sandbox' } };
  }

  async verify(user: AuthUser, input: PaymentVerifyInput) {
    const brandId = requireBrand(user);
    const order = await this.prisma.paymentOrder.findFirst({
      where: { brandId, providerOrderId: input.orderId!, ...(input.provider ? { provider: input.provider } : {}) },
    });
    if (!order) throw new AppError('ORDER_NOT_FOUND', 'Payment order not found', 404);
    if (order.status === 'paid' || order.status === 'refunded') {
      return { status: 'paid' as const, provider: order.provider, orderId: order.providerOrderId, invoiceId: order.invoiceId ?? undefined };
    }
    let result: GatewayPaymentResult;
    try {
      result = await this.router.gateway(order.provider).verifyPayment(
        { providerOrderId: order.providerOrderId, paymentId: input.paymentId, signature: input.signature },
        order.mode as ProviderMode,
      );
    } catch (err) {
      throw this.router.toAppError(err);
    }
    if (result.failureReason === 'INVALID_SIGNATURE' || result.failureReason === 'ORDER_MISMATCH') {
      await this.audit.record({ actorId: user.userId, action: 'payment.verify_failed', entityType: 'payment_order', entityId: order.id, after: { reason: result.failureReason } });
      throw new AppError('PAYMENT_SIGNATURE_INVALID', 'Payment verification failed', 400);
    }
    await this.applyGatewayResult(order.id, result, input.signature ? true : undefined);
    const fresh = await this.prisma.paymentOrder.findUniqueOrThrow({ where: { id: order.id } });
    return {
      status: fresh.status === 'paid' ? ('paid' as const) : fresh.status === 'failed' ? ('failed' as const) : ('processing' as const),
      provider: fresh.provider,
      orderId: fresh.providerOrderId,
      invoiceId: fresh.invoiceId ?? undefined,
    };
  }

  async applyGatewayResult(orderRowId: string, result: GatewayPaymentResult, signatureVerified?: boolean): Promise<void> {
    if (result.status === 'paid') {
      await this.markOrderPaid(orderRowId, { paymentId: result.providerPaymentId, amountPaise: result.amountPaise, method: result.method, signatureVerified });
      return;
    }
    const target: OrderState = result.status === 'failed' ? 'failed' : 'attempted';
    await this.transitionOrder(orderRowId, target, { providerPaymentId: result.providerPaymentId, failureReason: result.failureReason });
  }

  private async transitionOrder(orderRowId: string, to: OrderState, extra: { providerPaymentId?: string; failureReason?: string } = {}): Promise<boolean> {
    const order = await this.prisma.paymentOrder.findUnique({ where: { id: orderRowId }, select: { status: true } });
    if (!order || !canTransitionOrder(order.status, to)) return false;
    const res = await this.prisma.paymentOrder.updateMany({
      where: { id: orderRowId, status: order.status },
      data: {
        status: to,
        ...(extra.providerPaymentId ? { providerPaymentId: extra.providerPaymentId } : {}),
        ...(extra.failureReason ? { failureReason: extra.failureReason.slice(0, 500) } : {}),
      },
    });
    return res.count > 0;
  }

  async markOrderPaid(orderRowId: string, info: { paymentId?: string; amountPaise?: bigint; method?: string; signatureVerified?: boolean; paidAt?: Date }): Promise<boolean> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ status: string }[]>`SELECT status::text AS status FROM payment_orders WHERE id = ${orderRowId}::uuid FOR UPDATE`;
      const current = locked[0]?.status;
      if (!current || !canTransitionOrder(current, 'paid')) return null;
      const order = await tx.paymentOrder.update({
        where: { id: orderRowId },
        data: {
          status: 'paid',
          paidAt: info.paidAt ?? new Date(),
          ...(info.paymentId ? { providerPaymentId: info.paymentId } : {}),
          ...(info.method ? { method: info.method } : {}),
          ...(info.signatureVerified ? { signatureVerified: true } : {}),
          failureReason: null,
        },
      });
      const amount = info.amountPaise ?? order.amountPaise;
      let paidInvoice: { id: string; number: string } | null = null;
      if (order.invoiceId) {
        const r = await this.invoices.recordPayment(tx, order.invoiceId, amount, order.paidAt ?? new Date());
        await tx.paymentOrder.update({ where: { id: order.id }, data: { allocatedPaise: r.appliedPaise } });
        if (r.paid) paidInvoice = await tx.invoice.findUnique({ where: { id: order.invoiceId }, select: { id: true, number: true } });
      } else if (order.kind !== 'escrow') {
        await this.allocateToInvoices(tx, order.id, order.brandId, amount);
      }
      return { order, amount, paidInvoice };
    });
    if (!outcome) return false;
    await this.audit.record({
      actorId: null,
      actorType: 'system',
      action: 'payment.captured',
      entityType: 'payment_order',
      entityId: outcome.order.id,
      after: { provider: outcome.order.provider, amountPaise: outcome.amount.toString(), invoiceId: outcome.order.invoiceId },
    });
    await this.notifier.brandFinance(outcome.order.brandId, {
      type: 'invoice',
      title: 'Payment received',
      body: outcome.paidInvoice ? `${formatInr(outcome.amount)} received — invoice ${outcome.paidInvoice.number} is paid` : `${formatInr(outcome.amount)} received`,
      deepLink: '/billing/',
    });
    if (outcome.paidInvoice) {
      await this.notifier.brandBillingEmail(outcome.order.brandId, {
        subject: `Payment received for ${outcome.paidInvoice.number}`,
        heading: 'Thank you — payment received',
        paragraphs: [`We received ${formatInr(outcome.amount)} against invoice ${outcome.paidInvoice.number}.`, 'The invoice is now marked as paid.'],
      });
    }
    return true;
  }

  async allocateToInvoices(tx: Tx, orderRowId: string, brandId: string, amountPaise: bigint): Promise<bigint> {
    let remaining = amountPaise;
    const open = await tx.invoice.findMany({ where: { brandId, kind: 'brand', status: { in: ['pending', 'draft'] } }, orderBy: [{ dueAt: 'asc' }, { issuedAt: 'asc' }] });
    for (const inv of open) {
      if (remaining <= 0n) break;
      const due = amountDue(inv);
      if (due <= 0n || due > remaining) continue;
      const r = await this.invoices.recordPayment(tx, inv.id, due);
      remaining -= r.appliedPaise;
    }
    const allocated = amountPaise - remaining;
    await tx.paymentOrder.update({ where: { id: orderRowId }, data: { allocatedPaise: allocated } });
    return allocated;
  }

  async handleOrderEvent(provider: PaymentProviderKey, providerOrderId: string, ev: { status: 'paid' | 'failed' | 'attempted'; paymentId?: string; amountPaise?: bigint; method?: string; failureReason?: string }): Promise<boolean> {
    const order = await this.prisma.paymentOrder.findUnique({ where: { provider_providerOrderId: { provider, providerOrderId } } });
    if (!order) return false;
    if (ev.status === 'paid') return this.markOrderPaid(order.id, { paymentId: ev.paymentId, amountPaise: ev.amountPaise, method: ev.method });
    return this.transitionOrder(order.id, ev.status, { providerPaymentId: ev.paymentId, failureReason: ev.failureReason });
  }

  async handleRefundEvent(provider: PaymentProviderKey, ref: { refundRef?: string; providerOrderId?: string; paymentId?: string; status: 'processed' | 'failed' }): Promise<boolean> {
    if (ref.status !== 'processed') return false;
    const penalty = ref.refundRef ? await this.prisma.penalty.findFirst({ where: { refundRef: ref.refundRef } }) : null;
    if (penalty && penalty.status !== 'refunded') {
      await this.prisma.penalty.update({ where: { id: penalty.id }, data: { status: 'refunded', appliedAt: new Date() } });
      if (penalty.creditNoteId) await this.prisma.creditNote.update({ where: { id: penalty.creditNoteId }, data: { status: 'refunded' } });
      return true;
    }
    return false;
  }

  async handleVirtualAccountCredit(provider: PaymentProviderKey, vaRef: string, payment: { paymentId: string; amountPaise: bigint; method?: string; paidAt?: Date }): Promise<boolean> {
    const va = await this.prisma.virtualAccount.findUnique({ where: { provider_providerRef: { provider, providerRef: vaRef } } });
    if (!va) {
      this.log.warn(`VA credit for unknown ${provider} account ${vaRef}`);
      return false;
    }
    const existing = await this.prisma.paymentOrder.findUnique({ where: { provider_providerOrderId: { provider, providerOrderId: payment.paymentId } } });
    if (existing) return false;
    const order = await this.prisma.paymentOrder.create({
      data: {
        brandId: va.brandId,
        provider,
        kind: 'virtual_account',
        providerOrderId: payment.paymentId,
        providerPaymentId: payment.paymentId,
        virtualAccountId: va.id,
        amountPaise: payment.amountPaise,
        status: 'created',
        mode: va.mode,
        method: payment.method ?? 'bank_transfer',
        receipt: `VA ${va.accountNumber?.slice(-4) ?? ''}`.trim(),
      },
    });
    return this.markOrderPaid(order.id, { paymentId: payment.paymentId, amountPaise: payment.amountPaise, method: payment.method, paidAt: payment.paidAt });
  }

  async billingSummary(brandId: string) {
    const now = new Date();
    const [open, paidMtd, paidAll, credits, unallocated, va, last] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { brandId, kind: 'brand', status: { in: ['pending', 'draft'] } },
        select: { totalPaise: true, creditAppliedPaise: true, amountPaidPaise: true, dueAt: true, status: true },
      }),
      this.prisma.paymentOrder.aggregate({ where: { brandId, status: 'paid', paidAt: { gte: startOfIstMonth(now) } }, _sum: { amountPaise: true } }),
      this.prisma.paymentOrder.aggregate({ where: { brandId, status: 'paid' }, _sum: { amountPaise: true } }),
      this.prisma.creditNote.aggregate({ where: { brandId, status: 'issued' }, _sum: { totalPaise: true } }),
      this.prisma.paymentOrder.findMany({ where: { brandId, status: 'paid', kind: 'virtual_account' }, select: { amountPaise: true, allocatedPaise: true } }),
      this.prisma.virtualAccount.findFirst({ where: { brandId, status: 'active' }, orderBy: { createdAt: 'desc' } }),
      this.prisma.paymentOrder.findFirst({ where: { brandId, status: 'paid' }, orderBy: { paidAt: 'desc' }, select: { amountPaise: true, paidAt: true, provider: true } }),
    ]);
    let outstanding = 0n;
    let overdue = 0n;
    for (const inv of open) {
      const due = amountDue(inv);
      outstanding += due;
      if (inv.dueAt && inv.dueAt < now) overdue += due;
    }
    const unallocatedPaise = unallocated.reduce((acc, p) => acc + (p.amountPaise - p.allocatedPaise), 0n);
    return {
      outstandingPaise: Number(outstanding),
      overduePaise: Number(overdue),
      openInvoices: open.length,
      paidThisMonthPaise: Number(paidMtd._sum.amountPaise ?? 0n),
      paidLifetimePaise: Number(paidAll._sum.amountPaise ?? 0n),
      creditBalancePaise: Number(credits._sum.totalPaise ?? 0n),
      unallocatedPaise: Number(unallocatedPaise),
      lastPayment: last?.paidAt ? { amountPaise: Number(last.amountPaise), paidAt: last.paidAt.toISOString(), provider: last.provider } : undefined,
      virtualAccount: va ? { provider: va.provider, accountNumber: va.accountNumber ?? undefined, ifsc: va.ifsc ?? undefined, vpa: va.vpa ?? undefined, beneficiaryName: this.cfg.supplier.legalName } : undefined,
    };
  }

  async createPaymentLink(brandId: string, input: { invoiceId?: string; amountPaise?: number; description?: string; expireInDays?: number }, actorId: string) {
    let amount: bigint;
    let invoice: { id: string; number: string } | null = null;
    if (input.invoiceId) {
      const inv = await this.prisma.invoice.findFirst({ where: { id: input.invoiceId, brandId, kind: 'brand' } });
      if (!inv) throw new AppError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
      amount = amountDue(inv);
      if (amount <= 0n || inv.status === 'paid' || inv.status === 'void') throw new AppError('INVOICE_ALREADY_PAID', 'Nothing is due on this invoice', 409);
      invoice = { id: inv.id, number: inv.number };
    } else {
      amount = BigInt(input.amountPaise!);
    }
    const customer = await this.brandCustomer(brandId);
    const ref = `hcl_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
    const description = input.description ?? (invoice ? `Velvet Pitch invoice ${invoice.number}` : 'Velvet Pitch payment');
    const expireAt = addDays(new Date(), input.expireInDays ?? 30);
    const { result, route } = await this.router.run('payment_links', (r) =>
      this.router.gateway(r.provider).createPaymentLink(
        { ref, amountPaise: amount, description, customer, notes: { brandId, invoiceId: invoice?.id ?? '', ref }, expireAt },
        r.mode,
      ),
    );
    const order = await this.prisma.paymentOrder.create({
      data: {
        brandId,
        invoiceId: invoice?.id ?? null,
        provider: route.provider as PaymentProviderKey,
        kind: 'payment_link',
        providerOrderId: result.linkId,
        paymentLinkUrl: result.url,
        amountPaise: amount,
        status: 'created',
        mode: route.mode,
        receipt: invoice?.number ?? ref,
        idempotencyKey: ref,
        notes: toJson({ ref, expireAt: expireAt.toISOString() }),
        createdById: actorId,
      },
    });
    await this.audit.record({ actorId, action: 'payment_link.create', entityType: 'payment_order', entityId: order.id, after: { provider: order.provider, amountPaise: amount.toString(), invoiceId: invoice?.id } });
    await this.notifier.brandBillingEmail(brandId, {
      subject: invoice ? `Payment link for invoice ${invoice.number}` : 'Payment link from Velvet Pitch',
      heading: 'Pay securely online',
      paragraphs: [`${description}: ${formatInr(amount)}.`, `This link expires on ${expireAt.toISOString().slice(0, 10)}.`],
      url: result.url,
      ctaLabel: 'Pay now',
    });
    return { id: order.id, provider: order.provider, url: result.url, amountPaise: Number(amount), expiresAt: expireAt.toISOString(), invoiceId: invoice?.id };
  }

  async ensureVirtualAccount(brandId: string, actorId: string) {
    const existing = await this.prisma.virtualAccount.findFirst({ where: { brandId, status: 'active' }, orderBy: { createdAt: 'desc' } });
    if (existing) return this.vaDto(existing);
    const customer = await this.brandCustomer(brandId);
    const ref = `hc${brandId.replace(/-/g, '').slice(0, 18)}`;
    const { result, route } = await this.router.run('virtual_accounts', (r) =>
      this.router.gateway(r.provider).createVirtualAccount({ ref, customer, description: `Velvet Pitch collections — ${customer.name}`, notes: { brandId } }, r.mode),
    );
    const va = await this.prisma.virtualAccount.create({
      data: {
        brandId,
        provider: route.provider as PaymentProviderKey,
        providerRef: result.ref,
        accountNumber: result.accountNumber ?? null,
        ifsc: result.ifsc ?? null,
        vpa: result.vpa ?? null,
        mode: route.mode,
        createdById: actorId,
      },
    });
    await this.audit.record({ actorId, action: 'virtual_account.create', entityType: 'virtual_account', entityId: va.id, after: { brandId, provider: va.provider } });
    return this.vaDto(va);
  }

  private vaDto(va: { id: string; provider: string; accountNumber: string | null; ifsc: string | null; vpa: string | null; status: string; createdAt: Date }) {
    return {
      id: va.id,
      provider: va.provider,
      accountNumber: va.accountNumber ?? undefined,
      ifsc: va.ifsc ?? undefined,
      vpa: va.vpa ?? undefined,
      beneficiaryName: this.cfg.supplier.legalName,
      status: va.status,
      createdAt: va.createdAt.toISOString(),
    };
  }

  async refundPenalty(penaltyId: string, actorId: string) {
    const penalty = await this.prisma.penalty.findUnique({ where: { id: penaltyId } });
    if (!penalty || !penalty.brandId) throw new AppError('PENALTY_NOT_FOUND', 'Penalty not found', 404);
    if (penalty.status !== 'pending' && penalty.status !== 'applied') throw new AppError('PENALTY_NOT_REFUNDABLE', `Penalty is ${penalty.status}`, 409);
    if (penalty.creditNoteId) {
      const cn = await this.prisma.creditNote.findUnique({ where: { id: penalty.creditNoteId } });
      if (cn?.status === 'applied') throw new AppError('PENALTY_ALREADY_CREDITED', 'Credit note already set off against an invoice', 409);
    }
    const s = await this.settings.get('refunds');
    if (!s.enabled) throw new AppError('CAPABILITY_DISABLED', 'Refunds are disabled', 503);
    const order = await this.prisma.paymentOrder.findFirst({
      where: { brandId: penalty.brandId, status: 'paid', kind: { in: ['order', 'payment_link'] }, amountPaise: { gte: penalty.amountPaise } },
      orderBy: { paidAt: 'desc' },
    });
    if (!order) throw new AppError('NO_REFUNDABLE_PAYMENT', 'No captured payment large enough to refund against; apply the credit note instead', 422);
    const refundRef = `hcr_${penalty.id.replace(/-/g, '').slice(0, 24)}`;
    let res: { refundId: string; status: string };
    try {
      res = await this.router.gateway(order.provider).refund(
        { providerOrderId: order.providerOrderId, providerPaymentId: order.providerPaymentId ?? undefined, amountPaise: penalty.amountPaise, refundRef, note: 'Velvet Pitch discrepancy penalty' },
        order.mode as ProviderMode,
      );
    } catch (err) {
      throw this.router.toAppError(err);
    }
    await this.prisma.penalty.update({ where: { id: penalty.id }, data: { refundRef } });
    if (penalty.creditNoteId) await this.prisma.creditNote.update({ where: { id: penalty.creditNoteId }, data: { status: 'refunded' } });
    await this.audit.record({ actorId, action: 'penalty.refund', entityType: 'penalty', entityId: penalty.id, after: { provider: order.provider, refundId: res.refundId, amountPaise: penalty.amountPaise.toString() } });
    return { penaltyId: penalty.id, provider: order.provider, refundId: res.refundId, status: res.status };
  }

  async reconcile(): Promise<{ checked: number; paid: number; failed: number }> {
    const now = Date.now();
    const orders = await this.prisma.paymentOrder.findMany({
      where: { kind: 'order', status: { in: ['created', 'attempted', 'authorized'] }, createdAt: { lte: new Date(now - 10 * 60_000), gte: new Date(now - 3 * 86_400_000) } },
      take: 200,
      orderBy: { createdAt: 'asc' },
    });
    let paid = 0;
    let failed = 0;
    for (const o of orders) {
      try {
        const r = await this.router.gateway(o.provider).fetchOrder(o.providerOrderId, o.mode as ProviderMode);
        if (r.status === 'paid' && (await this.markOrderPaid(o.id, { paymentId: r.providerPaymentId, amountPaise: r.amountPaise, method: r.method }))) paid++;
        if (r.status === 'failed' && (await this.transitionOrder(o.id, 'failed', { failureReason: r.failureReason }))) failed++;
      } catch (err) {
        this.log.warn(`reconcile ${o.provider}/${o.providerOrderId} failed: ${(err as Error).message}`);
      }
    }
    const stale = await this.prisma.paymentOrder.updateMany({
      where: { kind: 'order', status: { in: ['created', 'attempted'] }, createdAt: { lt: new Date(now - 3 * 86_400_000) } },
      data: { status: 'expired' },
    });
    return { checked: orders.length, paid, failed: failed + stale.count };
  }
}
