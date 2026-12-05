import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { PERIOD_MONTHS, type Period } from './commerce.constants.js';
import { LedgerService } from './ledger.service.js';
import { StoreService, toOrder } from './store.service.js';
import { SubscriptionsService } from './subscriptions.service.js';
import type { SubjectType } from './subject.js';

const DAY = 86_400_000;

export function mrrOf(subs: { pricePaise: number; period: string; status: string }[]): number {
  return Math.round(subs.filter((s) => s.status !== 'trialing').reduce((a, s) => a + s.pricePaise / (PERIOD_MONTHS[s.period as Period] ?? 1), 0));
}

@Injectable()
export class AdminStoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly store: StoreService,
    private readonly subscriptions: SubscriptionsService,
    private readonly audit: AuditService,
  ) {}

  private async log(admin: AuthUser, action: string, entityType: string, entityId: string, data: unknown) {
    await this.audit.record({ actorId: admin.userId, action, entityType, entityId, data: data as Record<string, unknown> });
  }

  plans() {
    return this.prisma.plan.findMany({ orderBy: [{ audience: 'asc' }, { rank: 'asc' }], include: { prices: true } });
  }

  async createPlan(admin: AuthUser, body: { key: string; audience: string; name: string; rank: number; trialDays: number; entitlements: Record<string, unknown>; contactSales?: boolean }) {
    const p = await this.prisma.plan.create({ data: { ...body, entitlements: body.entitlements as Prisma.InputJsonValue } }).catch(() => {
      throw AppError.conflict('PLAN_EXISTS', 'A plan with this key exists');
    });
    await this.log(admin, 'store.plan_create', 'plan', p.id, body);
    return p;
  }

  async updatePlan(admin: AuthUser, id: string, body: Partial<{ name: string; rank: number; trialDays: number; entitlements: Record<string, unknown>; active: boolean; contactSales: boolean }>) {
    const existing = await this.prisma.plan.findUnique({ where: { id } });
    if (!existing) throw AppError.notFound('Plan');
    const entitlements = body.entitlements ? ({ ...(existing.entitlements as object), ...body.entitlements } as Prisma.InputJsonValue) : undefined;
    const p = await this.prisma.plan.update({ where: { id }, data: { ...body, entitlements } });
    await this.log(admin, 'store.plan_update', 'plan', id, body);
    return p;
  }

  async putPrices(admin: AuthUser, id: string, prices: { period: string; pricePaise: number; listPricePaise?: number; appleProductId?: string | null; googleProductId?: string | null; active?: boolean }[]) {
    if (!(await this.prisma.plan.count({ where: { id } }))) throw AppError.notFound('Plan');
    for (const p of prices) {
      const list = p.listPricePaise ?? p.pricePaise;
      await this.prisma.planPrice.upsert({
        where: { planId_period: { planId: id, period: p.period } },
        create: { planId: id, period: p.period, pricePaise: p.pricePaise, listPricePaise: list, appleProductId: p.appleProductId ?? null, googleProductId: p.googleProductId ?? null, active: p.active ?? true },
        update: { pricePaise: p.pricePaise, listPricePaise: list, ...(p.appleProductId !== undefined ? { appleProductId: p.appleProductId } : {}), ...(p.googleProductId !== undefined ? { googleProductId: p.googleProductId } : {}), ...(p.active !== undefined ? { active: p.active } : {}) },
      });
    }
    await this.log(admin, 'store.prices_update', 'plan', id, prices);
    return this.prisma.plan.findUniqueOrThrow({ where: { id }, include: { prices: true } });
  }

  async packs() {
    return (await this.prisma.gemPack.findMany({ orderBy: { sort: 'asc' } })).map((p) => ({ ...this.store.toPack(p), active: p.active, sort: p.sort, salePricePaise: p.salePricePaise, saleEndsAt: p.saleEndsAt?.toISOString() ?? null }));
  }

  async upsertPack(admin: AuthUser, id: string | null, body: Record<string, unknown>) {
    const data = { ...body, ...(body.saleEndsAt !== undefined ? { saleEndsAt: body.saleEndsAt ? new Date(String(body.saleEndsAt)) : null } : {}) } as Prisma.GemPackUncheckedCreateInput;
    const p = id ? await this.prisma.gemPack.update({ where: { id }, data }) : await this.prisma.gemPack.create({ data });
    await this.log(admin, id ? 'store.pack_update' : 'store.pack_create', 'gem_pack', p.id, body);
    return this.store.toPack(p);
  }

  coupons() {
    return this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' }, take: 500 });
  }

  async upsertCoupon(admin: AuthUser, id: string | null, body: Record<string, unknown>) {
    const data = {
      ...body,
      ...(body.code ? { code: String(body.code).trim().toUpperCase() } : {}),
      ...(body.startsAt !== undefined ? { startsAt: body.startsAt ? new Date(String(body.startsAt)) : null } : {}),
      ...(body.endsAt !== undefined ? { endsAt: body.endsAt ? new Date(String(body.endsAt)) : null } : {}),
    } as Prisma.CouponUncheckedCreateInput;
    const c = id ? await this.prisma.coupon.update({ where: { id }, data }) : await this.prisma.coupon.create({ data }).catch(() => {
      throw AppError.conflict('COUPON_EXISTS', 'This code already exists');
    });
    await this.log(admin, id ? 'store.coupon_update' : 'store.coupon_create', 'coupon', c.id, body);
    return c;
  }

  offers() {
    return this.prisma.offer.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async upsertOffer(admin: AuthUser, id: string | null, body: Record<string, unknown>) {
    const data = {
      ...body,
      ...(body.startsAt !== undefined ? { startsAt: body.startsAt ? new Date(String(body.startsAt)) : null } : {}),
      ...(body.endsAt !== undefined ? { endsAt: body.endsAt ? new Date(String(body.endsAt)) : null } : {}),
    } as Prisma.OfferUncheckedCreateInput;
    const o = id ? await this.prisma.offer.update({ where: { id }, data }) : await this.prisma.offer.create({ data });
    await this.log(admin, id ? 'store.offer_update' : 'store.offer_create', 'offer', o.id, body);
    return o;
  }

  boostProducts() {
    return this.prisma.boostProduct.findMany({ orderBy: { kind: 'asc' } });
  }

  async putBoostProduct(admin: AuthUser, kind: string, body: { name?: string; durations?: number[]; pricing?: string; gemsPerDay?: number; minBidGemsPerDay?: number | null; slotsPerSegment?: number; active?: boolean }) {
    const p = await this.prisma.boostProduct.update({ where: { kind }, data: body }).catch(() => {
      throw AppError.notFound('Boost product');
    });
    await this.log(admin, 'store.boost_product_update', 'boost_product', kind, body);
    return p;
  }

  async orders(query: { status?: string; channel?: string; q?: string; page?: number; pageSize?: number }) {
    const { page, pageSize, skip } = parsePage(query);
    const where: Prisma.StoreOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.channel ? { channel: query.channel } : {}),
      ...(query.q ? { OR: [{ itemName: { contains: query.q, mode: 'insensitive' } }, { providerOrderId: query.q }] } : {}),
    };
    const [rows, total] = await Promise.all([this.prisma.storeOrder.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: pageSize }), this.prisma.storeOrder.count({ where })]);
    return toPage(rows.map((r) => ({ ...toOrder(r), subjectType: r.subjectType, subjectId: r.subjectId, userId: r.userId })), total, page, pageSize);
  }

  async subscriptionsList(query: { status?: string; planKey?: string; page?: number; pageSize?: number }) {
    const { page, pageSize, skip } = parsePage(query);
    const where: Prisma.SubscriptionWhereInput = { ...(query.status ? { status: query.status } : {}), ...(query.planKey ? { planKey: query.planKey } : {}) };
    const [rows, total] = await Promise.all([this.prisma.subscription.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: pageSize }), this.prisma.subscription.count({ where })]);
    return toPage(await Promise.all(rows.map(async (r) => ({ ...(await this.subscriptions.toDto(r)), subjectType: r.subjectType, subjectId: r.subjectId, pricePaise: r.pricePaise }))), total, page, pageSize);
  }

  async grant(admin: AuthUser, body: { subjectType: SubjectType; subjectId: string; amount: number; reason: string; promo: boolean }) {
    const exists = body.subjectType === 'brand' ? await this.prisma.brand.count({ where: { id: body.subjectId } }) : await this.prisma.user.count({ where: { id: body.subjectId } });
    if (!exists) throw AppError.notFound('Subject');
    const key = `admin-grant:${admin.userId}:${body.subjectId}:${Date.now()}`;
    await this.prisma.$transaction(async (tx) => {
      if (body.promo) await this.ledger.creditPromo(tx, body, body.amount, 'admin', body.reason, key);
      else await this.ledger.creditPaid(tx, body, body.amount, body.reason, key);
    });
    await this.log(admin, 'store.gems_grant', body.subjectType, body.subjectId, body);
    return this.ledger.balances(body.subjectType, body.subjectId);
  }

  async revenue(range: '30d' | '90d' | '12m') {
    const days = range === '30d' ? 30 : range === '90d' ? 90 : 365;
    const now = new Date();
    const start = new Date(now.getTime() - days * DAY);
    const active = await this.prisma.subscription.findMany({ where: { status: { in: ['active', 'past_due', 'grace', 'trialing'] } }, select: { planKey: true, pricePaise: true, period: true, status: true } });
    const mrr = mrrOf(active);
    const activeAtStart = await this.prisma.subscription.count({ where: { createdAt: { lt: start }, OR: [{ endedAt: null }, { endedAt: { gte: start } }], status: { not: 'trialing' } } });
    const churned = await this.prisma.subscription.count({ where: { status: { in: ['canceled', 'expired'] }, endedAt: { gte: start } } });
    const orders = await this.prisma.storeOrder.findMany({ where: { OR: [{ paidAt: { gte: start } }, { refundedAt: { gte: start } }] }, select: { itemType: true, totalPaise: true, status: true, subjectId: true, paidAt: true, refundedAt: true, meta: true } });
    const paidOrders = orders.filter((o) => o.paidAt && o.paidAt >= start);
    const subsPaise = paidOrders.filter((o) => o.itemType === 'subscription').reduce((a, o) => a + o.totalPaise, 0);
    const gemsPaise = paidOrders.filter((o) => o.itemType !== 'subscription').reduce((a, o) => a + o.totalPaise, 0);
    const refundsPaise = orders.filter((o) => o.refundedAt && o.refundedAt >= start).reduce((a, o) => a + Number((o.meta as { refundPaise?: number }).refundPaise ?? o.totalPaise), 0);
    const total = subsPaise + gemsPaise - refundsPaise;
    const payers = new Set(paidOrders.map((o) => o.subjectId)).size;
    const churnRatePct = activeAtStart ? Math.round((churned / activeAtStart) * 10000) / 100 : 0;
    const arpu = payers ? Math.round(total / payers) : 0;
    const monthlyArpu = arpu / Math.max(1, days / 30);
    const monthlyChurn = churnRatePct / 100 / Math.max(1, days / 30);
    const ltv = monthlyChurn > 0 ? Math.round(monthlyArpu / monthlyChurn) : Math.round(monthlyArpu * 24);
    const [issuedPaid, issuedPromo, spent, expired, refunded, escrow] = await Promise.all([
      this.ledger.systemBalance('gems_issued_paid'),
      this.ledger.systemBalance('gems_issued_promo'),
      this.ledger.systemBalance('gems_spent'),
      this.ledger.systemBalance('gems_expired'),
      this.ledger.systemBalance('gems_refunded'),
      this.ledger.systemBalance('boost_escrow'),
    ]);
    const outstanding = -(issuedPaid + issuedPromo + spent + expired + refunded + escrow);
    const promoOutstanding = (await this.prisma.gemLot.aggregate({ where: { remaining: { gt: 0 }, expiresAt: { gt: now } }, _sum: { remaining: true } }))._sum.remaining ?? 0;
    const paidOutstanding = Math.max(0, outstanding - promoOutstanding);
    const gemSales = await this.prisma.storeOrder.aggregate({ where: { status: { in: ['paid', 'refunded'] }, gemsCredited: { gt: 0 } }, _sum: { totalPaise: true, gemsCredited: true } });
    const paisePerGem = gemSales._sum.gemsCredited ? (gemSales._sum.totalPaise ?? 0) / gemSales._sum.gemsCredited : 0;
    const byPlan = new Map<string, { active: number; mrrPaise: number }>();
    for (const s of active) {
      const cur = byPlan.get(s.planKey) ?? { active: 0, mrrPaise: 0 };
      cur.active++;
      cur.mrrPaise += s.status === 'trialing' ? 0 : Math.round(s.pricePaise / (PERIOD_MONTHS[s.period as Period] ?? 1));
      byPlan.set(s.planKey, cur);
    }
    const dailyMap = new Map<string, { revenuePaise: number; newSubs: number; churned: number }>();
    for (let t = start.getTime(); t <= now.getTime(); t += DAY) dailyMap.set(new Date(t).toISOString().slice(0, 10), { revenuePaise: 0, newSubs: 0, churned: 0 });
    for (const o of paidOrders) {
      const d = dailyMap.get(o.paidAt!.toISOString().slice(0, 10));
      if (d) d.revenuePaise += o.totalPaise;
    }
    const subsCreated = await this.prisma.subscription.findMany({ where: { OR: [{ createdAt: { gte: start } }, { endedAt: { gte: start } }] }, select: { createdAt: true, endedAt: true, status: true } });
    for (const s of subsCreated) {
      const c = dailyMap.get(s.createdAt.toISOString().slice(0, 10));
      if (c && s.createdAt >= start) c.newSubs++;
      if (s.endedAt && ['canceled', 'expired'].includes(s.status)) {
        const e = dailyMap.get(s.endedAt.toISOString().slice(0, 10));
        if (e) e.churned++;
      }
    }
    return {
      range,
      mrrPaise: mrr,
      arrPaise: mrr * 12,
      activeSubscriptions: active.filter((s) => s.status !== 'trialing').length,
      trialing: active.filter((s) => s.status === 'trialing').length,
      churnRatePct,
      arpuPaise: arpu,
      ltvPaise: ltv,
      revenue: { totalPaise: total, subscriptionsPaise: subsPaise, gemsPaise, refundsPaise },
      gemLiability: { paidOutstanding, promoOutstanding, valuePaise: Math.round(paidOutstanding * paisePerGem) },
      byPlan: [...byPlan.entries()].map(([planKey, v]) => ({ planKey, ...v })),
      daily: [...dailyMap.entries()].map(([date, v]) => ({ date, ...v })),
    };
  }
}
