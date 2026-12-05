import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { CreditReason, Credits } from '@velvet/shared';
import { PrismaService, type PrismaTx } from '../../../infra/prisma/prisma.service.js';
import { JobRegistry } from '../../../infra/queue/job-registry.js';
import type { QueueName } from '../../../infra/queue/queues.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { DEFAULT_MONTHLY_FREE_CREDITS } from '../marketplace.constants.js';
import { istMonthKey, istMonthStart, istNextMonthStart, toDateOnly } from '../marketplace.util.js';

export const CREDITS_QUEUE: QueueName = 'credits';
export const CREDIT_RESET_JOB = 'credit-reset';

export interface LockedWallet {
  id: string;
  creatorId: string;
  balance: number;
  monthlyFree: number;
  usedThisMonth: number;
  purchased: number;
  periodStart: Date;
  resetsOn: Date;
}

export interface LedgerResult {
  walletId: string;
  delta: number;
  balanceAfter: number;
  ledgerId: string | null;
  duplicate: boolean;
}

export interface CreditBalance {
  free: number;
  bought: number;
  total: number;
  monthlyFree: number;
  usedThisMonth: number;
  resetsOn: string;
}

interface WalletLockRow {
  id: string;
  creator_id: string;
  balance: number;
  monthly_free: number;
  used_this_month: number;
  purchased_balance: number;
  period_start: Date;
  resets_on: Date;
}

@Injectable()
export class CreditsService implements OnModuleInit {
  private readonly logger = new Logger(CreditsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobRegistry,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit(): void {
    this.jobs.register(CREDITS_QUEUE, CREDIT_RESET_JOB, async () => this.monthlyReset());
    this.jobs.registerScheduler({
      queue: CREDITS_QUEUE,
      id: 'credits-monthly-reset',
      name: CREDIT_RESET_JOB,
      pattern: '5 0 1 * *',
      tz: 'Asia/Kolkata',
    });
  }

  async ensureWallet(creatorId: string, tx?: PrismaTx): Promise<void> {
    const db = tx ?? this.prisma;
    const now = new Date();
    await db.creditWallet.upsert({
      where: { creatorId },
      create: {
        creatorId,
        balance: 0,
        monthlyFree: DEFAULT_MONTHLY_FREE_CREDITS,
        usedThisMonth: 0,
        periodStart: new Date(0),
        resetsOn: istMonthStart(now),
      },
      update: {},
    });
  }

  async lockWallet(tx: PrismaTx, creatorId: string): Promise<LockedWallet> {
    await this.ensureWallet(creatorId, tx);
    const rows = await tx.$queryRaw<WalletLockRow[]>`
      SELECT id, creator_id, balance, monthly_free, used_this_month, purchased_balance, period_start, resets_on
      FROM credit_wallets WHERE creator_id = ${creatorId}::uuid FOR UPDATE`;
    const row = rows[0];
    if (!row) throw AppError.notFound('Credit wallet');
    const wallet: LockedWallet = {
      id: row.id,
      creatorId: row.creator_id,
      balance: Number(row.balance),
      monthlyFree: Number(row.monthly_free),
      usedThisMonth: Number(row.used_this_month),
      purchased: Number(row.purchased_balance),
      periodStart: new Date(row.period_start),
      resetsOn: new Date(row.resets_on),
    };
    return this.applyMonthlyAllowance(tx, wallet);
  }

  private async applyMonthlyAllowance(tx: PrismaTx, wallet: LockedWallet, now: Date = new Date()): Promise<LockedWallet> {
    const monthStart = istMonthStart(now);
    if (wallet.periodStart.getTime() >= monthStart.getTime()) return wallet;
    const key = `monthly_free:${wallet.id}:${istMonthKey(now)}`;
    const delta = Math.max(0, wallet.monthlyFree - Math.max(0, wallet.balance - wallet.purchased));
    const balanceAfter = wallet.balance + delta;
    const existing = await tx.creditLedger.findUnique({ where: { idempotencyKey: key }, select: { id: true } });
    if (!existing) {
      await tx.creditLedger.create({
        data: {
          walletId: wallet.id,
          delta,
          reason: 'monthly_free',
          label: `Monthly free credits (${istMonthKey(now)})`,
          balanceAfter,
          idempotencyKey: key,
        },
      });
    }
    const resetsOn = istNextMonthStart(now);
    await tx.creditWallet.update({
      where: { id: wallet.id },
      data: {
        balance: existing ? wallet.balance : balanceAfter,
        usedThisMonth: 0,
        periodStart: monthStart,
        resetsOn,
        version: { increment: 1 },
      },
    });
    return {
      ...wallet,
      balance: existing ? wallet.balance : balanceAfter,
      usedThisMonth: 0,
      periodStart: monthStart,
      resetsOn,
    };
  }

  async debit(
    tx: PrismaTx,
    wallet: LockedWallet,
    amount: number,
    input: { label: string; idempotencyKey: string; applicationId?: string | null; actorId?: string | null },
  ): Promise<LedgerResult> {
    if (!Number.isInteger(amount) || amount <= 0) throw AppError.badRequest('INVALID_AMOUNT', 'Debit amount must be a positive integer');
    const dup = await tx.creditLedger.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (dup) return { walletId: wallet.id, delta: dup.delta, balanceAfter: dup.balanceAfter, ledgerId: dup.id, duplicate: true };
    if (wallet.balance < amount) {
      throw new AppError('INSUFFICIENT_CREDITS', 'Not enough credits to apply', 402, {
        required: amount,
        balance: wallet.balance,
        resetsOn: toDateOnly(wallet.resetsOn),
      });
    }
    const balanceAfter = wallet.balance - amount;
    const fromPurchased = Math.min(wallet.purchased, Math.max(0, amount - Math.max(0, wallet.balance - wallet.purchased)));
    const entry = await tx.creditLedger.create({
      data: {
        walletId: wallet.id,
        delta: -amount,
        reason: 'application_spend',
        label: input.label,
        balanceAfter,
        applicationId: input.applicationId ?? null,
        idempotencyKey: input.idempotencyKey,
        actorId: input.actorId ?? null,
      },
    });
    await tx.creditWallet.update({
      where: { id: wallet.id },
      data: { balance: balanceAfter, purchasedBalance: wallet.purchased - fromPurchased, usedThisMonth: { increment: amount }, version: { increment: 1 } },
    });
    wallet.balance = balanceAfter;
    wallet.purchased -= fromPurchased;
    wallet.usedThisMonth += amount;
    return { walletId: wallet.id, delta: -amount, balanceAfter, ledgerId: entry.id, duplicate: false };
  }

  async credit(
    tx: PrismaTx,
    wallet: LockedWallet,
    amount: number,
    input: { reason: Exclude<CreditReason, 'application_spend'>; label: string; idempotencyKey: string; applicationId?: string | null; actorId?: string | null },
  ): Promise<LedgerResult> {
    if (!Number.isInteger(amount) || amount === 0) throw AppError.badRequest('INVALID_AMOUNT', 'Credit amount must be a non-zero integer');
    const dup = await tx.creditLedger.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (dup) return { walletId: wallet.id, delta: dup.delta, balanceAfter: dup.balanceAfter, ledgerId: dup.id, duplicate: true };
    const balanceAfter = wallet.balance + amount;
    if (balanceAfter < 0) {
      throw new AppError('INSUFFICIENT_CREDITS', 'Adjustment would make the balance negative', 402, { balance: wallet.balance });
    }
    const entry = await tx.creditLedger.create({
      data: {
        walletId: wallet.id,
        delta: amount,
        reason: input.reason,
        label: input.label,
        balanceAfter,
        applicationId: input.applicationId ?? null,
        idempotencyKey: input.idempotencyKey,
        actorId: input.actorId ?? null,
      },
    });
    const usedDelta = input.reason === 'refund' ? Math.min(amount, wallet.usedThisMonth) : 0;
    const purchasedAfter = input.reason === 'purchase' ? wallet.purchased + amount : Math.min(wallet.purchased, balanceAfter);
    await tx.creditWallet.update({
      where: { id: wallet.id },
      data: {
        balance: balanceAfter,
        purchasedBalance: purchasedAfter,
        ...(usedDelta > 0 ? { usedThisMonth: { decrement: usedDelta } } : {}),
        version: { increment: 1 },
      },
    });
    wallet.balance = balanceAfter;
    wallet.purchased = purchasedAfter;
    wallet.usedThisMonth -= usedDelta;
    return { walletId: wallet.id, delta: amount, balanceAfter, ledgerId: entry.id, duplicate: false };
  }

  async refundApplication(tx: PrismaTx, creatorId: string, applicationId: string, amount: number, label: string, actorId?: string | null) {
    if (amount <= 0) return null;
    const wallet = await this.lockWallet(tx, creatorId);
    return this.credit(tx, wallet, amount, {
      reason: 'refund',
      label,
      idempotencyKey: `refund:${applicationId}`,
      applicationId,
      actorId: actorId ?? null,
    });
  }

  async grant(creatorId: string, amount: number, label: string, actor: AuthUser, idempotencyKey: string): Promise<LedgerResult> {
    if (amount <= 0) throw AppError.badRequest('INVALID_AMOUNT', 'Grant amount must be positive');
    const result = await this.prisma.$transaction(async (tx) => {
      const wallet = await this.lockWallet(tx, creatorId);
      return this.credit(tx, wallet, amount, { reason: 'bonus', label, idempotencyKey, actorId: actor.userId });
    });
    if (!result.duplicate) {
      await this.audit.record({
        actorId: actor.userId,
        action: 'credits.grant',
        entityType: 'creator',
        entityId: creatorId,
        after: { amount, label, balanceAfter: result.balanceAfter },
      });
      await this.notifyCreator(creatorId, 'Credits added', `${amount} bonus credits were added to your wallet.`);
    }
    return result;
  }

  async adjust(creatorId: string, delta: number, label: string, actor: AuthUser, idempotencyKey: string): Promise<LedgerResult> {
    const result = await this.prisma.$transaction(async (tx) => {
      const wallet = await this.lockWallet(tx, creatorId);
      return this.credit(tx, wallet, delta, { reason: 'admin_adjust', label, idempotencyKey, actorId: actor.userId });
    });
    if (!result.duplicate) {
      await this.audit.record({
        actorId: actor.userId,
        action: 'credits.adjust',
        entityType: 'creator',
        entityId: creatorId,
        after: { delta, label, balanceAfter: result.balanceAfter },
      });
    }
    return result;
  }

  async setMonthlyAllowance(creatorId: string, monthlyFree: number, actor: AuthUser): Promise<void> {
    if (!Number.isInteger(monthlyFree) || monthlyFree < 0 || monthlyFree > 10_000) {
      throw AppError.badRequest('INVALID_AMOUNT', 'Monthly allowance must be between 0 and 10000');
    }
    await this.ensureWallet(creatorId);
    const before = await this.prisma.creditWallet.findUnique({ where: { creatorId }, select: { monthlyFree: true } });
    await this.prisma.creditWallet.update({ where: { creatorId }, data: { monthlyFree } });
    await this.audit.record({
      actorId: actor.userId,
      action: 'credits.allowance',
      entityType: 'creator',
      entityId: creatorId,
      before,
      after: { monthlyFree },
    });
  }

  async monthlyReset(now: Date = new Date()): Promise<{ processed: number; credited: number }> {
    const monthStart = istMonthStart(now);
    await this.prisma.$executeRaw`
      INSERT INTO credit_wallets (id, creator_id, balance, monthly_free, used_this_month, period_start, resets_on, version, updated_at)
      SELECT gen_random_uuid(), c.id, 0, ${DEFAULT_MONTHLY_FREE_CREDITS}, 0, DATE '1970-01-01', ${monthStart}::date, 0, now()
      FROM creators c
      LEFT JOIN credit_wallets w ON w.creator_id = c.id
      WHERE w.id IS NULL AND c.deleted_at IS NULL AND c.status = 'active'`;
    let processed = 0;
    let credited = 0;
    let cursor: string | undefined;
    for (;;) {
      const batch = await this.prisma.creditWallet.findMany({
        where: { periodStart: { lt: monthStart }, creator: { deletedAt: null, status: 'active' } },
        select: { id: true, creatorId: true },
        orderBy: { id: 'asc' },
        take: 200,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!batch.length) break;
      for (const w of batch) {
        try {
          const before = await this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<WalletLockRow[]>`
              SELECT id, creator_id, balance, monthly_free, used_this_month, purchased_balance, period_start, resets_on
              FROM credit_wallets WHERE id = ${w.id}::uuid FOR UPDATE`;
            const row = rows[0];
            if (!row) return null;
            const locked: LockedWallet = {
              id: row.id,
              creatorId: row.creator_id,
              balance: Number(row.balance),
              monthlyFree: Number(row.monthly_free),
              usedThisMonth: Number(row.used_this_month),
              purchased: Number(row.purchased_balance),
              periodStart: new Date(row.period_start),
              resetsOn: new Date(row.resets_on),
            };
            const after = await this.applyMonthlyAllowance(tx, locked, now);
            return after.balance - locked.balance;
          });
          processed += 1;
          if (before && before > 0) {
            credited += 1;
            await this.notifyCreator(w.creatorId, 'Your monthly credits are here', `${before} free credits were added. Happy applying!`);
          }
        } catch (error) {
          this.logger.error(`credit reset failed for wallet ${w.id}: ${String(error)}`);
        }
      }
      cursor = batch[batch.length - 1]!.id;
    }
    this.logger.log(`monthly credit reset ${istMonthKey(now)}: processed=${processed} credited=${credited}`);
    return { processed, credited };
  }

  async purchase(tx: PrismaTx, creatorId: string, amount: number, label: string, idempotencyKey: string, actorId: string | null): Promise<LedgerResult> {
    if (!Number.isInteger(amount) || amount <= 0) throw AppError.badRequest('INVALID_AMOUNT', 'Purchase amount must be positive');
    const wallet = await this.lockWallet(tx, creatorId);
    return this.credit(tx, wallet, amount, { reason: 'purchase', label, idempotencyKey, actorId });
  }

  toBalance(wallet: LockedWallet): CreditBalance {
    const bought = Math.min(wallet.purchased, wallet.balance);
    return {
      free: wallet.balance - bought,
      bought,
      total: wallet.balance,
      monthlyFree: wallet.monthlyFree,
      usedThisMonth: wallet.usedThisMonth,
      resetsOn: toDateOnly(wallet.resetsOn) ?? '',
    };
  }

  async balance(creatorId: string, tx?: PrismaTx): Promise<CreditBalance> {
    const wallet = tx ? await this.lockWallet(tx, creatorId) : await this.prisma.$transaction((t) => this.lockWallet(t, creatorId));
    return this.toBalance(wallet);
  }

  async getCredits(creatorId: string, historyLimit = 50): Promise<Credits> {
    const wallet = await this.prisma.$transaction((tx) => this.lockWallet(tx, creatorId));
    const history = await this.prisma.creditLedger.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Math.max(1, historyLimit)),
      select: { id: true, delta: true, reason: true, label: true, createdAt: true },
    });
    return {
      balance: wallet.balance,
      monthlyFree: wallet.monthlyFree,
      usedThisMonth: wallet.usedThisMonth,
      resetsOn: toDateOnly(wallet.resetsOn) ?? '',
      history: history.map((h) => ({ id: h.id, delta: h.delta, reason: h.reason, label: h.label, at: h.createdAt.toISOString() })),
    };
  }

  private async notifyCreator(creatorId: string, title: string, body: string): Promise<void> {
    const creator = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { userId: true } });
    if (!creator) return;
    await this.notifications
      .notify(creator.userId, { type: 'credits', title, body, deepLink: 'velvet://creator/credits' })
      .catch((e: unknown) => this.logger.warn(`credits notify failed: ${String(e)}`));
  }
}
