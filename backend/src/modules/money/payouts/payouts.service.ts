import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { formatInr } from '@velvet/shared/money';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AppError } from '../../../common/errors.js';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import {
  financialYear,
  fyQuarter,
  payoutBreakdown,
  startOfIstMonth,
  transferMode,
  type PanState,
} from '../domain/money-math.js';
import { canTransitionPayout, type PayoutState } from '../domain/state-machines.js';
import { listResult, pageArgs, sortArg, toPayoutDto, type PayoutDto } from '../dto/mappers.js';
import type { PayoutListQuery } from '../dto/schemas.js';
import { FeeRulesService } from '../fee-rules/fee-rules.service.js';
import { ProviderRouter } from '../integrations/provider-router.js';
import { ProviderError, type BeneficiaryRefs, type PaymentProviderKey, type TransferResult } from '../providers/provider.types.js';
import { MoneyNotifier } from '../shared/money-notifier.service.js';
import type { Tx } from '../shared/tx.js';

const HOLD_KYC = 'kyc_required';
const HOLD_BANK = 'bank_unverified';

@Injectable()
export class PayoutsService {
  private readonly log = new Logger(PayoutsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly queue: QueueService,
    private readonly fees: FeeRulesService,
    private readonly router: ProviderRouter,
    private readonly notifier: MoneyNotifier,
    private readonly audit: AuditService,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  async panState(creatorId: string): Promise<{ state: PanState; panHash: string | null }> {
    const [doc, kyc] = await Promise.all([
      this.prisma.kycDocument.findUnique({ where: { creatorId_type: { creatorId, type: 'pan' } }, select: { status: true, numberHash: true } }),
      this.prisma.creatorKyc.findUnique({ where: { creatorId }, select: { panStatus: true } }),
    ]);
    if (!doc || doc.status !== 'verified') return { state: 'missing', panHash: doc?.numberHash ?? null };
    return { state: kyc?.panStatus === 'inoperative' ? 'inoperative' : 'operative', panHash: doc.numberHash };
  }

  private async fyToDate(tx: Tx, creatorId: string, fy: string): Promise<{ basePaise: bigint; tdsPaise: bigint }> {
    const agg = await tx.tdsEntry.aggregate({ where: { creatorId, financialYear: fy, status: { not: 'reversed' } }, _sum: { basePaise: true, tdsPaise: true } });
    return { basePaise: agg._sum.basePaise ?? 0n, tdsPaise: agg._sum.tdsPaise ?? 0n };
  }

  async payoutReadiness(creatorId: string): Promise<{ ready: boolean; holdReason?: string }> {
    const [creator, account] = await Promise.all([
      this.prisma.creator.findUnique({ where: { id: creatorId }, select: { kycStatus: true } }),
      this.prisma.payoutAccount.findFirst({ where: { creatorId, isPrimary: true, deletedAt: null }, select: { verified: true } }),
    ]);
    if (creator?.kycStatus !== 'verified') return { ready: false, holdReason: HOLD_KYC };
    if (!account?.verified) return { ready: false, holdReason: HOLD_BANK };
    return { ready: true };
  }

  async onApplicationCompleted(input: { applicationId: string; agreedRatePaise?: number; liveAt?: string }): Promise<PayoutDto | null> {
    const existing = await this.prisma.payout.findUnique({ where: { applicationId: input.applicationId } });
    if (existing) return toPayoutDto(existing);
    const app = await this.prisma.application.findUnique({
      where: { id: input.applicationId },
      select: {
        id: true,
        status: true,
        creatorId: true,
        campaign: { select: { id: true, title: true, type: true, brandId: true, budgetPaise: true, slots: true } },
        creator: { select: { ratePaise: true } },
        events: { where: { status: 'live' }, orderBy: { at: 'desc' }, take: 1, select: { at: true } },
      },
    });
    if (!app) throw new AppError('APPLICATION_NOT_FOUND', 'Application not found', 404);
    if (app.status !== 'completed' && app.status !== 'live') throw new AppError('APPLICATION_NOT_COMPLETED', 'Payout is created once content is live and the application is completed', 409);
    let gross: bigint | null = input.agreedRatePaise !== undefined ? BigInt(input.agreedRatePaise) : null;
    if (gross === null && app.campaign.type === 'barter') return null;
    gross ??= app.creator.ratePaise ?? (app.campaign.budgetPaise && app.campaign.slots > 0 ? app.campaign.budgetPaise / BigInt(app.campaign.slots) : null);
    if (!gross || gross <= 0n) throw new AppError('PAYOUT_RATE_MISSING', 'No agreed creator rate for this application', 422);

    const liveAt = input.liveAt ? new Date(input.liveAt) : (app.events[0]?.at ?? new Date());
    const expectedAt = new Date(liveAt.getTime() + this.cfg.payoutCycleDays * 86_400_000);
    const commissionRule = await this.fees.creatorCommissionRule(app.campaign.brandId);
    const commissionBps = commissionRule.bps;
    const tdsRule = await this.fees.tds();
    const fy = financialYear(expectedAt);
    const pan = await this.panState(app.creatorId);
    const breakdown = payoutBreakdown(gross, commissionBps, tdsRule, pan.state, await this.fyToDate(this.prisma, app.creatorId, fy), commissionRule);
    const readiness = await this.payoutReadiness(app.creatorId);

    const payout = await this.prisma.payout
      .create({
        data: {
          kind: 'campaign',
          creatorId: app.creatorId,
          applicationId: app.id,
          campaignId: app.campaign.id,
          campaignTitle: app.campaign.title,
          grossPaise: breakdown.grossPaise,
          commissionBps,
          commissionPaise: breakdown.commissionPaise,
          tdsSection: tdsRule.section,
          tdsBps: breakdown.tdsBps,
          tdsPaise: breakdown.tdsPaise,
          netPaise: breakdown.netPaise,
          financialYear: fy,
          status: readiness.ready ? 'queued' : 'on_hold',
          holdReason: readiness.holdReason ?? null,
          liveAt,
          expectedAt,
        },
      })
      .catch(async (err: unknown) => {
        const again = await this.prisma.payout.findUnique({ where: { applicationId: input.applicationId } });
        if (again) return again;
        throw err;
      });

    await this.notifier.creator(app.creatorId, {
      type: 'payout',
      title: readiness.ready ? 'Payout scheduled' : 'Complete KYC to get paid',
      body: readiness.ready
        ? `${formatInr(payout.netPaise)} for ${app.campaign.title} is expected by ${expectedAt.toISOString().slice(0, 10)}`
        : `${formatInr(payout.netPaise)} for ${app.campaign.title} is on hold until your KYC and bank account are verified`,
      deepLink: readiness.ready ? '/payouts' : '/kyc',
    });
    return toPayoutDto(payout);
  }

  async creatorPayouts(creatorId: string) {
    const rows = await this.prisma.payout.findMany({ where: { creatorId }, orderBy: [{ expectedAt: 'asc' }, { createdAt: 'desc' }], take: 500 });
    const monthStart = startOfIstMonth();
    let lifetime = 0n;
    let pending = 0n;
    let thisMonth = 0n;
    let cycleSum = 0;
    let cycleCount = 0;
    const upcoming: PayoutDto[] = [];
    const history: PayoutDto[] = [];
    for (const p of rows) {
      if (p.status === 'paid') {
        lifetime += p.netPaise;
        if (p.paidAt && p.paidAt >= monthStart) thisMonth += p.netPaise;
        if (p.paidAt && p.liveAt) {
          cycleSum += (p.paidAt.getTime() - p.liveAt.getTime()) / 86_400_000;
          cycleCount++;
        }
        history.push(toPayoutDto(p));
      } else if (p.status === 'failed' || p.status === 'reversed') {
        history.push(toPayoutDto(p));
      } else {
        pending += p.netPaise;
        upcoming.push(toPayoutDto(p));
      }
    }
    history.sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''));
    return {
      summary: {
        lifetimeEarningsPaise: Number(lifetime),
        pendingPaise: Number(pending),
        thisMonthPaise: Number(thisMonth),
        avgCycleDays: cycleCount ? Math.round(cycleSum / cycleCount) : this.cfg.payoutCycleDays,
      },
      upcoming,
      history,
    };
  }

  async adminList(q: PayoutListQuery) {
    const { page, pageSize, skip, take } = pageArgs(q);
    const where = { ...(q.status ? { status: q.status } : {}), ...(q.creatorId ? { creatorId: q.creatorId } : {}), ...(q.batchId ? { batchId: q.batchId } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.payout.findMany({
        where,
        orderBy: sortArg(q.sort, ['expectedAt', 'createdAt', 'netPaise', 'paidAt'], { expectedAt: 'asc' }),
        skip,
        take,
        include: { creator: { select: { name: true, handle: true } } },
      }),
      this.prisma.payout.count({ where }),
    ]);
    return listResult(
      rows.map((p) => ({
        ...toPayoutDto(p),
        kind: p.kind,
        creatorId: p.creatorId,
        creatorName: p.creator.name,
        creatorHandle: p.creator.handle,
        batchId: p.batchId ?? undefined,
        provider: p.provider ?? undefined,
        holdReason: p.holdReason ?? undefined,
        failureReason: p.failureReason ?? undefined,
        tdsSection: p.tdsSection ?? undefined,
        commissionBps: p.commissionBps,
      })),
      total,
      page,
      pageSize,
    );
  }

  private batchDto(b: { id: string; status: string; source: string; totalPaise: bigint; count: number; provider: string | null; createdById: string | null; releasedById: string | null; releasedAt: Date | null; note: string | null; createdAt: Date }) {
    return {
      id: b.id,
      status: b.status,
      source: b.source,
      totalPaise: Number(b.totalPaise),
      count: b.count,
      provider: b.provider ?? undefined,
      createdById: b.createdById ?? undefined,
      releasedById: b.releasedById ?? undefined,
      releasedAt: b.releasedAt?.toISOString(),
      note: b.note ?? undefined,
      createdAt: b.createdAt.toISOString(),
    };
  }

  async listBatches(q: { page?: number; pageSize?: number; status?: string }) {
    const { page, pageSize, skip, take } = pageArgs(q);
    const where = q.status ? { status: q.status as 'draft' } : {};
    const [rows, total] = await Promise.all([
      this.prisma.payoutBatch.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.payoutBatch.count({ where }),
    ]);
    return listResult(rows.map((b) => this.batchDto(b)), total, page, pageSize);
  }

  async createBatch(input: { payoutIds?: string[]; dueBefore?: string; note?: string }, actorId: string | null, source: 'manual' | 'auto_cycle' = 'manual') {
    await this.releaseHoldsForReadyCreators();
    const dueBefore = input.dueBefore ? new Date(input.dueBefore) : new Date(Date.now() + 86_400_000);
    const batch = await this.prisma.$transaction(async (tx) => {
      const candidates = await tx.payout.findMany({
        where: {
          status: 'queued',
          batchId: null,
          ...(input.payoutIds?.length ? { id: { in: input.payoutIds } } : { expectedAt: { lte: dueBefore } }),
        },
        select: { id: true, netPaise: true },
        take: 500,
      });
      if (!candidates.length) return null;
      const total = candidates.reduce((a, p) => a + p.netPaise, 0n);
      const b = await tx.payoutBatch.create({
        data: { status: 'draft', source, totalPaise: total, count: candidates.length, createdById: actorId, note: input.note ?? null, cycleEnd: dueBefore },
      });
      const updated = await tx.payout.updateMany({ where: { id: { in: candidates.map((c) => c.id) }, batchId: null, status: 'queued' }, data: { batchId: b.id } });
      if (updated.count !== candidates.length) throw new AppError('PAYOUTS_CHANGED', 'Payouts changed while batching; retry', 409);
      return b;
    });
    if (!batch) {
      if (input.payoutIds?.length) throw new AppError('NO_ELIGIBLE_PAYOUTS', 'None of the selected payouts are queued and unbatched', 422);
      return null;
    }
    await this.audit.record({ actorId, actorType: actorId ? undefined : 'system', action: 'payout_batch.create', entityType: 'payout_batch', entityId: batch.id, after: { count: batch.count, totalPaise: batch.totalPaise.toString(), source } });
    return this.batchDto(batch);
  }

  async requestRelease(batchId: string, actorId: string, ip?: string) {
    const batch = await this.prisma.payoutBatch.findUnique({ where: { id: batchId } });
    if (!batch) throw new AppError('BATCH_NOT_FOUND', 'Payout batch not found', 404);
    if (this.cfg.makerChecker && batch.source === 'manual' && batch.createdById === actorId) {
      throw new AppError('MAKER_CHECKER', 'A different finance admin must release a batch they did not create', 403);
    }
    const from = batch.status;
    if (from === 'partially_failed') {
      await this.prisma.payout.updateMany({ where: { batchId, status: 'failed', providerPayoutId: null }, data: { status: 'queued', failureReason: null } });
    } else if (from !== 'draft' && from !== 'approved') {
      throw new AppError('BATCH_NOT_RELEASABLE', `Batch is ${from}`, 409);
    }
    const route = await this.router.payoutRouteForNewTransfer();
    const res = await this.prisma.payoutBatch.updateMany({
      where: { id: batchId, status: from },
      data: { status: 'processing', approvedById: actorId, releasedById: actorId, releasedAt: new Date(), provider: route.provider as PaymentProviderKey },
    });
    if (!res.count) throw new AppError('BATCH_NOT_RELEASABLE', 'Batch changed concurrently', 409);
    await this.queue.enqueue('payouts', 'release-batch', { batchId }, { jobId: `release-${batchId}-${Date.now()}` });
    await this.audit.record({ actorId, action: 'payout_batch.release', entityType: 'payout_batch', entityId: batchId, before: { status: from }, after: { status: 'processing', provider: route.provider, mode: route.mode }, ip });
    return this.batchDto(await this.prisma.payoutBatch.findUniqueOrThrow({ where: { id: batchId } }));
  }

  async processBatch(batchId: string): Promise<{ sent: number; failed: number; pendingRetry: number }> {
    const batch = await this.prisma.payoutBatch.findUnique({ where: { id: batchId } });
    if (!batch || batch.status !== 'processing') return { sent: 0, failed: 0, pendingRetry: 0 };
    const settings = await this.router.for('payouts');
    const route = settings.find((r) => r.provider === batch.provider) ?? settings[0]!;
    const payouts = await this.prisma.payout.findMany({ where: { batchId, status: 'queued' }, orderBy: { createdAt: 'asc' } });
    let sent = 0;
    let failed = 0;
    let pendingRetry = 0;
    for (const p of payouts) {
      try {
        const outcome = await this.sendOne(p.id, route.provider as PaymentProviderKey, route.mode);
        if (outcome === 'sent') sent++;
        else if (outcome === 'failed') failed++;
      } catch (err) {
        if (err instanceof ProviderError && err.retryable) {
          pendingRetry++;
          await this.prisma.payout.update({ where: { id: p.id }, data: { attempts: { increment: 1 }, failureReason: err.message.slice(0, 500) } });
        } else {
          failed++;
          await this.failPayout(p.id, (err as Error).message);
        }
      }
    }
    if (pendingRetry > 0) throw new Error(`${pendingRetry} payout(s) hit a provider outage; job will retry`);
    const remaining = await this.prisma.payout.groupBy({ by: ['status'], where: { batchId }, _count: { _all: true } });
    const counts = Object.fromEntries(remaining.map((r) => [r.status, r._count._all])) as Record<string, number>;
    const total = Object.values(counts).reduce((a, n) => a + n, 0);
    const failedCount = counts.failed ?? 0;
    const next = failedCount === 0 ? 'completed' : failedCount === total ? 'failed' : 'partially_failed';
    await this.prisma.payoutBatch.updateMany({ where: { id: batchId, status: 'processing' }, data: { status: next } });
    return { sent, failed, pendingRetry };
  }

  private async sendOne(payoutId: string, provider: PaymentProviderKey, mode: ProviderMode): Promise<'sent' | 'failed' | 'skipped'> {
    const prepared = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM payouts WHERE id = ${payoutId}::uuid AND status = 'queued' AND provider_payout_id IS NULL FOR UPDATE SKIP LOCKED`;
      if (!locked.length) return null;
      const p = await tx.payout.findUniqueOrThrow({ where: { id: payoutId } });
      const account = await tx.payoutAccount.findFirst({ where: { creatorId: p.creatorId, isPrimary: true, deletedAt: null, verified: true } });
      const creator = await tx.creator.findUnique({ where: { id: p.creatorId }, select: { kycStatus: true, name: true } });
      if (!account || creator?.kycStatus !== 'verified') {
        await tx.payout.update({ where: { id: p.id }, data: { status: 'on_hold', holdReason: account ? HOLD_KYC : HOLD_BANK, batchId: null } });
        return { hold: true as const, p };
      }
      const finalized = await this.finalizeTds(tx, p.id);
      await tx.payout.update({ where: { id: p.id }, data: { provider, mode, payoutAccountId: account.id, attempts: { increment: 1 } } });
      return { hold: false as const, p: finalized, account, creatorName: creator.name };
    });
    if (!prepared) return 'skipped';
    if (prepared.hold) return 'skipped';
    const { p, account } = prepared;
    if (p.netPaise <= 0n) {
      await this.applyTransfer(p.id, { providerPayoutId: `zero-${p.id}`, status: 'paid' }, provider);
      return 'sent';
    }
    const accountNumber = await this.crypto.decrypt(account.accountNumberEnc);
    const adapter = this.router.payouts(provider);
    const refs = await adapter.upsertBeneficiary(
      { creatorId: p.creatorId, name: account.holderName, accountNumber, ifsc: account.ifsc, refs: (account.providerRefs ?? {}) as BeneficiaryRefs },
      mode,
    );
    await this.prisma.payoutAccount.update({ where: { id: account.id }, data: { providerRefs: refs as never } });
    const result = await adapter.transfer(
      { payoutId: p.id, idempotencyKey: p.idempotencyKey, amountPaise: p.netPaise, transferMode: transferMode(p.netPaise), narration: `Velvet Pitch ${p.campaignTitle}`, refs },
      mode,
    );
    await this.prisma.payout.update({ where: { id: p.id }, data: { providerPayoutId: result.providerPayoutId } });
    await this.applyTransfer(p.id, result.status === 'queued' ? { ...result, status: 'processing' } : result, provider);
    return result.status === 'failed' ? 'failed' : 'sent';
  }

  async finalizeTds(tx: Tx, payoutId: string) {
    const p = await tx.payout.findUniqueOrThrow({ where: { id: payoutId } });
    const existing = await tx.tdsEntry.findUnique({ where: { payoutId } });
    if (existing && existing.status !== 'reversed') return p;
    const now = new Date();
    const fy = financialYear(now);
    const rule = await this.fees.tds();
    const pan = await this.panState(p.creatorId);
    const commissionPaise = p.commissionPaise;
    const fyAgg = await this.fyToDate(tx, p.creatorId, fy);
    const b = payoutBreakdown(p.grossPaise, p.commissionBps, rule, pan.state, fyAgg, { minPaise: commissionPaise, maxPaise: commissionPaise });
    const base = p.grossPaise - commissionPaise;
    if (existing) {
      await tx.tdsEntry.update({
        where: { payoutId },
        data: { status: 'deducted', financialYear: fy, quarter: fyQuarter(now), section: rule.section, rateBps: b.tdsBps, basePaise: base, tdsPaise: b.tdsPaise, panState: pan.state, panHash: pan.panHash },
      });
    } else {
      await tx.tdsEntry.create({
        data: { payoutId, creatorId: p.creatorId, panHash: pan.panHash, panState: pan.state, financialYear: fy, quarter: fyQuarter(now), section: rule.section, rateBps: b.tdsBps, basePaise: base, tdsPaise: b.tdsPaise },
      });
    }
    return tx.payout.update({ where: { id: payoutId }, data: { tdsSection: rule.section, tdsBps: b.tdsBps, tdsPaise: b.tdsPaise, netPaise: base - b.tdsPaise, financialYear: fy } });
  }

  private async failPayout(payoutId: string, reason: string): Promise<void> {
    const p = await this.prisma.payout.findUnique({ where: { id: payoutId } });
    if (!p || !canTransitionPayout(p.status, 'failed', false)) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.payout.update({ where: { id: payoutId }, data: { status: 'failed', failureReason: reason.slice(0, 500) } });
      await tx.tdsEntry.updateMany({ where: { payoutId, status: 'deducted' }, data: { status: 'reversed' } });
    });
    await this.notifier.creator(p.creatorId, { type: 'payout', title: 'Payout failed', body: `Your payout for ${p.campaignTitle} could not be processed. Our team will retry; please check your bank details.`, deepLink: '/payouts' });
  }

  async applyTransfer(payoutId: string, result: TransferResult, provider?: string): Promise<boolean> {
    const p = await this.prisma.payout.findUnique({ where: { id: payoutId } });
    if (!p) return false;
    const to: PayoutState = result.status;
    if (!canTransitionPayout(p.status, to, true)) return false;
    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.payout.updateMany({
        where: { id: payoutId, status: p.status },
        data: {
          status: to,
          ...(provider && !p.provider ? { provider: provider as PaymentProviderKey } : {}),
          ...(result.providerPayoutId && !p.providerPayoutId ? { providerPayoutId: result.providerPayoutId } : {}),
          ...(result.utr ? { utr: result.utr } : {}),
          ...(to === 'paid' ? { paidAt: new Date(), failureReason: null } : {}),
          ...(to === 'failed' || to === 'reversed' ? { failureReason: (result.failureReason ?? to).slice(0, 500) } : {}),
        },
      });
      if (res.count && (to === 'failed' || to === 'reversed')) {
        await tx.tdsEntry.updateMany({ where: { payoutId, status: 'deducted' }, data: { status: 'reversed' } });
      }
      return res.count > 0;
    });
    if (!updated) return false;
    if (to === 'paid') {
      await this.notifier.creator(p.creatorId, {
        type: 'payout',
        title: 'Payout sent',
        body: `${formatInr(p.netPaise)} for ${p.campaignTitle} has been paid${result.utr ? ` (UTR ${result.utr})` : ''}`,
        deepLink: '/payouts',
        channels: ['push', 'email'],
      });
    } else if (to === 'failed' || to === 'reversed') {
      await this.notifier.creator(p.creatorId, {
        type: 'payout',
        title: to === 'reversed' ? 'Payout reversed' : 'Payout failed',
        body: `Your payout for ${p.campaignTitle} was ${to}. We will retry after checking your bank details.`,
        deepLink: '/payouts',
        channels: ['push', 'email'],
      });
    }
    return true;
  }

  async handleProviderUpdate(provider: PaymentProviderKey, ref: { providerPayoutId?: string; payoutId?: string; transferIdempotencyKey?: string }, result: TransferResult): Promise<boolean> {
    let payout = ref.providerPayoutId ? await this.prisma.payout.findUnique({ where: { provider_providerPayoutId: { provider, providerPayoutId: ref.providerPayoutId } } }) : null;
    if (!payout && ref.payoutId && /^[0-9a-f-]{36}$/i.test(ref.payoutId)) payout = await this.prisma.payout.findUnique({ where: { id: ref.payoutId } });
    if (!payout && ref.transferIdempotencyKey) payout = await this.prisma.payout.findFirst({ where: { idempotencyKey: ref.transferIdempotencyKey } });
    if (!payout) return false;
    if (payout.provider && payout.provider !== provider) return false;
    return this.applyTransfer(payout.id, result, provider);
  }

  async retry(payoutId: string, actorId: string, ip?: string) {
    const p = await this.prisma.payout.findUnique({ where: { id: payoutId } });
    if (!p) throw new AppError('PAYOUT_NOT_FOUND', 'Payout not found', 404);
    if (!canTransitionPayout(p.status, 'queued', false) || (p.status !== 'failed' && p.status !== 'reversed')) {
      throw new AppError('PAYOUT_NOT_RETRYABLE', `Payout is ${p.status}`, 409);
    }
    const updated = await this.prisma.payout.update({
      where: { id: payoutId },
      data: { status: 'queued', provider: null, providerPayoutId: null, idempotencyKey: randomUUID(), batchId: null, failureReason: null, utr: null },
    });
    await this.audit.record({ actorId, action: 'payout.retry', entityType: 'payout', entityId: payoutId, before: { status: p.status, providerPayoutId: p.providerPayoutId }, after: { status: 'queued' }, ip });
    return toPayoutDto(updated);
  }

  async releaseHolds(creatorId: string): Promise<number> {
    const readiness = await this.payoutReadiness(creatorId);
    if (!readiness.ready) {
      await this.prisma.payout.updateMany({ where: { creatorId, status: 'on_hold' }, data: { holdReason: readiness.holdReason } });
      return 0;
    }
    const res = await this.prisma.payout.updateMany({ where: { creatorId, status: 'on_hold' }, data: { status: 'queued', holdReason: null } });
    if (res.count) {
      await this.notifier.creator(creatorId, { type: 'payout', title: 'Payouts unlocked', body: `${res.count} payout${res.count > 1 ? 's are' : ' is'} now scheduled`, deepLink: '/payouts' });
    }
    return res.count;
  }

  private async releaseHoldsForReadyCreators(): Promise<void> {
    const held = await this.prisma.payout.findMany({ where: { status: 'on_hold' }, distinct: ['creatorId'], select: { creatorId: true }, take: 500 });
    for (const h of held) await this.releaseHolds(h.creatorId);
  }

  async runPayoutCycle(): Promise<{ batchId?: string; count: number }> {
    const batch = await this.createBatch({ dueBefore: new Date().toISOString(), note: 'Automatic payout cycle' }, null, 'auto_cycle');
    return { batchId: batch?.id, count: batch?.count ?? 0 };
  }

  async reconcile(): Promise<{ checked: number; updated: number }> {
    const stale = await this.prisma.payout.findMany({
      where: { status: { in: ['processing', 'queued'] }, provider: { not: null }, providerPayoutId: { not: null }, updatedAt: { lte: new Date(Date.now() - 30 * 60_000) } },
      take: 200,
      orderBy: { updatedAt: 'asc' },
    });
    let updated = 0;
    for (const p of stale) {
      try {
        const r = await this.router.payouts(p.provider!).getTransfer({ payoutId: p.id, providerPayoutId: p.providerPayoutId }, (p.mode ?? 'test') as ProviderMode);
        if (r && (await this.applyTransfer(p.id, r, p.provider!))) updated++;
      } catch (err) {
        this.log.warn(`payout reconcile ${p.id} failed: ${(err as Error).message}`);
      }
    }
    return { checked: stale.length, updated };
  }

  async createAdjustment(
    tx: Tx,
    input: { creatorId: string; discrepancyId: string; campaignId: string | null; campaignTitle: string; grossPaise: bigint },
  ) {
    const rule = await this.fees.tds();
    const fy = financialYear();
    const pan = await this.panState(input.creatorId);
    const b = payoutBreakdown(input.grossPaise, 0, rule, pan.state, await this.fyToDate(tx, input.creatorId, fy));
    const readiness = await this.payoutReadiness(input.creatorId);
    return tx.payout.create({
      data: {
        kind: 'adjustment',
        creatorId: input.creatorId,
        campaignId: input.campaignId,
        campaignTitle: input.campaignTitle,
        discrepancyId: input.discrepancyId,
        grossPaise: input.grossPaise,
        commissionBps: 0,
        commissionPaise: 0n,
        tdsSection: rule.section,
        tdsBps: b.tdsBps,
        tdsPaise: b.tdsPaise,
        netPaise: b.netPaise,
        financialYear: fy,
        status: readiness.ready ? 'queued' : 'on_hold',
        holdReason: readiness.holdReason ?? null,
        expectedAt: new Date(),
      },
    });
  }
}
