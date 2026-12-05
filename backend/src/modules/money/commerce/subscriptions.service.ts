import { randomUUID } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { PrismaService, type PrismaTx } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { DUNNING_DAYS, GRACE_DAYS, PERIOD_MONTHS, type Period } from './commerce.constants.js';
import { ACTIVE_STATUSES, EntitlementsService } from './entitlements.service.js';
import { StoreService, toOrder } from './store.service.js';
import { subjectOf, type Subject } from './subject.js';

const DAY = 86_400_000;

export function addMonths(d: Date, months: number): Date {
  const r = new Date(d);
  r.setUTCMonth(r.getUTCMonth() + months);
  return r;
}

export function prorationCredit(pricePaise: number, start: Date, end: Date, now: Date): number {
  const total = end.getTime() - start.getTime();
  if (total <= 0 || now >= end) return 0;
  const unused = Math.max(0, end.getTime() - Math.max(now.getTime(), start.getTime()));
  return Math.floor((pricePaise * unused) / total);
}

type SubRow = NonNullable<Awaited<ReturnType<EntitlementsService['activeSubscription']>>>;

@Injectable()
export class SubscriptionsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: StoreService,
    private readonly entitlements: EntitlementsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit(): void {
    this.store.onSubscriptionPaid(async (tx, order, item) => {
      await this.activateFromOrder(tx, order.subjectType as Subject['subjectType'], order.subjectId, item.planKey!, (item.period ?? 'monthly') as Period, order.totalPaise, order.channel, (order.meta as { changeFrom?: string }).changeFrom ?? null);
    });
  }

  async toDto(sub: SubRow | null) {
    if (!sub) return null;
    const plan = await this.prisma.plan.findUnique({ where: { key: sub.planKey }, select: { key: true, name: true } });
    return {
      id: sub.id,
      plan: plan ?? { key: sub.planKey, name: sub.planKey },
      period: sub.period,
      status: sub.status,
      currentPeriodStart: sub.currentPeriodStart.toISOString(),
      currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
      trialEndsAt: sub.trialEndsAt?.toISOString() ?? null,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      pausedUntil: sub.pausedUntil?.toISOString() ?? null,
      graceEndsAt: sub.graceEndsAt?.toISOString() ?? null,
      pendingChange: sub.pendingPlanKey ? { planKey: sub.pendingPlanKey, period: sub.pendingPeriod } : null,
      channel: sub.channel,
      renewsAt: sub.cancelAtPeriodEnd || sub.status === 'canceled' ? null : sub.currentPeriodEnd.toISOString(),
    };
  }

  async get(user: AuthUser) {
    return this.toDto(await this.entitlements.activeSubscription(subjectOf(user)));
  }

  async activateFromOrder(tx: PrismaTx, subjectType: Subject['subjectType'], subjectId: string, planKey: string, period: Period, pricePaise: number, channel: string, changeFrom: string | null, externalId?: string) {
    const now = new Date();
    const current = await tx.subscription.findFirst({ where: { subjectType, subjectId, status: { in: [...ACTIVE_STATUSES, 'paused'] } }, orderBy: { createdAt: 'desc' } });
    if (current && (current.planKey !== planKey || changeFrom) ) {
      await tx.subscription.update({ where: { id: current.id }, data: { status: 'canceled', canceledAt: now, endedAt: now } });
    } else if (current && current.planKey === planKey && current.status !== 'trialing') {
      const from = current.currentPeriodEnd > now ? current.currentPeriodEnd : now;
      await tx.subscription.update({ where: { id: current.id }, data: { status: 'active', period, currentPeriodStart: from, currentPeriodEnd: addMonths(from, PERIOD_MONTHS[period]), graceEndsAt: null, dunningStep: 0, pricePaise } });
      return;
    } else if (current) {
      await tx.subscription.update({ where: { id: current.id }, data: { status: 'canceled', canceledAt: now, endedAt: now } });
    }
    await tx.subscription.create({
      data: { id: randomUUID(), subjectType, subjectId, planKey, period, status: 'active', channel, externalId: externalId ?? null, currentPeriodStart: now, currentPeriodEnd: addMonths(now, PERIOD_MONTHS[period]), pricePaise },
    });
  }

  async checkout(user: AuthUser, body: { planKey: string; period: Period; couponCode?: string }) {
    const s = subjectOf(user);
    const plan = await this.prisma.plan.findFirst({ where: { key: body.planKey, audience: s.audience, active: true } });
    if (!plan) throw AppError.notFound('Plan');
    if (plan.contactSales) throw AppError.conflict('CONTACT_SALES', 'Talk to our team to set up this plan');
    const current = await this.entitlements.activeSubscription(s);
    if (current && current.planKey === plan.key && current.status !== 'trialing') throw AppError.conflict('ALREADY_SUBSCRIBED', 'You are already on this plan');
    const hadTrial = await this.prisma.subscription.count({ where: { subjectType: s.subjectType, subjectId: s.subjectId, planKey: plan.key, trialEndsAt: { not: null } } });
    if (plan.trialDays > 0 && !hadTrial && !current) {
      const now = new Date();
      const end = new Date(now.getTime() + plan.trialDays * DAY);
      const sub = await this.prisma.subscription.create({
        data: { id: randomUUID(), subjectType: s.subjectType, subjectId: s.subjectId, planKey: plan.key, period: body.period, status: 'trialing', channel: 'web', currentPeriodStart: now, currentPeriodEnd: end, trialEndsAt: end },
      });
      await this.audit.record({ actorId: user.userId, action: 'subscription.trial_start', entityType: 'subscription', entityId: sub.id, data: { plan: plan.key } });
      return { orderId: null, provider: null, providerOrderId: null, amountPaise: 0, currency: 'INR', breakdown: { listPaise: 0, discountPaise: 0, couponPaise: 0, gstPaise: 0, totalPaise: 0 }, subscription: await this.toDto(sub) };
    }
    return this.store.checkout(user, { item: { type: 'subscription', id: plan.key, period: body.period }, couponCode: body.couponCode, channel: 'web' });
  }

  async change(user: AuthUser, body: { planKey: string; period: Period }) {
    const s = subjectOf(user);
    const current = await this.entitlements.activeSubscription(s);
    if (!current) return { subscription: null, proration: { creditPaise: 0, chargePaise: 0 }, checkout: await this.checkout(user, body) };
    const [from, to] = await Promise.all([
      this.prisma.plan.findUniqueOrThrow({ where: { key: current.planKey } }),
      this.prisma.plan.findFirst({ where: { key: body.planKey, audience: s.audience, active: true }, include: { prices: { where: { period: body.period, active: true } } } }),
    ]);
    if (!to || !to.prices[0]) throw AppError.notFound('Plan');
    if (to.contactSales) throw AppError.conflict('CONTACT_SALES', 'Talk to our team to set up this plan');
    const upgrade = to.rank > from.rank || (to.rank === from.rank && PERIOD_MONTHS[body.period] > PERIOD_MONTHS[current.period as Period]);
    if (!upgrade) {
      const sub = await this.prisma.subscription.update({ where: { id: current.id }, data: { pendingPlanKey: to.key, pendingPeriod: body.period } });
      await this.audit.record({ actorId: user.userId, action: 'subscription.downgrade_scheduled', entityType: 'subscription', entityId: sub.id, data: { to: to.key } });
      return { subscription: await this.toDto(sub), proration: { creditPaise: 0, chargePaise: 0 }, checkout: null };
    }
    const credit = current.status === 'trialing' ? 0 : prorationCredit(current.pricePaise, current.currentPeriodStart, current.currentPeriodEnd, new Date());
    const price = to.prices[0].pricePaise;
    const charge = Math.max(0, price - credit);
    const priced = await this.store.priceItem(s, { type: 'subscription', id: to.key, period: body.period });
    const order = await this.store.createOrder(user, s, priced, { channel: 'web', amountOverridePaise: charge, meta: { changeFrom: current.planKey, prorationCreditPaise: credit } });
    const checkout = charge === 0 ? (await this.store.fulfill(order.id, { provider: 'free', paymentId: null }), null) : await this.store.gatewayCheckout(user, s, order);
    return { subscription: await this.get(user), proration: { creditPaise: credit, chargePaise: charge }, checkout, order: toOrder(await this.prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } })) };
  }

  private async mine(user: AuthUser) {
    const sub = await this.entitlements.activeSubscription(subjectOf(user));
    if (!sub) throw AppError.notFound('Subscription');
    return sub;
  }

  async cancel(user: AuthUser, reason?: string) {
    const sub = await this.mine(user);
    const updated = await this.prisma.subscription.update({ where: { id: sub.id }, data: sub.status === 'trialing' ? { status: 'canceled', canceledAt: new Date(), endedAt: new Date() } : { cancelAtPeriodEnd: true, canceledAt: new Date() } });
    await this.audit.record({ actorId: user.userId, action: 'subscription.cancel', entityType: 'subscription', entityId: sub.id, data: { reason } });
    return this.toDto(updated);
  }

  async resume(user: AuthUser) {
    const sub = await this.mine(user);
    const updated = await this.prisma.subscription.update({ where: { id: sub.id }, data: { cancelAtPeriodEnd: false, canceledAt: null, ...(sub.status === 'paused' ? { status: 'active', pausedUntil: null } : {}) } });
    return this.toDto(updated);
  }

  async pause(user: AuthUser, cycles: number) {
    const sub = await this.mine(user);
    if (sub.channel !== 'web') throw AppError.conflict('MANAGE_IN_STORE', 'Manage this subscription in the App Store or Google Play');
    if (sub.status !== 'active') throw AppError.conflict('NOT_PAUSABLE', 'Only active subscriptions can be paused');
    const months = PERIOD_MONTHS[sub.period as Period] * cycles;
    const until = addMonths(sub.currentPeriodEnd, months);
    const updated = await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'paused', pausedUntil: until, currentPeriodEnd: until } });
    await this.audit.record({ actorId: user.userId, action: 'subscription.pause', entityType: 'subscription', entityId: sub.id, data: { cycles } });
    return this.toDto(updated);
  }

  private async ownerUserIds(subjectType: string, subjectId: string): Promise<string[]> {
    if (subjectType === 'user') return [subjectId];
    return (await this.prisma.brandMember.findMany({ where: { brandId: subjectId, removedAt: null, role: { in: ['owner', 'finance'] } }, select: { userId: true } })).map((m) => m.userId);
  }

  private async tell(sub: SubRow, title: string, body: string) {
    for (const uid of await this.ownerUserIds(sub.subjectType, sub.subjectId)) await this.notifications.notify(uid, { type: 'invoice', title, body, deepLink: '/billing/subscription' });
  }

  async renewals(now = new Date()): Promise<Record<string, number>> {
    const out = { ended: 0, downgraded: 0, pastDue: 0, expired: 0, dunning: 0, resumed: 0 };
    const due = await this.prisma.subscription.findMany({ where: { status: { in: ['trialing', 'active', 'paused'] }, currentPeriodEnd: { lte: now } }, take: 500 });
    for (const sub of due) {
      if (sub.status === 'paused') {
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'active', pausedUntil: null, currentPeriodStart: now, currentPeriodEnd: addMonths(now, PERIOD_MONTHS[sub.period as Period]) } });
        out.resumed++;
        continue;
      }
      if (sub.cancelAtPeriodEnd) {
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'canceled', endedAt: now } });
        await this.tell(sub, 'Subscription ended', 'Your plan has ended. You can restart any time.');
        out.ended++;
        continue;
      }
      if (sub.pendingPlanKey) {
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { planKey: sub.pendingPlanKey, period: sub.pendingPeriod ?? sub.period, pendingPlanKey: null, pendingPeriod: null } });
        out.downgraded++;
      }
      if (sub.channel !== 'web') continue;
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'past_due', graceEndsAt: new Date(now.getTime() + GRACE_DAYS * DAY), dunningStep: 0 } });
      await this.tell(sub, sub.status === 'trialing' ? 'Your trial has ended' : 'Renew your plan', 'Pay now to keep your features. You have a 7-day grace period.');
      out.pastDue++;
    }
    const grace = await this.prisma.subscription.findMany({ where: { status: { in: ['past_due', 'grace'] } }, take: 500 });
    for (const sub of grace) {
      if (sub.graceEndsAt && sub.graceEndsAt <= now) {
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'expired', endedAt: now } });
        await this.tell(sub, 'Plan expired', 'Your plan expired after the grace period. Your data is safe; upgrade any time.');
        out.expired++;
        continue;
      }
      const daysIn = Math.floor((now.getTime() - (sub.graceEndsAt!.getTime() - GRACE_DAYS * DAY)) / DAY);
      const step = DUNNING_DAYS.filter((d) => daysIn >= d).length;
      if (step > sub.dunningStep) {
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { dunningStep: step, status: 'grace' } });
        await this.tell(sub, 'Payment pending', `Your plan is in its grace period. ${GRACE_DAYS - daysIn} day(s) left.`);
        out.dunning++;
      }
    }
    return out;
  }
}
