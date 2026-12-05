import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService, type PrismaTx } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { PROMO_EXPIRY_DAYS } from './commerce.constants.js';
import type { SubjectType } from './subject.js';

export type SystemAccount = 'gems_issued_paid' | 'gems_issued_promo' | 'gems_spent' | 'gems_expired' | 'gems_refunded' | 'boost_escrow';
export type Bucket = 'paid' | 'promo';

export interface Leg {
  account: { ownerType: 'subject'; subjectType: SubjectType; subjectId: string; kind: 'gems_paid' | 'gems_promo' } | { ownerType: 'system'; kind: SystemAccount };
  amount: number;
}

export interface PostInput {
  kind: string;
  label: string;
  idempotencyKey: string;
  reference?: string | null;
  subjectType?: SubjectType;
  subjectId?: string;
  meta?: Record<string, unknown>;
  legs: Leg[];
}

export function assertBalanced(legs: { amount: number }[]): void {
  if (legs.length < 2) throw new Error('A ledger transaction needs at least two legs');
  if (legs.some((l) => !Number.isInteger(l.amount) || l.amount === 0)) throw new Error('Ledger legs must be non-zero integers');
  if (legs.reduce((a, l) => a + l.amount, 0) !== 0) throw new Error('Ledger transaction is not balanced');
}

export function planSpend(lots: { id: string; remaining: number }[], paidBalance: number, amount: number): { fromLots: { id: string; take: number }[]; promo: number; paid: number } {
  let left = amount;
  const fromLots: { id: string; take: number }[] = [];
  for (const lot of lots) {
    if (left <= 0) break;
    const take = Math.min(lot.remaining, left);
    if (take > 0) {
      fromLots.push({ id: lot.id, take });
      left -= take;
    }
  }
  const promo = amount - left;
  if (left > paidBalance) throw new AppError('INSUFFICIENT_GEMS', 'Not enough gems', 402, { needed: amount, available: promo + paidBalance });
  return { fromLots, promo, paid: left };
}

@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  private async accountId(tx: PrismaTx, leg: Leg['account']): Promise<string> {
    const ownerType = leg.ownerType === 'system' ? 'system' : leg.subjectType;
    const ownerId = leg.ownerType === 'system' ? null : leg.subjectId;
    const existing = await tx.ledgerAccount.findFirst({ where: { ownerType, ownerId, kind: leg.kind }, select: { id: true } });
    if (existing) return existing.id;
    try {
      return (await tx.ledgerAccount.create({ data: { ownerType, ownerId, kind: leg.kind }, select: { id: true } })).id;
    } catch {
      return (await tx.ledgerAccount.findFirstOrThrow({ where: { ownerType, ownerId, kind: leg.kind }, select: { id: true } })).id;
    }
  }

  async post(tx: PrismaTx, input: PostInput): Promise<{ id: string; duplicate: boolean }> {
    assertBalanced(input.legs);
    const dup = await tx.ledgerTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true } });
    if (dup) return { id: dup.id, duplicate: true };
    const id = randomUUID();
    await tx.ledgerTransaction.create({
      data: {
        id,
        kind: input.kind,
        label: input.label,
        reference: input.reference ?? null,
        idempotencyKey: input.idempotencyKey,
        subjectType: input.subjectType ?? null,
        subjectId: input.subjectId ?? null,
        meta: (input.meta ?? {}) as Prisma.InputJsonValue,
      },
    });
    for (const leg of input.legs) {
      await tx.ledgerEntry.create({ data: { transactionId: id, accountId: await this.accountId(tx, leg.account), amount: leg.amount } });
    }
    return { id, duplicate: false };
  }

  async balances(subjectType: SubjectType, subjectId: string, tx: PrismaTx = this.prisma): Promise<{ paid: number; promo: number; total: number }> {
    const rows = await tx.ledgerEntry.groupBy({
      by: ['accountId'],
      where: { account: { ownerType: subjectType, ownerId: subjectId } },
      _sum: { amount: true },
    });
    const accounts = await tx.ledgerAccount.findMany({ where: { id: { in: rows.map((r) => r.accountId) } }, select: { id: true, kind: true } });
    const kindOf = new Map(accounts.map((a) => [a.id, a.kind]));
    let paid = 0;
    let promo = 0;
    for (const r of rows) {
      if (kindOf.get(r.accountId) === 'gems_paid') paid += r._sum.amount ?? 0;
      if (kindOf.get(r.accountId) === 'gems_promo') promo += r._sum.amount ?? 0;
    }
    return { paid, promo, total: paid + promo };
  }

  async systemBalance(kind: SystemAccount): Promise<number> {
    const agg = await this.prisma.ledgerEntry.aggregate({ where: { account: { ownerType: 'system', kind } }, _sum: { amount: true } });
    return agg._sum.amount ?? 0;
  }

  async creditPaid(tx: PrismaTx, s: { subjectType: SubjectType; subjectId: string }, amount: number, label: string, idempotencyKey: string, reference?: string) {
    s = { subjectType: s.subjectType, subjectId: s.subjectId };
    return this.post(tx, {
      kind: 'purchase',
      label,
      idempotencyKey,
      reference,
      ...s,
      legs: [
        { account: { ownerType: 'system', kind: 'gems_issued_paid' }, amount: -amount },
        { account: { ownerType: 'subject', ...s, kind: 'gems_paid' }, amount },
      ],
    });
  }

  async creditPromo(
    tx: PrismaTx,
    s: { subjectType: SubjectType; subjectId: string },
    amount: number,
    source: string,
    label: string,
    idempotencyKey: string,
    expiryDays = PROMO_EXPIRY_DAYS,
  ) {
    s = { subjectType: s.subjectType, subjectId: s.subjectId };
    const res = await this.post(tx, {
      kind: `promo_${source}`,
      label,
      idempotencyKey,
      ...s,
      legs: [
        { account: { ownerType: 'system', kind: 'gems_issued_promo' }, amount: -amount },
        { account: { ownerType: 'subject', ...s, kind: 'gems_promo' }, amount },
      ],
    });
    if (!res.duplicate) {
      await tx.gemLot.create({ data: { subjectType: s.subjectType, subjectId: s.subjectId, source, amount, remaining: amount, expiresAt: new Date(Date.now() + expiryDays * 86_400_000) } });
    }
    return res;
  }

  async spend(
    tx: PrismaTx,
    s: { subjectType: SubjectType; subjectId: string },
    amount: number,
    label: string,
    idempotencyKey: string,
    to: SystemAccount = 'gems_spent',
    reference?: string,
  ): Promise<{ id: string; promo: number; paid: number; duplicate: boolean }> {
    s = { subjectType: s.subjectType, subjectId: s.subjectId };
    const dup = await tx.ledgerTransaction.findUnique({ where: { idempotencyKey }, select: { id: true, meta: true } });
    if (dup) {
      const m = dup.meta as { promo?: number; paid?: number };
      return { id: dup.id, promo: m.promo ?? 0, paid: m.paid ?? 0, duplicate: true };
    }
    const lots = await tx.gemLot.findMany({ where: { ...s, remaining: { gt: 0 }, expiresAt: { gt: new Date() } }, orderBy: { expiresAt: 'asc' }, select: { id: true, remaining: true } });
    const bal = await this.balances(s.subjectType, s.subjectId, tx);
    const lotTotal = lots.reduce((a, l) => a + l.remaining, 0);
    const usableLots = lotTotal > bal.promo ? this.trimLots(lots, bal.promo) : lots;
    const plan = planSpend(usableLots, bal.paid, amount);
    for (const l of plan.fromLots) await tx.gemLot.update({ where: { id: l.id }, data: { remaining: { decrement: l.take } } });
    const legs: Leg[] = [{ account: { ownerType: 'system', kind: to }, amount }];
    if (plan.promo) legs.push({ account: { ownerType: 'subject', ...s, kind: 'gems_promo' }, amount: -plan.promo });
    if (plan.paid) legs.push({ account: { ownerType: 'subject', ...s, kind: 'gems_paid' }, amount: -plan.paid });
    const res = await this.post(tx, { kind: 'spend', label, idempotencyKey, reference, ...s, meta: { promo: plan.promo, paid: plan.paid }, legs });
    return { id: res.id, promo: plan.promo, paid: plan.paid, duplicate: false };
  }

  private trimLots(lots: { id: string; remaining: number }[], cap: number) {
    let left = cap;
    return lots.map((l) => {
      const r = Math.max(0, Math.min(l.remaining, left));
      left -= r;
      return { id: l.id, remaining: r };
    });
  }

  async refundSpend(
    tx: PrismaTx,
    s: { subjectType: SubjectType; subjectId: string },
    amount: number,
    from: SystemAccount,
    label: string,
    idempotencyKey: string,
  ) {
    if (amount <= 0) return null;
    return this.post(tx, {
      kind: 'spend_refund',
      label,
      idempotencyKey,
      ...s,
      legs: [
        { account: { ownerType: 'system', kind: from }, amount: -amount },
        { account: { ownerType: 'subject', ...s, kind: 'gems_promo' }, amount },
      ],
    }).then(async (r) => {
      if (!r.duplicate) await tx.gemLot.create({ data: { ...s, source: 'refund', amount, remaining: amount, expiresAt: new Date(Date.now() + PROMO_EXPIRY_DAYS * 86_400_000) } });
      return r;
    });
  }

  async release(tx: PrismaTx, amount: number, idempotencyKey: string, label: string) {
    if (amount <= 0) return null;
    return this.post(tx, {
      kind: 'escrow_release',
      label,
      idempotencyKey,
      legs: [
        { account: { ownerType: 'system', kind: 'boost_escrow' }, amount: -amount },
        { account: { ownerType: 'system', kind: 'gems_spent' }, amount },
      ],
    });
  }

  async reversePaid(tx: PrismaTx, s: { subjectType: SubjectType; subjectId: string }, amount: number, label: string, idempotencyKey: string) {
    return this.post(tx, {
      kind: 'refund',
      label,
      idempotencyKey,
      ...s,
      legs: [
        { account: { ownerType: 'subject', ...s, kind: 'gems_paid' }, amount: -amount },
        { account: { ownerType: 'system', kind: 'gems_refunded' }, amount },
      ],
    });
  }

  async expireLots(now = new Date()): Promise<number> {
    const lots = await this.prisma.gemLot.findMany({ where: { remaining: { gt: 0 }, expiresAt: { lte: now } }, take: 1000 });
    let expired = 0;
    for (const lot of lots) {
      await this.prisma.$transaction(async (tx) => {
        await this.post(tx, {
          kind: 'expiry',
          label: 'Promo gems expired',
          idempotencyKey: `expire:${lot.id}`,
          subjectType: lot.subjectType as SubjectType,
          subjectId: lot.subjectId,
          legs: [
            { account: { ownerType: 'subject', subjectType: lot.subjectType as SubjectType, subjectId: lot.subjectId, kind: 'gems_promo' }, amount: -lot.remaining },
            { account: { ownerType: 'system', kind: 'gems_expired' }, amount: lot.remaining },
          ],
        });
        await tx.gemLot.update({ where: { id: lot.id }, data: { remaining: 0 } });
      });
      expired += lot.remaining;
    }
    return expired;
  }

  async history(subjectType: SubjectType, subjectId: string, query: { cursor?: string; limit: number }) {
    const rows = await this.prisma.ledgerEntry.findMany({
      where: { account: { ownerType: subjectType, ownerId: subjectId }, ...(query.cursor ? { id: { lt: query.cursor } } : {}) },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      select: { id: true, amount: true, createdAt: true, account: { select: { kind: true } }, transaction: { select: { kind: true, label: true, reference: true } } },
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    const bal = await this.balances(subjectType, subjectId);
    let running = bal.total;
    const newer = query.cursor
      ? await this.prisma.ledgerEntry.aggregate({ where: { account: { ownerType: subjectType, ownerId: subjectId }, id: { gte: query.cursor } }, _sum: { amount: true } })
      : null;
    running -= newer?._sum.amount ?? 0;
    const data = items.map((r) => {
      const out = { id: r.id, kind: r.transaction.kind, delta: r.amount, bucket: r.account.kind === 'gems_paid' ? ('paid' as const) : ('promo' as const), balanceAfter: running, label: r.transaction.label, reference: r.transaction.reference ?? null, createdAt: r.createdAt.toISOString() };
      running -= r.amount;
      return out;
    });
    return { data, meta: { nextCursor: more ? (items[items.length - 1]?.id ?? null) : null, limit: query.limit } };
  }
}
