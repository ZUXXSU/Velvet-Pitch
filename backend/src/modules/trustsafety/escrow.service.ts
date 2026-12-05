import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { formatInr } from '@velvet/shared/money';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AuditService } from '../core/audit/audit.service.js';
import { NotificationService } from '../core/notifications/notification.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { requireBrand, requireCreator } from '../marketplace/access.js';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money/money.config.js';
import { financialYear, payoutBreakdown } from '../money/domain/money-math.js';
import { FeeRulesService } from '../money/fee-rules/fee-rules.service.js';
import { ProviderRouter } from '../money/integrations/provider-router.js';
import { PaymentsService, type CheckoutPayload } from '../money/payments/payments.service.js';
import { PayoutsService } from '../money/payouts/payouts.service.js';
import type { PaymentProviderKey } from '../money/providers/provider.types.js';
import type { Tx } from '../money/shared/tx.js';
import type { EscrowDisputeBody, EscrowFundBody, EscrowResolveBody, EscrowVerifyBody } from './trustsafety.schemas.js';

export const ESCROW_QUEUE = 'payouts' as const;
export const ESCROW_JOB = 'trustsafety.escrow';

const PAYER_ROLES = ['owner', 'finance'] as const;
const DAY = 86_400_000;
const HIRED_STATUSES = new Set(['content_submitted', 'live', 'completed']);

const LABELS: Record<string, string> = {
  created: 'Escrow created',
  funding_started: 'Checkout started',
  funded: 'Funds held in escrow',
  content_approved: 'Content approved',
  auto_release_scheduled: 'Auto-release scheduled',
  released: 'Released to creator',
  refunded: 'Refunded to brand',
  split: 'Split between brand and creator',
  disputed: 'Dispute raised',
  dispute_resolved: 'Dispute resolved',
  refund_failed: 'Refund attempt failed',
};

type Hold = NonNullable<Awaited<ReturnType<PrismaService['escrowHold']['findUnique']>>>;

@Injectable()
export class EscrowService {
  private readonly log = new Logger(EscrowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly payments: PaymentsService,
    private readonly payouts: PayoutsService,
    private readonly fees: FeeRulesService,
    private readonly router: ProviderRouter,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  private autoReleaseDays(): number {
    const v = Number(process.env.ESCROW_AUTO_RELEASE_DAYS ?? 7);
    return Number.isFinite(v) && v > 0 ? v : 7;
  }

  private async event(tx: Tx, escrowId: string, kind: string, actor: { type: string; id?: string | null }, extra: { note?: string; amountPaise?: bigint; key?: string } = {}) {
    if (extra.key) {
      const dup = await tx.escrowEvent.findUnique({ where: { idempotencyKey: extra.key } });
      if (dup) return dup;
    }
    return tx.escrowEvent.create({ data: { escrowId, kind, actorType: actor.type, actorId: actor.id ?? null, note: extra.note ?? null, amountPaise: extra.amountPaise ?? null, idempotencyKey: extra.key ?? null } });
  }

  private async lock(tx: Tx, id: string): Promise<Hold> {
    await tx.$queryRaw`SELECT id FROM escrow_holds WHERE id = ${id}::uuid FOR UPDATE`;
    const h = await tx.escrowHold.findUnique({ where: { id } });
    if (!h) throw new AppError('ESCROW_NOT_FOUND', 'Escrow not found', 404);
    return h;
  }

  private async notifyCreator(creatorId: string, title: string, body: string, id: string) {
    try {
      const c = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { userId: true } });
      if (c) await this.notifications.notify(c.userId, { type: 'payout', title, body, deepLink: `/creator/payments/protection/detail?id=${id}`, channels: ['push'] });
    } catch (err) {
      this.log.warn(`escrow creator notify failed: ${(err as Error).message}`);
    }
  }

  private async notifyBrand(brandId: string, title: string, body: string, id: string) {
    try {
      const members = await this.prisma.brandMember.findMany({ where: { brandId, removedAt: null, role: { in: ['owner', 'finance', 'campaign_manager'] } }, select: { userId: true } });
      await this.notifications.notifyMany(members.map((m) => m.userId), { type: 'invoice', title, body, deepLink: `/payments/protection/detail?id=${id}`, channels: ['push'] });
    } catch (err) {
      this.log.warn(`escrow brand notify failed: ${(err as Error).message}`);
    }
  }

  async toDto(id: string) {
    const h = await this.prisma.escrowHold.findUnique({
      where: { id },
      include: { events: { orderBy: { createdAt: 'asc' } }, disputes: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!h) throw new AppError('ESCROW_NOT_FOUND', 'Escrow not found', 404);
    const [campaign, creator, brand] = await Promise.all([
      this.prisma.campaign.findUnique({ where: { id: h.campaignId }, select: { title: true } }),
      this.prisma.creator.findUnique({ where: { id: h.creatorId }, select: { name: true, handle: true, avatarUrl: true } }),
      this.prisma.brand.findUnique({ where: { id: h.brandId }, select: { name: true, logoUrl: true } }),
    ]);
    const d = h.disputes[0];
    return {
      id: h.id,
      applicationId: h.applicationId,
      campaignId: h.campaignId,
      campaignTitle: campaign?.title ?? '',
      creatorId: h.creatorId,
      creatorName: creator?.name ?? '',
      creatorHandle: creator?.handle ?? null,
      creatorAvatarUrl: creator?.avatarUrl ?? null,
      brandName: brand?.name ?? '',
      brandLogoUrl: brand?.logoUrl ?? null,
      amountPaise: Number(h.amountPaise),
      releasedPaise: Number(h.releasedPaise),
      refundedPaise: Number(h.refundedPaise),
      status: h.status,
      fundedAt: h.fundedAt?.toISOString() ?? null,
      approvedAt: h.approvedAt?.toISOString() ?? null,
      autoReleaseAt: h.autoReleaseAt?.toISOString() ?? null,
      releasedAt: h.releasedAt?.toISOString() ?? null,
      payoutId: h.payoutId,
      createdAt: h.createdAt.toISOString(),
      dispute: d
        ? { id: d.id, raisedBy: d.raisedBy, reason: d.reason, details: d.details, status: d.status, resolution: d.resolution, creatorSharePaise: d.creatorSharePaise !== null ? Number(d.creatorSharePaise) : null, note: d.note, createdAt: d.createdAt.toISOString(), resolvedAt: d.resolvedAt?.toISOString() ?? null }
        : null,
      timeline: h.events.map((e) => ({ kind: e.kind, label: LABELS[e.kind] ?? e.kind, actorType: e.actorType, note: e.note, amountPaise: e.amountPaise !== null ? Number(e.amountPaise) : null, at: e.createdAt.toISOString() })),
    };
  }

  private async customer(brandId: string, userId: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id: brandId }, select: { id: true, name: true, legalName: true, billingEmail: true, gstin: true } });
    if (!brand) throw new AppError('BRAND_NOT_FOUND', 'Brand not found', 404);
    const m = await this.prisma.brandMember.findFirst({ where: { brandId, userId, removedAt: null }, select: { user: { select: { email: true, phone: true } } } });
    return { id: brand.id, name: brand.legalName ?? brand.name, email: brand.billingEmail ?? m?.user.email ?? null, phone: m?.user.phone ?? null, gstin: brand.gstin };
  }

  private checkout(provider: PaymentProviderKey, providerOrderId: string, sessionId: string | null, amount: bigint, holdId: string, mode: ProviderMode, title: string, customer: { name: string; email?: string | null; phone?: string | null }): CheckoutPayload {
    const base: CheckoutPayload = { provider, orderId: providerOrderId, amountPaise: Number(amount), currency: 'INR', invoiceId: holdId, invoiceNumber: `ESCROW-${holdId.slice(-8).toUpperCase()}`, mode };
    if (provider === 'razorpay') {
      const keyId = this.cfg.razorpay.keyId;
      if (!keyId) throw new AppError('PROVIDER_NOT_CONFIGURED', 'Razorpay is not configured', 503);
      return { ...base, razorpay: { keyId, orderId: providerOrderId, name: this.cfg.supplier.legalName, description: `Escrow: ${title}`, prefill: { name: customer.name, email: customer.email ?? undefined, contact: customer.phone ?? undefined } }, razorpayOrderId: providerOrderId, keyId };
    }
    if (!sessionId) throw new AppError('PROVIDER_ERROR', 'Cashfree session missing', 502);
    return { ...base, cashfree: { paymentSessionId: sessionId, mode: mode === 'live' ? 'production' : 'sandbox' } };
  }

  async fund(user: AuthUser, applicationId: string, body: EscrowFundBody) {
    const actor = requireBrand(user, PAYER_ROLES);
    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, campaign: { brandId: actor.brandId } },
      select: { id: true, status: true, creatorId: true, boardCard: { select: { hiredAt: true } }, creator: { select: { ratePaise: true } }, campaign: { select: { id: true, title: true, budgetPaise: true, slots: true, type: true } } },
    });
    if (!app) throw new AppError('APPLICATION_NOT_FOUND', 'Application not found', 404);
    if (!app.boardCard?.hiredAt && !HIRED_STATUSES.has(app.status)) throw new AppError('NOT_HIRED', 'Hire the creator before funding escrow', 409);
    const existing = await this.prisma.escrowHold.findUnique({ where: { applicationId } });
    if (existing && existing.status !== 'awaiting_funding') throw new AppError('ESCROW_ALREADY_FUNDED', 'Escrow is already funded', 409);
    const amount = existing?.amountPaise ?? (body.amountPaise !== undefined ? BigInt(body.amountPaise) : (app.creator.ratePaise ?? (app.campaign.budgetPaise && app.campaign.slots > 0 ? app.campaign.budgetPaise / BigInt(app.campaign.slots) : null)));
    if (!amount || amount < 100n) throw new AppError('ESCROW_AMOUNT_REQUIRED', 'Enter the deliverable amount to fund', 422);
    const customer = await this.customer(actor.brandId, user.userId);
    const routes = await this.router.for('brand_checkout');
    if (existing?.paymentOrderId) {
      const order = await this.prisma.paymentOrder.findUnique({ where: { id: existing.paymentOrderId } });
      if (order && order.status === 'paid') {
        await this.sync(existing.id);
        throw new AppError('ESCROW_ALREADY_FUNDED', 'Escrow is already funded', 409);
      }
      if (order && (order.status === 'created' || order.status === 'attempted') && order.provider === routes[0]!.provider && Date.now() - order.createdAt.getTime() < 30 * 60_000) {
        return { escrow: await this.toDto(existing.id), checkout: this.checkout(order.provider as PaymentProviderKey, order.providerOrderId, order.paymentSessionId, order.amountPaise, existing.id, order.mode as ProviderMode, app.campaign.title, customer) };
      }
    }
    const hold =
      existing ??
      (await this.prisma.$transaction(async (tx) => {
        const dup = await tx.escrowHold.findUnique({ where: { idempotencyKey: body.idempotencyKey } });
        if (dup) return dup;
        const h = await tx.escrowHold.create({ data: { applicationId, campaignId: app.campaign.id, brandId: actor.brandId, creatorId: app.creatorId, amountPaise: amount, idempotencyKey: body.idempotencyKey, createdById: user.userId } });
        await this.event(tx, h.id, 'created', { type: 'brand', id: user.userId }, { amountPaise: amount });
        return h;
      }));
    if (hold.applicationId !== applicationId) throw new AppError('IDEMPOTENCY_CONFLICT', 'Idempotency key was used for another application', 409);
    const orderRef = `hce_${randomUUID().replace(/-/g, '')}`;
    const notifyUrl = this.cfg.publicApiUrl ? `${this.cfg.publicApiUrl.replace(/\/$/, '')}/v1/webhooks/cashfree` : undefined;
    const returnUrl = this.cfg.publicWebUrl ? `${this.cfg.publicWebUrl.replace(/\/$/, '')}/payments/protection/detail/?id=${hold.id}` : undefined;
    const { result, route } = await this.router.run('brand_checkout', (r) =>
      this.router.gateway(r.provider).createOrder({ orderRef, amountPaise: amount, receipt: `ESCROW-${hold.id.slice(-8).toUpperCase()}`, notes: { escrowId: hold.id, applicationId, brandId: actor.brandId }, customer, returnUrl, notifyUrl }, r.mode),
    );
    const order = await this.prisma.$transaction(async (tx) => {
      const locked = await this.lock(tx, hold.id);
      if (locked.status !== 'awaiting_funding') throw new AppError('ESCROW_ALREADY_FUNDED', 'Escrow is already funded', 409);
      const o = await tx.paymentOrder.create({
        data: { brandId: actor.brandId, provider: route.provider as PaymentProviderKey, kind: 'escrow', providerOrderId: result.providerOrderId, paymentSessionId: result.paymentSessionId ?? null, amountPaise: amount, currency: 'INR', status: 'created', mode: route.mode, receipt: `ESCROW-${hold.id.slice(-8).toUpperCase()}`, notes: { escrowId: hold.id, applicationId }, idempotencyKey: orderRef, createdById: user.userId },
      });
      await tx.escrowHold.update({ where: { id: hold.id }, data: { paymentOrderId: o.id } });
      await this.event(tx, hold.id, 'funding_started', { type: 'brand', id: user.userId }, { amountPaise: amount });
      return o;
    });
    await this.audit.record({ actorId: user.userId, action: 'escrow.funding_started', entityType: 'escrow_hold', entityId: hold.id, after: { amountPaise: amount.toString(), paymentOrderId: order.id, provider: order.provider } });
    return { escrow: await this.toDto(hold.id), checkout: this.checkout(order.provider as PaymentProviderKey, order.providerOrderId, order.paymentSessionId, amount, hold.id, route.mode, app.campaign.title, customer) };
  }

  async verify(user: AuthUser, id: string, body: EscrowVerifyBody) {
    const actor = requireBrand(user);
    const hold = await this.prisma.escrowHold.findFirst({ where: { id, brandId: actor.brandId } });
    if (!hold) throw new AppError('ESCROW_NOT_FOUND', 'Escrow not found', 404);
    await this.payments.verify(user, { orderId: body.orderId, paymentId: body.paymentId, signature: body.signature } as Parameters<PaymentsService['verify']>[1]);
    await this.sync(hold.id);
    return this.toDto(hold.id);
  }

  async sync(id: string): Promise<void> {
    const hold = await this.prisma.escrowHold.findUnique({ where: { id } });
    if (!hold) return;
    if (hold.status === 'awaiting_funding' && hold.paymentOrderId) {
      const order = await this.prisma.paymentOrder.findUnique({ where: { id: hold.paymentOrderId } });
      if (order?.status === 'paid') await this.markFunded(hold.id, order.paidAt ?? new Date());
      return;
    }
    if (hold.status !== 'funded') return;
    const app = await this.prisma.application.findUnique({ where: { id: hold.applicationId }, select: { status: true, updatedAt: true, drafts: { where: { status: 'approved' }, orderBy: { decidedAt: 'desc' }, take: 1, select: { decidedAt: true } } } });
    const approved = app?.drafts[0];
    if (approved) {
      await this.prisma.$transaction(async (tx) => {
        const h = await this.lock(tx, hold.id);
        if (h.approvedAt) return;
        await tx.escrowHold.update({ where: { id: h.id }, data: { approvedAt: approved.decidedAt ?? new Date() } });
        await this.event(tx, h.id, 'content_approved', { type: 'brand' }, { key: `approved:${h.id}` });
      });
      await this.release(hold.id, { type: 'system', id: null }, 'Released on content approval', `release:${hold.id}`);
      return;
    }
    if (!hold.autoReleaseAt && app && HIRED_STATUSES.has(app.status)) {
      const at = new Date(Date.now() + this.autoReleaseDays() * DAY);
      await this.prisma.$transaction(async (tx) => {
        const h = await this.lock(tx, hold.id);
        if (h.autoReleaseAt) return;
        await tx.escrowHold.update({ where: { id: h.id }, data: { autoReleaseAt: at } });
        await this.event(tx, h.id, 'auto_release_scheduled', { type: 'system' }, { note: at.toISOString().slice(0, 10), key: `autosched:${h.id}` });
      });
      return;
    }
    if (hold.autoReleaseAt && hold.autoReleaseAt.getTime() <= Date.now()) {
      await this.release(hold.id, { type: 'system', id: null }, 'Auto-released: no dispute raised in time', `release:${hold.id}`);
    }
  }

  private async markFunded(id: string, at: Date) {
    const changed = await this.prisma.$transaction(async (tx) => {
      const h = await this.lock(tx, id);
      if (h.status !== 'awaiting_funding') return null;
      await tx.escrowHold.update({ where: { id }, data: { status: 'funded', fundedAt: at } });
      await this.event(tx, id, 'funded', { type: 'system' }, { amountPaise: h.amountPaise, key: `funded:${id}` });
      return h;
    });
    if (!changed) return;
    await this.audit.record({ actorId: null, actorType: 'system', action: 'escrow.funded', entityType: 'escrow_hold', entityId: id, after: { amountPaise: changed.amountPaise.toString() } });
    await this.notifyCreator(changed.creatorId, 'Payment protected', `${formatInr(changed.amountPaise)} is held in escrow for your deliverable`, id);
    await this.notifyBrand(changed.brandId, 'Escrow funded', `${formatInr(changed.amountPaise)} is held safely until content is approved`, id);
  }

  private async createPayout(tx: Tx, hold: Hold, grossPaise: bigint) {
    const existing = await tx.payout.findUnique({ where: { applicationId: hold.applicationId } });
    if (existing) return existing;
    const campaign = await tx.campaign.findUnique({ where: { id: hold.campaignId }, select: { title: true } });
    const rule = await this.fees.creatorCommissionRule(hold.brandId);
    const tds = await this.fees.tds();
    const fy = financialYear();
    const pan = await this.payouts.panState(hold.creatorId);
    const agg = await tx.tdsEntry.aggregate({ where: { creatorId: hold.creatorId, financialYear: fy, status: { not: 'reversed' } }, _sum: { basePaise: true, tdsPaise: true } });
    const b = payoutBreakdown(grossPaise, rule.bps, tds, pan.state, { basePaise: agg._sum.basePaise ?? 0n, tdsPaise: agg._sum.tdsPaise ?? 0n }, rule);
    const ready = await this.payouts.payoutReadiness(hold.creatorId);
    return tx.payout.create({
      data: {
        kind: 'campaign',
        creatorId: hold.creatorId,
        applicationId: hold.applicationId,
        campaignId: hold.campaignId,
        campaignTitle: campaign?.title ?? 'Campaign',
        grossPaise: b.grossPaise,
        commissionBps: rule.bps,
        commissionPaise: b.commissionPaise,
        tdsSection: tds.section,
        tdsBps: b.tdsBps,
        tdsPaise: b.tdsPaise,
        netPaise: b.netPaise,
        financialYear: fy,
        status: ready.ready ? 'queued' : 'on_hold',
        holdReason: ready.holdReason ?? null,
        expectedAt: new Date(),
        idempotencyKey: `escrow:${hold.id}`,
      },
    });
  }

  async release(id: string, actor: { type: string; id: string | null }, note: string, key: string) {
    const out = await this.prisma.$transaction(async (tx) => {
      const h = await this.lock(tx, id);
      if (h.status !== 'funded') return null;
      const open = await tx.escrowDispute.count({ where: { escrowId: id, status: 'open' } });
      if (open > 0) throw new AppError('ESCROW_DISPUTED', 'Escrow has an open dispute', 409);
      const remaining = h.amountPaise - h.releasedPaise - h.refundedPaise;
      const payout = await this.createPayout(tx, h, remaining);
      await tx.escrowHold.update({ where: { id }, data: { status: 'released', releasedPaise: h.releasedPaise + remaining, releasedAt: new Date(), payoutId: payout.id } });
      await this.event(tx, id, 'released', actor, { note, amountPaise: remaining, key });
      return { h, remaining, payout };
    });
    if (!out) return this.toDto(id);
    await this.audit.record({ actorId: actor.id, actorType: actor.id ? undefined : 'system', action: 'escrow.released', entityType: 'escrow_hold', entityId: id, after: { amountPaise: out.remaining.toString(), payoutId: out.payout.id } });
    await this.notifyCreator(out.h.creatorId, 'Escrow released', `${formatInr(out.remaining)} was released and your payout is scheduled`, id);
    return this.toDto(id);
  }

  async brandRelease(user: AuthUser, id: string) {
    const actor = requireBrand(user, ['owner', 'finance', 'campaign_manager']);
    const h = await this.prisma.escrowHold.findFirst({ where: { id, brandId: actor.brandId } });
    if (!h) throw new AppError('ESCROW_NOT_FOUND', 'Escrow not found', 404);
    if (h.status !== 'funded') throw new AppError('ESCROW_NOT_FUNDED', `Escrow is ${h.status}`, 409);
    return this.release(id, { type: 'brand', id: user.userId }, 'Released by brand', `release:${id}`);
  }

  async dispute(user: AuthUser, id: string, body: EscrowDisputeBody) {
    const side = user.kind === 'creator' ? 'creator' : 'brand';
    const where = side === 'creator' ? { id, creatorId: requireCreator(user) } : { id, brandId: requireBrand(user).brandId };
    const h = await this.prisma.escrowHold.findFirst({ where });
    if (!h) throw new AppError('ESCROW_NOT_FOUND', 'Escrow not found', 404);
    await this.prisma.$transaction(async (tx) => {
      const l = await this.lock(tx, id);
      if (l.status !== 'funded') throw new AppError('ESCROW_NOT_DISPUTABLE', `Escrow is ${l.status}`, 409);
      await tx.escrowDispute.create({ data: { escrowId: id, raisedBy: side, raisedById: user.userId, reason: body.reason, details: body.details ?? null } });
      await tx.escrowHold.update({ where: { id }, data: { status: 'disputed' } });
      await this.event(tx, id, 'disputed', { type: side, id: user.userId }, { note: body.reason });
    });
    await this.audit.record({ actorId: user.userId, action: 'escrow.disputed', entityType: 'escrow_hold', entityId: id, after: { side, reason: body.reason } });
    if (side === 'creator') await this.notifyBrand(h.brandId, 'Escrow dispute raised', 'The creator raised a dispute. Our team will review it.', id);
    else await this.notifyCreator(h.creatorId, 'Escrow dispute raised', 'The brand raised a dispute. Our team will review it.', id);
    return this.toDto(id);
  }

  async resolve(adminId: string, id: string, body: EscrowResolveBody) {
    const pre = await this.prisma.$transaction(async (tx) => {
      const h = await this.lock(tx, id);
      if (h.status !== 'disputed') throw new AppError('ESCROW_NOT_DISPUTED', `Escrow is ${h.status}`, 409);
      const total = h.amountPaise - h.releasedPaise - h.refundedPaise;
      const creatorShare = body.resolution === 'release' ? total : body.resolution === 'refund' ? 0n : BigInt(body.creatorSharePaise ?? -1);
      if (creatorShare < 0n || creatorShare > total) throw new AppError('INVALID_SPLIT', 'Creator share must be between 0 and the held amount', 422);
      if (body.resolution === 'split' && (creatorShare === 0n || creatorShare === total)) throw new AppError('INVALID_SPLIT', 'Use release or refund for a full amount', 422);
      await tx.escrowHold.update({ where: { id }, data: { status: 'resolving' } });
      return { h, total, creatorShare, refund: total - creatorShare };
    });
    const refundRef = `hcer_${id.replace(/-/g, '').slice(0, 24)}`;
    if (pre.refund > 0n) {
      try {
        const order = pre.h.paymentOrderId ? await this.prisma.paymentOrder.findUnique({ where: { id: pre.h.paymentOrderId } }) : null;
        if (!order || order.status !== 'paid') throw new AppError('NO_REFUNDABLE_PAYMENT', 'Escrow payment is not captured', 422);
        await this.router.gateway(order.provider).refund({ providerOrderId: order.providerOrderId, providerPaymentId: order.providerPaymentId ?? undefined, amountPaise: pre.refund, refundRef, note: 'Velvet Pitch escrow refund' }, order.mode as ProviderMode);
      } catch (err) {
        await this.prisma.$transaction(async (tx) => {
          await tx.escrowHold.update({ where: { id }, data: { status: 'disputed' } });
          await this.event(tx, id, 'refund_failed', { type: 'admin', id: adminId }, { note: (err as Error).message.slice(0, 200), amountPaise: pre.refund });
        });
        await this.audit.record({ actorId: adminId, action: 'escrow.refund_failed', entityType: 'escrow_hold', entityId: id, after: { error: (err as Error).message.slice(0, 200) } });
        throw err instanceof AppError ? err : this.router.toAppError(err);
      }
    }
    const status = pre.creatorShare === 0n ? 'refunded' : pre.refund === 0n ? 'released' : 'split';
    await this.prisma.$transaction(async (tx) => {
      const h = await this.lock(tx, id);
      const payout = pre.creatorShare > 0n ? await this.createPayout(tx, h, pre.creatorShare) : null;
      await tx.escrowHold.update({
        where: { id },
        data: { status, releasedPaise: h.releasedPaise + pre.creatorShare, refundedPaise: h.refundedPaise + pre.refund, releasedAt: new Date(), payoutId: payout?.id ?? h.payoutId, refundRef: pre.refund > 0n ? refundRef : h.refundRef },
      });
      if (pre.refund === pre.total && h.paymentOrderId) await tx.paymentOrder.updateMany({ where: { id: h.paymentOrderId, status: 'paid' }, data: { status: 'refunded' } });
      await tx.escrowDispute.updateMany({ where: { escrowId: id, status: 'open' }, data: { status: 'resolved', resolution: body.resolution, creatorSharePaise: pre.creatorShare, note: body.note, resolvedById: adminId, resolvedAt: new Date() } });
      await this.event(tx, id, 'dispute_resolved', { type: 'admin', id: adminId }, { note: body.note });
      if (pre.creatorShare > 0n) await this.event(tx, id, status === 'split' ? 'split' : 'released', { type: 'admin', id: adminId }, { amountPaise: pre.creatorShare });
      if (pre.refund > 0n) await this.event(tx, id, 'refunded', { type: 'admin', id: adminId }, { amountPaise: pre.refund });
    });
    await this.audit.record({ actorId: adminId, action: 'escrow.resolved', entityType: 'escrow_hold', entityId: id, after: { resolution: body.resolution, creatorSharePaise: pre.creatorShare.toString(), refundPaise: pre.refund.toString() } });
    await this.notifyCreator(pre.h.creatorId, 'Escrow dispute resolved', pre.creatorShare > 0n ? `${formatInr(pre.creatorShare)} released to you` : 'The escrow was refunded to the brand', id);
    await this.notifyBrand(pre.h.brandId, 'Escrow dispute resolved', pre.refund > 0n ? `${formatInr(pre.refund)} is being refunded` : 'The escrow was released to the creator', id);
    return this.toDto(id);
  }

  private async list(where: Record<string, unknown>, take = 100) {
    const rows = await this.prisma.escrowHold.findMany({ where, orderBy: { createdAt: 'desc' }, take, select: { id: true } });
    return { data: await Promise.all(rows.map((r) => this.toDto(r.id))) };
  }

  brandList(user: AuthUser, campaignId?: string) {
    const { brandId } = requireBrand(user);
    return this.list({ brandId, ...(campaignId ? { campaignId } : {}) });
  }

  async brandGet(user: AuthUser, id: string) {
    const { brandId } = requireBrand(user);
    const h = await this.prisma.escrowHold.findFirst({ where: { id, brandId }, select: { id: true } });
    if (!h) throw new AppError('ESCROW_NOT_FOUND', 'Escrow not found', 404);
    await this.sync(id);
    return this.toDto(id);
  }

  async brandForApplication(user: AuthUser, applicationId: string) {
    const { brandId } = requireBrand(user);
    const h = await this.prisma.escrowHold.findFirst({ where: { applicationId, brandId }, select: { id: true } });
    if (!h) return { escrow: null };
    await this.sync(h.id);
    return { escrow: await this.toDto(h.id) };
  }

  creatorList(user: AuthUser) {
    return this.list({ creatorId: requireCreator(user) });
  }

  async creatorGet(user: AuthUser, id: string) {
    const h = await this.prisma.escrowHold.findFirst({ where: { id, creatorId: requireCreator(user) }, select: { id: true } });
    if (!h) throw new AppError('ESCROW_NOT_FOUND', 'Escrow not found', 404);
    return this.toDto(id);
  }

  async protection(campaignId: string) {
    const [total, funded] = await Promise.all([
      this.prisma.escrowHold.count({ where: { campaignId, status: { not: 'cancelled' } } }),
      this.prisma.escrowHold.count({ where: { campaignId, status: { in: ['funded', 'disputed', 'released', 'split', 'resolving'] } } }),
    ]);
    return { protected: funded > 0, funded, total };
  }

  async adminList(q: { status?: string; page: number; pageSize: number }) {
    const where = q.status ? { status: q.status } : {};
    const [rows, total] = await Promise.all([
      this.prisma.escrowHold.findMany({ where, orderBy: [{ updatedAt: 'desc' }], skip: (q.page - 1) * q.pageSize, take: q.pageSize, select: { id: true } }),
      this.prisma.escrowHold.count({ where }),
    ]);
    return { data: await Promise.all(rows.map((r) => this.toDto(r.id))), meta: { page: q.page, pageSize: q.pageSize, total } };
  }

  async runAll(): Promise<{ checked: number }> {
    const rows = await this.prisma.escrowHold.findMany({ where: { status: { in: ['awaiting_funding', 'funded'] } }, select: { id: true, status: true, paymentOrderId: true }, take: 1000 });
    for (const r of rows) {
      try {
        if (r.status === 'awaiting_funding' && r.paymentOrderId) {
          const o = await this.prisma.paymentOrder.findUnique({ where: { id: r.paymentOrderId } });
          if (o && (o.status === 'created' || o.status === 'attempted') && Date.now() - o.createdAt.getTime() < 3 * DAY) {
            const res = await this.router.gateway(o.provider).fetchOrder(o.providerOrderId, o.mode as ProviderMode).catch(() => null);
            if (res) await this.payments.applyGatewayResult(o.id, res);
          }
        }
        await this.sync(r.id);
      } catch (err) {
        this.log.warn(`escrow sync ${r.id}: ${(err as Error).message}`);
      }
    }
    return { checked: rows.length };
  }
}
