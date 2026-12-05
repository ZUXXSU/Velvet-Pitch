import { Injectable } from '@nestjs/common';
import { formatInr } from '@velvet/shared/money';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AppError } from '../../../common/errors.js';
import { discrepancyAmounts, num } from '../domain/money-math.js';
import { listResult, pageArgs } from '../dto/mappers.js';
import { DocumentsService } from '../documents/documents.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import { PayoutsService } from '../payouts/payouts.service.js';
import { MoneyNotifier } from '../shared/money-notifier.service.js';

interface DiscrepancyRow {
  id: string;
  applicationId: string | null;
  campaignId: string | null;
  creatorId: string;
  brandId: string | null;
  creatorRatePaise: bigint;
  declaredRatePaise: bigint;
  differencePaise: bigint;
  status: string;
  note: string | null;
  adjustmentPayoutId: string | null;
  raisedById: string | null;
  resolvedById: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class DiscrepancyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payouts: PayoutsService,
    private readonly invoices: InvoicesService,
    private readonly documents: DocumentsService,
    private readonly notifier: MoneyNotifier,
    private readonly audit: AuditService,
  ) {}

  private dto(d: DiscrepancyRow, extra: { creatorName?: string; brandName?: string; campaignTitle?: string; penalty?: { id: string; amountPaise: bigint; status: string; creditNoteId: string | null } } = {}) {
    return {
      id: d.id,
      applicationId: d.applicationId ?? undefined,
      campaignId: d.campaignId ?? undefined,
      campaignTitle: extra.campaignTitle,
      creatorId: d.creatorId,
      creatorName: extra.creatorName,
      brandId: d.brandId ?? undefined,
      brandName: extra.brandName,
      creatorRatePaise: num(d.creatorRatePaise),
      declaredRatePaise: num(d.declaredRatePaise),
      differencePaise: num(d.differencePaise),
      penaltyPaise: num(d.differencePaise * 2n),
      status: d.status,
      note: d.note ?? undefined,
      adjustmentPayoutId: d.adjustmentPayoutId ?? undefined,
      penalty: extra.penalty
        ? { id: extra.penalty.id, amountPaise: num(extra.penalty.amountPaise), status: extra.penalty.status, creditNoteId: extra.penalty.creditNoteId ?? undefined }
        : undefined,
      raisedById: d.raisedById ?? undefined,
      resolvedById: d.resolvedById ?? undefined,
      resolvedAt: d.resolvedAt?.toISOString(),
      createdAt: d.createdAt.toISOString(),
    };
  }

  async list(q: { page?: number; pageSize?: number; status?: 'open' | 'resolved' | 'waived' }) {
    const { page, pageSize, skip, take } = pageArgs(q);
    const where = q.status ? { status: q.status } : {};
    const [rows, total] = await Promise.all([
      this.prisma.discrepancy.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          creator: { select: { name: true } },
          brand: { select: { name: true } },
          campaign: { select: { title: true } },
          penalties: { select: { id: true, amountPaise: true, status: true, creditNoteId: true }, take: 1, orderBy: { createdAt: 'desc' } },
        },
      }),
      this.prisma.discrepancy.count({ where }),
    ]);
    return listResult(
      rows.map((r) => this.dto(r, { creatorName: r.creator.name, brandName: r.brand?.name, campaignTitle: r.campaign?.title, penalty: r.penalties[0] })),
      total,
      page,
      pageSize,
    );
  }

  async create(input: { applicationId: string; note: string; creatorRatePaise?: number; declaredRatePaise?: number }, actorId: string) {
    const app = await this.prisma.application.findUnique({
      where: { id: input.applicationId },
      select: { id: true, creatorId: true, campaign: { select: { id: true, brandId: true, budgetPaise: true, slots: true } }, creator: { select: { ratePaise: true } } },
    });
    if (!app) throw new AppError('APPLICATION_NOT_FOUND', 'Application not found', 404);
    const open = await this.prisma.discrepancy.findFirst({ where: { applicationId: app.id, status: 'open' }, select: { id: true } });
    if (open) throw new AppError('DISCREPANCY_EXISTS', 'An open discrepancy already exists for this application', 409, { discrepancyId: open.id });
    const creatorRate = input.creatorRatePaise !== undefined ? BigInt(input.creatorRatePaise) : (app.creator.ratePaise ?? 0n);
    const declared =
      input.declaredRatePaise !== undefined
        ? BigInt(input.declaredRatePaise)
        : app.campaign.budgetPaise && app.campaign.slots > 0
          ? app.campaign.budgetPaise / BigInt(app.campaign.slots)
          : 0n;
    const d = await this.prisma.discrepancy.create({
      data: {
        applicationId: app.id,
        campaignId: app.campaign.id,
        creatorId: app.creatorId,
        brandId: app.campaign.brandId,
        creatorRatePaise: creatorRate,
        declaredRatePaise: declared,
        differencePaise: declared > creatorRate ? declared - creatorRate : 0n,
        note: input.note,
        raisedById: actorId,
      },
    });
    await this.audit.record({ actorId, action: 'discrepancy.create', entityType: 'discrepancy', entityId: d.id, after: { applicationId: app.id } });
    return this.dto(d);
  }

  async resolve(id: string, input: { creatorRatePaise: number; declaredRatePaise: number; note?: string }, actorId: string, ip?: string) {
    const amounts = discrepancyAmounts(BigInt(input.creatorRatePaise), BigInt(input.declaredRatePaise));
    const result = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ status: string }[]>`SELECT status::text AS status FROM discrepancies WHERE id = ${id}::uuid FOR UPDATE`;
      if (!locked.length) throw new AppError('DISCREPANCY_NOT_FOUND', 'Discrepancy not found', 404);
      if (locked[0]!.status !== 'open') throw new AppError('DISCREPANCY_NOT_OPEN', `Discrepancy is ${locked[0]!.status}`, 409);
      const d = await tx.discrepancy.findUniqueOrThrow({ where: { id }, include: { campaign: { select: { title: true } } } });
      if (!d.brandId) throw new AppError('DISCREPANCY_BRAND_MISSING', 'Discrepancy has no brand to credit', 422);
      const adjustment = await this.payouts.createAdjustment(tx, {
        creatorId: d.creatorId,
        discrepancyId: d.id,
        campaignId: d.campaignId,
        campaignTitle: d.campaign?.title ?? 'Rate adjustment',
        grossPaise: amounts.creatorAdjustmentPaise,
      });
      const penalty = await tx.penalty.create({
        data: { discrepancyId: d.id, brandId: d.brandId, creatorId: d.creatorId, amountPaise: amounts.penaltyPaise, status: 'pending', note: `2 × ${formatInr(amounts.diffPaise)} rate difference` },
      });
      const original = d.campaignId ? await tx.invoice.findFirst({ where: { campaignId: d.campaignId, kind: 'brand', status: { not: 'void' } }, select: { id: true } }) : null;
      const cn = await this.invoices.issueCreditNote(tx, {
        brandId: d.brandId,
        totalPaise: amounts.penaltyPaise,
        reason: `Rate discrepancy penalty (2 × ${formatInr(amounts.diffPaise)}) — ${d.campaign?.title ?? 'campaign'}`,
        invoiceId: original?.id ?? null,
        penaltyId: penalty.id,
        gstInclusive: true,
        createdById: actorId,
      });
      await tx.penalty.update({ where: { id: penalty.id }, data: { creditNoteId: cn.id } });
      const updated = await tx.discrepancy.update({
        where: { id },
        data: {
          status: 'resolved',
          creatorRatePaise: BigInt(input.creatorRatePaise),
          declaredRatePaise: BigInt(input.declaredRatePaise),
          differencePaise: amounts.diffPaise,
          adjustmentPayoutId: adjustment.id,
          resolvedById: actorId,
          resolvedAt: new Date(),
          note: input.note ? `${d.note ?? ''}\n${input.note}`.trim() : d.note,
        },
      });
      return { updated, penalty: { ...penalty, creditNoteId: cn.id }, creditNote: cn, adjustment, title: d.campaign?.title };
    });
    await this.audit.record({
      actorId,
      action: 'discrepancy.resolve',
      entityType: 'discrepancy',
      entityId: id,
      after: {
        diffPaise: amounts.diffPaise.toString(),
        penaltyPaise: amounts.penaltyPaise.toString(),
        adjustmentPayoutId: result.adjustment.id,
        creditNote: result.creditNote.number,
      },
      ip,
    });
    await this.documents.request('credit-note', actorId, { creditNoteId: result.creditNote.id });
    await this.notifier.creator(result.updated.creatorId, {
      type: 'payout',
      title: 'Rate adjustment payout',
      body: `${formatInr(amounts.creatorAdjustmentPaise)} withheld difference for ${result.title ?? 'your campaign'} will be paid to you`,
      deepLink: '/payouts',
    });
    if (result.updated.brandId) {
      await this.notifier.brandFinance(result.updated.brandId, {
        type: 'invoice',
        title: `Credit note ${result.creditNote.number}`,
        body: `${formatInr(amounts.penaltyPaise)} credited to your account for a rate discrepancy`,
        deepLink: '/billing/',
      });
    }
    return this.dto(result.updated, { campaignTitle: result.title, penalty: result.penalty });
  }

  async waive(id: string, note: string | undefined, actorId: string) {
    const d = await this.prisma.discrepancy.findUnique({ where: { id } });
    if (!d) throw new AppError('DISCREPANCY_NOT_FOUND', 'Discrepancy not found', 404);
    if (d.status !== 'open') throw new AppError('DISCREPANCY_NOT_OPEN', `Discrepancy is ${d.status}`, 409);
    const updated = await this.prisma.discrepancy.update({ where: { id }, data: { status: 'waived', resolvedById: actorId, resolvedAt: new Date(), note: note ? `${d.note ?? ''}\n${note}`.trim() : d.note } });
    await this.audit.record({ actorId, action: 'discrepancy.waive', entityType: 'discrepancy', entityId: id, after: { note } });
    return this.dto(updated);
  }
}
