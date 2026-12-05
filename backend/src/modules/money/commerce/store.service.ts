import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService, type PrismaTx } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import { ProviderRouter } from '../integrations/provider-router.js';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import type { PaymentProviderKey } from '../providers/provider.types.js';
import { splitInclusive } from '../domain/money-math.js';
import { GST_RATE_BPS, PERIODS, type Channel, type Period } from './commerce.constants.js';
import { LedgerService } from './ledger.service.js';
import { subjectOf, type Subject } from './subject.js';

export type ItemType = 'gem_pack' | 'subscription' | 'bundle' | 'boost' | 'credit_pack';

export interface PricedItem {
  itemType: ItemType;
  itemId: string;
  itemName: string;
  period: Period | null;
  listPaise: number;
  salePaise: number;
  gems: number;
  bonusGems: number;
  planKey: string | null;
  extras: { boosts?: { kind: string; days: number }[] } | null;
  credits?: number;
}

export function bonusGemsOf(gems: number, bonusPct: number): number {
  return Math.floor((gems * bonusPct) / 100);
}

export function couponDiscount(coupon: { kind: string; value: number }, amountPaise: number): number {
  if (coupon.kind === 'percent') return Math.min(amountPaise, Math.floor((amountPaise * Math.min(100, coupon.value)) / 100));
  return Math.min(amountPaise, coupon.value);
}

export function gstOfInclusive(totalPaise: number): number {
  return Number(splitInclusive(BigInt(totalPaise), GST_RATE_BPS).gstPaise);
}

type OrderRow = Prisma.StoreOrderGetPayload<object>;

export function toOrder(o: OrderRow) {
  return {
    id: o.id,
    itemType: o.itemType,
    itemId: o.itemId,
    itemName: o.itemName,
    period: o.period ?? null,
    channel: o.channel,
    provider: o.provider,
    status: o.status,
    amountPaise: o.listPaise,
    discountPaise: o.discountPaise + o.couponPaise,
    gstPaise: o.gstPaise,
    totalPaise: o.totalPaise,
    gemsCredited: o.gemsCredited,
    couponCode: (o.meta as { couponCode?: string }).couponCode ?? null,
    invoiceId: o.invoiceId ?? null,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
  };
}

export type FulfillHook = (tx: PrismaTx, order: OrderRow, item: PricedItem) => Promise<void>;

@Injectable()
export class StoreService {
  private subscriptionHook: FulfillHook | null = null;
  private bundleHook: FulfillHook | null = null;
  private creditPackHook: FulfillHook | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly router: ProviderRouter,
    private readonly invoices: InvoicesService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  onSubscriptionPaid(hook: FulfillHook) {
    this.subscriptionHook = hook;
  }

  onBundlePaid(hook: FulfillHook) {
    this.bundleHook = hook;
  }

  onCreditPackPaid(hook: FulfillHook) {
    this.creditPackHook = hook;
  }

  private packPrice(p: { pricePaise: number; salePricePaise: number | null; saleEndsAt: Date | null }): number {
    return p.salePricePaise && p.saleEndsAt && p.saleEndsAt > new Date() ? p.salePricePaise : p.pricePaise;
  }

  toPack(p: Prisma.GemPackGetPayload<object>) {
    const onSale = Boolean(p.salePricePaise && p.saleEndsAt && p.saleEndsAt > new Date());
    return {
      id: p.id,
      key: p.key,
      name: p.name,
      gems: p.gems,
      bonusPct: p.bonusPct,
      bonusGems: bonusGemsOf(p.gems, p.bonusPct),
      pricePaise: this.packPrice(p),
      listPricePaise: p.pricePaise,
      sale: onSale ? { label: p.saleLabel ?? 'Sale', endsAt: p.saleEndsAt!.toISOString() } : null,
      audience: p.audience,
      extras: p.extras ?? null,
      appleProductId: p.appleProductId ?? null,
      googleProductId: p.googleProductId ?? null,
    };
  }

  async packs(audience: 'creator' | 'brand', channel: Channel = 'web') {
    const rows = await this.prisma.gemPack.findMany({ where: { active: true, audience: { in: ['all', audience] } }, orderBy: { sort: 'asc' } });
    return rows
      .filter((p) => channel === 'web' || (channel === 'ios_iap' ? p.appleProductId : p.googleProductId))
      .map((p) => this.toPack(p));
  }

  async priceItem(s: Subject, item: { type: ItemType; id: string; period?: Period }): Promise<PricedItem> {
    if (item.type === 'gem_pack' || item.type === 'bundle') {
      const p = await this.prisma.gemPack.findFirst({ where: { OR: [{ id: isUuid(item.id) ? item.id : undefined }, { key: item.id }], active: true } });
      if (!p || (p.audience !== 'all' && p.audience !== s.audience)) throw AppError.notFound('Pack');
      const extras = (p.extras as PricedItem['extras']) ?? null;
      return {
        itemType: extras?.boosts?.length ? 'bundle' : 'gem_pack',
        itemId: p.id,
        itemName: p.name,
        period: null,
        listPaise: p.pricePaise,
        salePaise: this.packPrice(p),
        gems: p.gems,
        bonusGems: bonusGemsOf(p.gems, p.bonusPct),
        planKey: null,
        extras,
      };
    }
    if (item.type === 'credit_pack') {
      if (s.audience !== 'creator') throw AppError.notFound('Credit pack');
      const c = await this.prisma.creditPack.findFirst({ where: { OR: [{ id: isUuid(item.id) ? item.id : undefined }, { key: item.id }], active: true } });
      if (!c) throw AppError.notFound('Credit pack');
      return { itemType: 'credit_pack', itemId: c.id, itemName: c.name, period: null, listPaise: c.pricePaise, salePaise: c.pricePaise, gems: 0, bonusGems: 0, planKey: null, extras: null, credits: c.credits };
    }
    if (item.type === 'subscription') {
      const period = item.period ?? 'monthly';
      if (!(PERIODS as readonly string[]).includes(period)) throw AppError.badRequest('VALIDATION_FAILED', 'Unknown billing period');
      const plan = await this.prisma.plan.findFirst({ where: { key: item.id, active: true }, include: { prices: { where: { period, active: true } } } });
      if (!plan || plan.audience !== s.audience) throw AppError.notFound('Plan');
      if (plan.contactSales) throw AppError.conflict('CONTACT_SALES', 'Talk to our team to set up this plan');
      const price = plan.prices[0];
      if (!price) throw AppError.notFound('Plan price');
      return { itemType: 'subscription', itemId: price.id, itemName: `${plan.name} (${period.replace('_', '-')})`, period, listPaise: price.listPricePaise, salePaise: price.pricePaise, gems: 0, bonusGems: 0, planKey: plan.key, extras: null };
    }
    throw AppError.badRequest('VALIDATION_FAILED', 'This item cannot be bought with money');
  }

  async paidOrders(s: Pick<Subject, 'subjectType' | 'subjectId'>): Promise<number> {
    return this.prisma.storeOrder.count({ where: { subjectType: s.subjectType, subjectId: s.subjectId, status: 'paid' } });
  }

  async validateCoupon(s: Subject, code: string, item: PricedItem, amountPaise: number): Promise<{ valid: boolean; discountPaise: number; reason?: string; couponId?: string }> {
    const c = await this.prisma.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
    const now = new Date();
    if (!c || !c.active) return { valid: false, discountPaise: 0, reason: 'NOT_FOUND' };
    if ((c.startsAt && c.startsAt > now) || (c.endsAt && c.endsAt < now)) return { valid: false, discountPaise: 0, reason: 'EXPIRED' };
    if (c.appliesTo.length && !c.appliesTo.includes(item.itemType)) return { valid: false, discountPaise: 0, reason: 'NOT_APPLICABLE' };
    if (c.planKeys.length && (!item.planKey || !c.planKeys.includes(item.planKey))) return { valid: false, discountPaise: 0, reason: 'NOT_APPLICABLE' };
    if (c.maxUses !== null && c.usedCount >= c.maxUses) return { valid: false, discountPaise: 0, reason: 'USED_UP' };
    const mine = await this.prisma.couponRedemption.count({ where: { couponId: c.id, subjectType: s.subjectType, subjectId: s.subjectId } });
    if (mine >= c.perUserLimit) return { valid: false, discountPaise: 0, reason: 'ALREADY_USED' };
    if (c.firstPurchaseOnly && (await this.paidOrders(s)) > 0) return { valid: false, discountPaise: 0, reason: 'FIRST_PURCHASE_ONLY' };
    return { valid: true, discountPaise: couponDiscount(c, amountPaise), couponId: c.id };
  }

  async validateCouponFor(user: AuthUser, code: string, item: { type: ItemType; id: string; period?: Period }) {
    const s = subjectOf(user);
    const priced = await this.priceItem(s, item);
    const r = await this.validateCoupon(s, code, priced, priced.salePaise);
    return { valid: r.valid, discountPaise: r.discountPaise, reason: r.reason ?? null };
  }

  async createOrder(
    user: AuthUser,
    s: Subject,
    priced: PricedItem,
    opts: { channel: Channel; couponCode?: string; amountOverridePaise?: number; meta?: Record<string, unknown> },
  ): Promise<OrderRow> {
    const base = opts.amountOverridePaise ?? priced.salePaise;
    const coupon = opts.couponCode ? await this.validateCoupon(s, opts.couponCode, priced, base) : null;
    if (opts.couponCode && !coupon?.valid) throw AppError.badRequest('COUPON_INVALID', 'This code cannot be applied', { reason: coupon?.reason });
    const total = Math.max(0, base - (coupon?.discountPaise ?? 0));
    return this.prisma.storeOrder.create({
      data: {
        id: randomUUID(),
        subjectType: s.subjectType,
        subjectId: s.subjectId,
        userId: user.userId,
        itemType: priced.itemType,
        itemId: priced.itemId,
        itemName: priced.itemName,
        period: priced.period,
        channel: opts.channel,
        provider: opts.channel === 'web' ? 'pending' : opts.channel === 'ios_iap' ? 'apple' : 'google',
        listPaise: priced.listPaise,
        discountPaise: priced.listPaise - base,
        couponPaise: coupon?.discountPaise ?? 0,
        gstPaise: gstOfInclusive(total),
        totalPaise: total,
        couponId: coupon?.couponId ?? null,
        meta: { couponCode: opts.couponCode?.trim().toUpperCase() ?? null, planKey: priced.planKey, ...(opts.meta ?? {}) } as Prisma.InputJsonValue,
      },
    });
  }

  private async customer(user: AuthUser, s: Subject) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: user.userId }, select: { name: true, email: true, phone: true } });
    return { id: s.subjectId, name: u.name, email: u.email ?? undefined, phone: u.phone ?? undefined };
  }

  async gatewayCheckout(user: AuthUser, s: Subject, order: OrderRow) {
    const customer = await this.customer(user, s);
    const { result, route } = await this.router.run('brand_checkout', (r) =>
      this.router.gateway(r.provider).createOrder(
        {
          orderRef: `vs_${order.id.replace(/-/g, '')}`,
          amountPaise: BigInt(order.totalPaise),
          receipt: `VS-${order.id.slice(0, 8)}`,
          notes: { storeOrderId: order.id, item: order.itemName },
          customer: { id: customer.id, name: customer.name, email: customer.email ?? null, phone: customer.phone ?? null },
          returnUrl: this.cfg.publicWebUrl ? `${this.cfg.publicWebUrl.replace(/\/$/, '')}/store/` : undefined,
          notifyUrl: this.cfg.publicApiUrl ? `${this.cfg.publicApiUrl.replace(/\/$/, '')}/v1/webhooks/cashfree` : undefined,
        },
        r.mode,
      ),
    );
    const updated = await this.prisma.storeOrder.update({
      where: { id: order.id },
      data: { provider: route.provider, providerOrderId: result.providerOrderId, paymentSessionId: result.paymentSessionId ?? null, meta: { ...(order.meta as object), mode: route.mode } as Prisma.InputJsonValue },
    });
    return this.checkoutPayload(updated, route.provider as PaymentProviderKey, route.mode, customer);
  }

  private checkoutPayload(order: OrderRow, provider: PaymentProviderKey, mode: ProviderMode, c: { name: string; email?: string; phone?: string }) {
    const base = {
      orderId: order.id,
      provider,
      providerOrderId: order.providerOrderId!,
      amountPaise: order.totalPaise,
      currency: 'INR' as const,
      breakdown: { listPaise: order.listPaise, discountPaise: order.discountPaise, couponPaise: order.couponPaise, gstPaise: order.gstPaise, totalPaise: order.totalPaise },
    };
    if (provider === 'razorpay') {
      const keyId = this.cfg.razorpay.keyId;
      if (!keyId) throw new AppError('PROVIDER_NOT_CONFIGURED', 'Razorpay is not configured', 503);
      return { ...base, razorpay: { keyId, orderId: order.providerOrderId!, name: this.cfg.supplier.legalName, description: order.itemName, prefill: { name: c.name, email: c.email, contact: c.phone } } };
    }
    if (!order.paymentSessionId) throw new AppError('PROVIDER_ERROR', 'Payment session missing', 502);
    return { ...base, cashfree: { paymentSessionId: order.paymentSessionId, mode: mode === 'live' ? 'production' : 'sandbox' } };
  }

  async checkout(user: AuthUser, body: { item: { type: ItemType; id: string; period?: Period }; couponCode?: string; channel: Channel }) {
    if (body.channel !== 'web') throw new AppError('USE_STORE_BILLING', 'Buy this in the app through the App Store or Google Play', 422);
    const s = subjectOf(user);
    const priced = await this.priceItem(s, body.item);
    const order = await this.createOrder(user, s, priced, { channel: 'web', couponCode: body.couponCode });
    if (order.totalPaise === 0) {
      await this.fulfill(order.id, { provider: 'free', paymentId: null });
      return { orderId: order.id, provider: 'free', providerOrderId: null, amountPaise: 0, currency: 'INR', breakdown: { listPaise: order.listPaise, discountPaise: order.discountPaise, couponPaise: order.couponPaise, gstPaise: 0, totalPaise: 0 } };
    }
    return this.gatewayCheckout(user, s, order);
  }

  async verify(user: AuthUser, body: { orderId: string; provider: string; paymentId?: string; signature?: string }) {
    const s = subjectOf(user);
    const order = await this.prisma.storeOrder.findFirst({ where: { id: body.orderId, subjectType: s.subjectType, subjectId: s.subjectId } });
    if (!order) throw AppError.notFound('Order');
    if (order.status === 'paid' || order.status === 'refunded') return toOrder(order);
    if (!order.providerOrderId) throw AppError.conflict('ORDER_NOT_STARTED', 'Checkout was not started');
    const mode = ((order.meta as { mode?: ProviderMode }).mode ?? 'test') as ProviderMode;
    const result = await this.router.gateway(order.provider).verifyPayment({ providerOrderId: order.providerOrderId, paymentId: body.paymentId, signature: body.signature }, mode);
    if (result.status !== 'paid') {
      if (result.status === 'failed') await this.prisma.storeOrder.update({ where: { id: order.id }, data: { status: 'failed' } });
      throw new AppError('PAYMENT_NOT_CAPTURED', 'Payment is not complete yet', 409, { status: result.status });
    }
    return toOrder(await this.fulfill(order.id, { provider: order.provider, paymentId: result.providerPaymentId ?? body.paymentId ?? null }));
  }

  async fulfill(orderId: string, payment: { provider: string; paymentId: string | null; externalId?: string | null }): Promise<OrderRow> {
    const result = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.storeOrder.updateMany({ where: { id: orderId, status: { in: ['created', 'failed', 'abandoned'] } }, data: { status: 'paid', paidAt: new Date(), providerPaymentId: payment.paymentId, ...(payment.externalId ? { externalId: payment.externalId } : {}) } });
      const order = await tx.storeOrder.findUniqueOrThrow({ where: { id: orderId } });
      if (!locked.count) return { order, fresh: false };
      const s = { subjectType: order.subjectType as Subject['subjectType'], subjectId: order.subjectId };
      const priced = await this.repriceForFulfil(order);
      let gems = 0;
      if (priced.gems > 0) {
        await this.ledger.creditPaid(tx, s, priced.gems, `${priced.itemName}`, `order:${order.id}:paid`, order.id);
        gems += priced.gems;
      }
      if (priced.bonusGems > 0) {
        await this.ledger.creditPromo(tx, s, priced.bonusGems, 'pack_bonus', `${priced.itemName} bonus`, `order:${order.id}:bonus`);
      }
      if (order.couponId) {
        await tx.couponRedemption.create({ data: { couponId: order.couponId, subjectType: order.subjectType, subjectId: order.subjectId, orderId: order.id } });
        await tx.coupon.update({ where: { id: order.couponId }, data: { usedCount: { increment: 1 } } });
      }
      if (priced.itemType === 'subscription' && this.subscriptionHook) await this.subscriptionHook(tx, order, priced);
      if (priced.extras?.boosts?.length && this.bundleHook) await this.bundleHook(tx, order, priced);
      if (priced.itemType === 'credit_pack') {
        if (!this.creditPackHook) throw new AppError('NOT_CONFIGURED', 'Credit packs are unavailable', 503);
        await this.creditPackHook(tx, order, priced);
      }
      const invoice = order.totalPaise > 0 ? await this.issueInvoice(tx, order) : null;
      const updated = await tx.storeOrder.update({ where: { id: order.id }, data: { gemsCredited: gems, invoiceId: invoice?.id ?? null } });
      return { order: updated, fresh: true };
    });
    if (result.fresh) {
      await this.audit.record({ actorId: result.order.userId, action: 'store.order_paid', entityType: 'store_order', entityId: orderId, data: { total: result.order.totalPaise, item: result.order.itemName } });
      await this.notifications.notify(result.order.userId, { type: 'invoice', title: 'Purchase complete', body: `${result.order.itemName} is ready to use.`, deepLink: '/wallet' });
    }
    return result.order;
  }

  private async repriceForFulfil(order: OrderRow): Promise<PricedItem> {
    if (order.itemType === 'subscription') {
      const price = await this.prisma.planPrice.findUnique({ where: { id: order.itemId }, include: { plan: true } });
      return { itemType: 'subscription', itemId: order.itemId, itemName: order.itemName, period: (order.period as Period) ?? 'monthly', listPaise: order.listPaise, salePaise: order.totalPaise, gems: 0, bonusGems: 0, planKey: price?.plan.key ?? null, extras: null };
    }
    if (order.itemType === 'credit_pack') {
      const c = await this.prisma.creditPack.findUniqueOrThrow({ where: { id: order.itemId } });
      return { itemType: 'credit_pack', itemId: c.id, itemName: c.name, period: null, listPaise: order.listPaise, salePaise: order.totalPaise, gems: 0, bonusGems: 0, planKey: null, extras: null, credits: c.credits };
    }
    const p = await this.prisma.gemPack.findUniqueOrThrow({ where: { id: order.itemId } });
    return { itemType: order.itemType as ItemType, itemId: p.id, itemName: p.name, period: null, listPaise: order.listPaise, salePaise: order.totalPaise, gems: p.gems, bonusGems: bonusGemsOf(p.gems, p.bonusPct), planKey: null, extras: (p.extras as PricedItem['extras']) ?? null };
  }

  private async issueInvoice(tx: PrismaTx, order: OrderRow) {
    const split = splitInclusive(BigInt(order.totalPaise), GST_RATE_BPS);
    let name = 'Customer';
    let gstin: string | null = null;
    let state: string | null = this.cfg.supplier.stateCode;
    let brandId: string | null = null;
    if (order.subjectType === 'brand') {
      const b = await tx.brand.findUnique({ where: { id: order.subjectId }, select: { name: true, legalName: true, gstin: true, stateCode: true } });
      name = b?.legalName ?? b?.name ?? name;
      gstin = b?.gstin ?? null;
      state = b?.stateCode ?? state;
      brandId = order.subjectId;
    } else {
      const u = await tx.user.findUnique({ where: { id: order.subjectId }, select: { name: true } });
      name = u?.name ?? name;
    }
    return this.invoices.createInvoiceTx(tx, {
      kind: 'brand',
      issuerKey: 'velvet',
      brandId,
      brandName: name,
      recipientGstin: gstin,
      billToStateCode: state,
      placeOfSupply: state,
      lines: [{ description: `${order.itemName} (store order ${order.id.slice(0, 8)})`, quantity: 1, unitPaise: split.taxablePaise, taxable: true }],
      gstRateBps: GST_RATE_BPS,
      sac: '998439',
      supplierState: this.cfg.supplier.stateCode,
      supplierGstin: this.cfg.supplier.gstin ?? null,
      supplier: this.cfg.supplier as unknown as Record<string, unknown>,
      status: 'paid',
      notes: `Velvet Pitch store order ${order.id}`,
      createdById: order.userId,
    });
  }

  async orders(user: AuthUser, query: { cursor?: string; limit: number }) {
    const s = subjectOf(user);
    const rows = await this.prisma.storeOrder.findMany({
      where: { subjectType: s.subjectType, subjectId: s.subjectId, ...(query.cursor ? { id: { lt: query.cursor } } : {}) },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { data: items.map(toOrder), meta: { nextCursor: more ? (items[items.length - 1]?.id ?? null) : null, limit: query.limit } };
  }

  async refund(admin: AuthUser, orderId: string, body: { reason: string; amountPaise?: number; force?: boolean }) {
    const order = await this.prisma.storeOrder.findUnique({ where: { id: orderId } });
    if (!order) throw AppError.notFound('Order');
    if (order.status !== 'paid') throw AppError.conflict('NOT_REFUNDABLE', 'Only paid orders can be refunded');
    const s = { subjectType: order.subjectType as Subject['subjectType'], subjectId: order.subjectId };
    const amount = Math.min(order.totalPaise, body.amountPaise ?? order.totalPaise);
    const bal = await this.ledger.balances(s.subjectType, s.subjectId);
    const reclaim = Math.round((order.gemsCredited * amount) / Math.max(1, order.totalPaise));
    if (reclaim > bal.paid && !body.force) throw AppError.conflict('GEMS_SPENT', 'The customer already spent these gems', { reclaim, available: bal.paid });
    if (order.channel === 'web' && order.providerOrderId && amount > 0) {
      const mode = ((order.meta as { mode?: ProviderMode }).mode ?? 'test') as ProviderMode;
      await this.router.gateway(order.provider).refund({ providerOrderId: order.providerOrderId, providerPaymentId: order.providerPaymentId ?? undefined, amountPaise: BigInt(amount), refundRef: `vsr_${order.id.replace(/-/g, '').slice(0, 30)}`, note: body.reason }, mode);
    }
    await this.prisma.$transaction(async (tx) => {
      const take = Math.min(reclaim, bal.paid);
      if (take > 0) await this.ledger.reversePaid(tx, s, take, `Refund: ${order.itemName}`, `order:${order.id}:refund`);
      await tx.storeOrder.update({ where: { id: order.id }, data: { status: 'refunded', refundedAt: new Date(), meta: { ...(order.meta as object), refundPaise: amount, refundReason: body.reason } as Prisma.InputJsonValue } });
      if (order.itemType === 'subscription') {
        await tx.subscription.updateMany({ where: { subjectType: order.subjectType, subjectId: order.subjectId, status: { in: ['active', 'trialing', 'past_due', 'grace'] } }, data: { status: 'canceled', canceledAt: new Date(), endedAt: new Date() } });
      }
      if (order.subjectType === 'brand' && amount > 0) {
        await this.invoices.issueCreditNote(tx, { brandId: order.subjectId, totalPaise: BigInt(amount), reason: body.reason, invoiceId: order.invoiceId, createdById: admin.userId });
      }
    });
    await this.audit.record({ actorId: admin.userId, action: 'store.refund', entityType: 'store_order', entityId: order.id, data: { amount, reason: body.reason } });
    await this.notifications.notify(order.userId, { type: 'invoice', title: 'Refund processed', body: `We refunded ₹${(amount / 100).toFixed(2)} for ${order.itemName}.`, deepLink: '/wallet' });
    return toOrder(await this.prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } }));
  }

  async remindAbandoned(now = new Date()): Promise<{ reminded: number; offered: number }> {
    const hour = 3_600_000;
    const stale = await this.prisma.storeOrder.findMany({ where: { status: 'created', channel: 'web', reminderAt: null, createdAt: { lt: new Date(now.getTime() - hour), gt: new Date(now.getTime() - 24 * hour) } }, take: 200 });
    for (const o of stale) {
      await this.notifications.notify(o.userId, { type: 'reminder', title: 'Finish your purchase', body: `${o.itemName} is still in your cart.`, deepLink: '/store' });
      await this.prisma.storeOrder.update({ where: { id: o.id }, data: { reminderAt: now } });
    }
    const expired = await this.prisma.storeOrder.updateMany({ where: { status: 'created', createdAt: { lt: new Date(now.getTime() - 24 * hour) } }, data: { status: 'abandoned' } });
    return { reminded: stale.length, offered: expired.count };
  }
}

function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
