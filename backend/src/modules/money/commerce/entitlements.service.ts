import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { ENTITLEMENT_KEYS, ENTITLEMENT_LABELS, type EntitlementKey, type Entitlements } from './commerce.constants.js';
import { subjectOf, type Subject } from './subject.js';

export const ACTIVE_STATUSES = ['trialing', 'active', 'past_due', 'grace'] as const;

export function allows(value: number | boolean | undefined, needed: number | boolean = true): boolean {
  if (value === undefined) return false;
  if (typeof value === 'boolean') return value;
  if (value === -1) return true;
  if (typeof needed === 'number') return value >= needed;
  return value > 0;
}

export interface PlanView {
  key: string;
  name: string;
  rank: number;
  audience: string;
  contactSales: boolean;
  entitlements: Entitlements;
  cheapest: { pricePaise: number; period: string } | null;
}

@Injectable()
export class EntitlementsService {
  constructor(private readonly prisma: PrismaService) {}

  async plans(audience: 'creator' | 'brand'): Promise<PlanView[]> {
    const rows = await this.prisma.plan.findMany({ where: { audience, active: true }, orderBy: { rank: 'asc' }, include: { prices: { where: { active: true } } } });
    return rows.map((p) => {
      const monthly = p.prices.find((x) => x.period === 'monthly');
      return {
        key: p.key,
        name: p.name,
        rank: p.rank,
        audience: p.audience,
        contactSales: p.contactSales,
        entitlements: p.entitlements as Entitlements,
        cheapest: monthly ? { pricePaise: monthly.pricePaise, period: 'monthly' } : null,
      };
    });
  }

  async activeSubscription(s: Pick<Subject, 'subjectType' | 'subjectId'>) {
    return this.prisma.subscription.findFirst({
      where: { subjectType: s.subjectType, subjectId: s.subjectId, status: { in: [...ACTIVE_STATUSES, 'paused'] } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async forSubject(s: Subject): Promise<{ plan: PlanView; entitlements: Entitlements; subscription: Awaited<ReturnType<EntitlementsService['activeSubscription']>> }> {
    const plans = await this.plans(s.audience);
    const free = plans[0]!;
    const sub = await this.activeSubscription(s);
    const paused = sub?.status === 'paused' && (!sub.pausedUntil || sub.pausedUntil > new Date());
    const plan = (sub && !paused ? plans.find((p) => p.key === sub.planKey) : null) ?? free;
    return { plan, entitlements: plan.entitlements, subscription: sub };
  }

  async forUser(user: AuthUser) {
    return this.forSubject(subjectOf(user));
  }

  async usage(s: Subject) {
    const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    if (s.subjectType === 'brand') {
      const [pageCount, teamSeats, boostsUsedThisMonth, pushBlastsUsedThisMonth] = await Promise.all([
        this.prisma.brandPageAccount.count({ where: { brandId: s.subjectId, role: 'owner', page: { deletedAt: null } } }),
        this.prisma.brandMember.count({ where: { brandId: s.subjectId, removedAt: null } }),
        this.prisma.boost.count({ where: { subjectType: 'brand', subjectId: s.subjectId, source: 'plan', createdAt: { gte: monthStart } } }),
        this.prisma.boost.count({ where: { subjectType: 'brand', subjectId: s.subjectId, kind: 'push_blast', createdAt: { gte: monthStart } } }),
      ]);
      return { pageCount, teamSeats, boostsUsedThisMonth, pushBlastsUsedThisMonth, savedSearches: 0 };
    }
    const boostsUsedThisMonth = await this.prisma.boost.count({ where: { subjectType: 'user', subjectId: s.subjectId, source: 'plan', createdAt: { gte: monthStart } } });
    return { pageCount: 0, teamSeats: 1, boostsUsedThisMonth, pushBlastsUsedThisMonth: 0, savedSearches: 0 };
  }

  async paywall(user: AuthUser, feature: EntitlementKey, needed: number | boolean = true) {
    const s = subjectOf(user);
    const { plan, entitlements } = await this.forSubject(s);
    if (allows(entitlements[feature], needed)) return { feature, label: ENTITLEMENT_LABELS[feature], locked: false as const };
    const plans = await this.plans(s.audience);
    const required = plans.find((p) => p.rank > plan.rank && allows(p.entitlements[feature], needed)) ?? null;
    return {
      feature,
      label: ENTITLEMENT_LABELS[feature],
      locked: true as const,
      currentPlan: { key: plan.key, name: plan.name },
      requiredPlan: required ? { key: required.key, name: required.name, cheapestPricePaise: required.cheapest?.pricePaise ?? null, period: required.cheapest?.period ?? null } : null,
      plans: plans.map((p) => ({ key: p.key, name: p.name, value: p.entitlements[feature] })),
      cta: required?.contactSales ? ('contact_sales' as const) : ('upgrade' as const),
    };
  }

  isKey(value: string): value is EntitlementKey {
    return (ENTITLEMENT_KEYS as readonly string[]).includes(value);
  }
}
