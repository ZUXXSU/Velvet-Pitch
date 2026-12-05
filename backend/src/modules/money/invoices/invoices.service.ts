import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AppError } from '../../../common/errors.js';
import { MONEY_CONFIG, type MoneyConfig } from '../money.config.js';
import { addDays, agencyFee, financialYear, gstSplit, splitInclusive, stateFromGstin, toJson } from '../domain/money-math.js';
import { canTransitionInvoice } from '../domain/state-machines.js';
import { amountDue, listResult, pageArgs, sortArg, toInvoiceDto, type InvoiceDto } from '../dto/mappers.js';
import type { CreatorInvoiceCreateInput, InvoiceListQuery } from '../dto/schemas.js';
import { DocumentsService } from '../documents/documents.service.js';
import { FeeRulesService } from '../fee-rules/fee-rules.service.js';
import { MoneyNotifier } from '../shared/money-notifier.service.js';
import type { Tx } from '../shared/tx.js';
import { formatInr } from '@velvet/shared/money';

interface LineInput {
  description: string;
  sac?: string | null;
  quantity: number;
  unitPaise: bigint;
  taxable: boolean;
}

function addressText(v: unknown): string | null {
  if (!v) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'object') {
    const parts = Object.values(v as Record<string, unknown>).filter((x) => typeof x === 'string' && x.trim().length > 0) as string[];
    return parts.length ? parts.join(', ') : null;
  }
  return null;
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fees: FeeRulesService,
    private readonly documents: DocumentsService,
    private readonly notifier: MoneyNotifier,
    private readonly audit: AuditService,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  async nextNumber(tx: Tx, series: string, fy: string): Promise<{ seq: number; key: string }> {
    const key = `${series}:${fy}`;
    const rows = await tx.$queryRaw<{ value: number }[]>`
      INSERT INTO invoice_sequences (key, next_value, updated_at) VALUES (${key}, 2, now())
      ON CONFLICT (key) DO UPDATE SET next_value = invoice_sequences.next_value + 1, updated_at = now()
      RETURNING next_value - 1 AS value`;
    const seq = Number(rows[0]?.value ?? 1);
    return { seq, key };
  }

  async velvetInvoiceNumber(tx: Tx, fy: string): Promise<string> {
    const { seq } = await this.nextNumber(tx, this.cfg.invoice.prefix, fy);
    return `${this.cfg.invoice.prefix}/${fy}/${String(seq).padStart(4, '0')}`;
  }

  async creditNoteNumber(tx: Tx, fy: string): Promise<string> {
    const { seq } = await this.nextNumber(tx, `${this.cfg.invoice.prefix}CN`, fy);
    return `CN/${fy}/${String(seq).padStart(4, '0')}`;
  }

  async generateCampaignInvoice(campaignId: string, actorId: string, opts: { dueDays?: number; notes?: string } = {}): Promise<InvoiceDto> {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { id: true, title: true, type: true, brandId: true, budgetPaise: true, productValuePaise: true, slots: true, slotsFilled: true },
    });
    if (!campaign) throw new AppError('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    const existing = await this.prisma.invoice.findFirst({ where: { campaignId, kind: 'brand', status: { not: 'void' } }, select: { id: true, number: true } });
    if (existing) throw new AppError('INVOICE_EXISTS', `Invoice ${existing.number} already exists for this campaign`, 409, { invoiceId: existing.id });
    const brand = await this.prisma.brand.findUnique({
      where: { id: campaign.brandId },
      select: { id: true, name: true, legalName: true, gstin: true, stateCode: true, billingAddress: true, city: true, state: true },
    });
    if (!brand) throw new AppError('BRAND_NOT_FOUND', 'Brand not found', 404);

    const gst = await this.fees.gst();
    const creators = Math.max(1, campaign.slotsFilled || campaign.slots);
    const lines: LineInput[] = [];
    if (campaign.type === 'paid') {
      const value = campaign.budgetPaise ?? 0n;
      if (value <= 0n) throw new AppError('CAMPAIGN_VALUE_MISSING', 'Paid campaign has no budget to invoice', 422);
      const rule = await this.fees.agencyRule('paid', brand.id);
      const fee = agencyFee('paid', rule, { campaignValuePaise: value, creators, fallbackBps: rule.fallbackBps });
      const pct = ((rule.bps ?? rule.fallbackBps) / 100).toFixed(2).replace(/\.00$/, '');
      lines.push({
        description: `Influencer campaign execution — ${campaign.title} (${creators} creator${creators > 1 ? 's' : ''})`,
        sac: gst.sac,
        quantity: 1,
        unitPaise: value,
        taxable: this.cfg.invoice.model === 'principal',
      });
      lines.push({ description: `Agency fee @ ${pct}% — ${campaign.title}`, sac: gst.sac, quantity: 1, unitPaise: fee, taxable: true });
    } else {
      const rule = await this.fees.agencyRule('barter', brand.id);
      const fee = agencyFee('barter', rule, {
        campaignValuePaise: 0n,
        productValuePaise: campaign.productValuePaise ?? 0n,
        creators,
        fallbackBps: rule.fallbackBps,
      });
      if (fee <= 0n && rule.enabled !== false) throw new AppError('CAMPAIGN_VALUE_MISSING', 'Barter campaign has no declared product value to invoice', 422);
      const flat = rule.mode === 'flat' && rule.flatPaise != null && (campaign.productValuePaise ?? 0n) >= (rule.minProductValuePaise ?? 0n);
      lines.push({
        description: flat
          ? `Barter execution fee — ${campaign.title} (${creators} creator${creators > 1 ? 's' : ''} × ${formatInr(rule.flatPaise!)})`
          : `Barter agency fee @ ${((rule.bps ?? rule.fallbackBps) / 100).toFixed(2).replace(/\.00$/, '')}% of declared product value — ${campaign.title}`,
        sac: gst.sac,
        quantity: flat ? creators : 1,
        unitPaise: flat ? rule.flatPaise! : fee,
        taxable: true,
      });
    }

    const placeOfSupply = brand.stateCode ?? stateFromGstin(brand.gstin) ?? null;
    const invoice = await this.prisma.$transaction(async (tx) => {
      const inv = await this.createInvoiceTx(tx, {
        kind: 'brand',
        issuerKey: 'velvet',
        brandId: brand.id,
        brandName: brand.legalName ?? brand.name,
        campaignId: campaign.id,
        recipientGstin: brand.gstin,
        billToAddress: addressText(brand.billingAddress) ?? ([brand.city, brand.state].filter(Boolean).join(', ') || null),
        billToStateCode: placeOfSupply,
        placeOfSupply,
        lines,
        gstRateBps: gst.rateBps,
        sac: gst.sac,
        supplierState: this.cfg.supplier.stateCode,
        supplierGstin: this.cfg.supplier.gstin ?? null,
        supplier: { ...this.cfg.supplier },
        status: 'pending',
        dueDays: opts.dueDays ?? this.cfg.invoice.dueDays,
        notes: opts.notes ?? null,
        createdById: actorId,
      });
      await this.applyOpenCreditNotes(tx, inv.id, brand.id);
      return tx.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    });

    await this.audit.record({ actorId, action: 'invoice.create', entityType: 'invoice', entityId: invoice.id, after: { number: invoice.number, totalPaise: invoice.totalPaise.toString(), campaignId } });
    await this.documents.request('invoice', actorId, { invoiceId: invoice.id });
    const due = amountDue(invoice);
    await this.notifier.brandFinance(brand.id, {
      type: 'invoice',
      title: `Invoice ${invoice.number}`,
      body: `${formatInr(due)} due for ${campaign.title}`,
      deepLink: `/billing/?invoice=${invoice.id}`,
    });
    await this.notifier.brandBillingEmail(brand.id, {
      subject: `Tax invoice ${invoice.number} from Velvet Pitch`,
      heading: `Invoice ${invoice.number}`,
      paragraphs: [
        `A GST tax invoice for "${campaign.title}" has been issued.`,
        `Total: ${formatInr(invoice.totalPaise)} (incl. GST ${formatInr(invoice.gstPaise)}). Amount due: ${formatInr(due)}.`,
        invoice.dueAt ? `Please pay by ${invoice.dueAt.toISOString().slice(0, 10)}.` : 'Please pay at your earliest convenience.',
      ],
      url: this.cfg.publicWebUrl ? `${this.cfg.publicWebUrl.replace(/\/$/, '')}/billing/` : undefined,
      ctaLabel: 'View and pay',
    });
    return toInvoiceDto(invoice);
  }

  async createInvoiceTx(
    tx: Tx,
    input: {
      kind: 'brand' | 'creator';
      issuerKey: string;
      brandId?: string | null;
      brandName: string;
      campaignId?: string | null;
      creatorId?: string | null;
      recipientGstin?: string | null;
      billToAddress?: string | null;
      billToStateCode?: string | null;
      placeOfSupply?: string | null;
      lines: LineInput[];
      gstRateBps: number;
      sac?: string | null;
      supplierState: string;
      supplierGstin?: string | null;
      supplier: Record<string, unknown>;
      status: 'draft' | 'pending' | 'paid';
      issuedAt?: Date;
      dueAt?: Date | null;
      dueDays?: number;
      notes?: string | null;
      createdById?: string | null;
    },
  ) {
    const issuedAt = input.issuedAt ?? new Date();
    const fy = financialYear(issuedAt);
    let taxable = 0n;
    let nonTaxable = 0n;
    const lineRows = input.lines.map((l, i) => {
      const amount = l.unitPaise * BigInt(l.quantity);
      if (l.taxable) taxable += amount;
      else nonTaxable += amount;
      return { position: i + 1, description: l.description, sac: l.sac ?? input.sac ?? null, quantity: l.quantity, unitPaise: l.unitPaise, amountPaise: amount, taxable: l.taxable };
    });
    const split = input.gstRateBps > 0 ? gstSplit(taxable, input.gstRateBps, input.supplierState, input.placeOfSupply) : { cgstPaise: 0n, sgstPaise: 0n, igstPaise: 0n, gstPaise: 0n };
    const number =
      input.kind === 'brand'
        ? await this.velvetInvoiceNumber(tx, fy)
        : `INV/${fy}/${String((await this.nextNumber(tx, input.issuerKey, fy)).seq).padStart(4, '0')}`;
    const total = taxable + nonTaxable + split.gstPaise;
    return tx.invoice.create({
      data: {
        issuerKey: input.issuerKey,
        number,
        kind: input.kind,
        financialYear: fy,
        creatorId: input.creatorId ?? null,
        brandId: input.brandId ?? null,
        brandName: input.brandName,
        campaignId: input.campaignId ?? null,
        issuedAt,
        dueAt: input.dueAt ?? (input.dueDays !== undefined ? addDays(issuedAt, input.dueDays) : null),
        amountPaise: taxable,
        nonTaxablePaise: nonTaxable,
        cgstPaise: split.cgstPaise,
        sgstPaise: split.sgstPaise,
        igstPaise: split.igstPaise,
        gstPaise: split.gstPaise,
        totalPaise: total,
        amountPaidPaise: input.status === 'paid' ? total : 0n,
        status: input.status,
        paidAt: input.status === 'paid' ? new Date() : null,
        placeOfSupply: input.placeOfSupply ?? null,
        supplierGstin: input.supplierGstin ?? null,
        supplier: toJson(input.supplier),
        recipientGstin: input.recipientGstin ?? null,
        billToAddress: input.billToAddress ?? null,
        billToStateCode: input.billToStateCode ?? null,
        sacCode: input.sac ?? null,
        lineItems: toJson(lineRows),
        notes: input.notes ?? null,
        createdById: input.createdById ?? null,
        lines: { create: lineRows },
      },
    });
  }

  async applyOpenCreditNotes(tx: Tx, invoiceId: string, brandId: string): Promise<bigint> {
    const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    let remaining = amountDue(inv);
    if (remaining <= 0n) return 0n;
    const notes = await tx.creditNote.findMany({ where: { brandId, status: 'issued', appliedInvoiceId: null }, orderBy: { issuedAt: 'asc' } });
    let applied = 0n;
    for (const cn of notes) {
      if (remaining <= 0n) break;
      if (cn.totalPaise > remaining) continue;
      await tx.creditNote.update({ where: { id: cn.id }, data: { status: 'applied', appliedInvoiceId: invoiceId, appliedAt: new Date() } });
      if (cn.penaltyId) await tx.penalty.update({ where: { id: cn.penaltyId }, data: { status: 'applied', appliedAt: new Date() } });
      remaining -= cn.totalPaise;
      applied += cn.totalPaise;
    }
    if (applied > 0n) {
      await tx.invoice.update({
        where: { id: invoiceId },
        data: { creditAppliedPaise: { increment: applied }, ...(remaining <= 0n ? { status: 'paid', paidAt: new Date() } : {}) },
      });
    }
    return applied;
  }

  async issueCreditNote(
    tx: Tx,
    input: { brandId: string; totalPaise: bigint; reason: string; invoiceId?: string | null; penaltyId?: string | null; gstInclusive?: boolean; createdById?: string | null },
  ) {
    const gst = await this.fees.gst();
    const brand = await tx.brand.findUnique({ where: { id: input.brandId }, select: { gstin: true, stateCode: true } });
    const pos = brand?.stateCode ?? stateFromGstin(brand?.gstin) ?? null;
    let taxable: bigint;
    let gstAmount: bigint;
    if (input.gstInclusive ?? true) {
      const s = splitInclusive(input.totalPaise, gst.rateBps);
      taxable = s.taxablePaise;
      gstAmount = s.gstPaise;
    } else {
      taxable = input.totalPaise;
      gstAmount = gstSplit(taxable, gst.rateBps, this.cfg.supplier.stateCode, pos).gstPaise;
    }
    const intra = !!pos && pos === this.cfg.supplier.stateCode;
    const cgst = intra ? gstAmount / 2n : 0n;
    const sgst = intra ? gstAmount - cgst : 0n;
    const igst = intra ? 0n : gstAmount;
    const fy = financialYear();
    const number = await this.creditNoteNumber(tx, fy);
    return tx.creditNote.create({
      data: {
        number,
        financialYear: fy,
        brandId: input.brandId,
        invoiceId: input.invoiceId ?? null,
        penaltyId: input.penaltyId ?? null,
        reason: input.reason,
        taxablePaise: taxable,
        cgstPaise: cgst,
        sgstPaise: sgst,
        igstPaise: igst,
        totalPaise: taxable + gstAmount,
        status: 'issued',
        createdById: input.createdById ?? null,
      },
    });
  }

  async adminCreditNote(invoiceId: string, input: { amountPaise: number; reason: string; gstInclusive?: boolean }, actorId: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!inv || inv.kind !== 'brand' || !inv.brandId) throw new AppError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
    if (BigInt(input.amountPaise) > inv.totalPaise) throw new AppError('CREDIT_EXCEEDS_INVOICE', 'Credit note exceeds invoice total', 422);
    const cn = await this.prisma.$transaction((tx) =>
      this.issueCreditNote(tx, { brandId: inv.brandId!, totalPaise: BigInt(input.amountPaise), reason: input.reason, invoiceId, gstInclusive: input.gstInclusive, createdById: actorId }),
    );
    await this.audit.record({ actorId, action: 'credit_note.issue', entityType: 'credit_note', entityId: cn.id, after: { number: cn.number, totalPaise: cn.totalPaise.toString(), invoiceId } });
    await this.documents.request('credit-note', actorId, { creditNoteId: cn.id });
    return this.creditNoteDto(cn);
  }

  creditNoteDto(cn: { id: string; number: string; brandId: string; invoiceId: string | null; appliedInvoiceId: string | null; reason: string; taxablePaise: bigint; totalPaise: bigint; status: string; issuedAt: Date }) {
    return {
      id: cn.id,
      number: cn.number,
      brandId: cn.brandId,
      invoiceId: cn.invoiceId ?? undefined,
      appliedInvoiceId: cn.appliedInvoiceId ?? undefined,
      reason: cn.reason,
      taxablePaise: Number(cn.taxablePaise),
      totalPaise: Number(cn.totalPaise),
      status: cn.status,
      issuedAt: cn.issuedAt.toISOString(),
    };
  }

  async voidInvoice(invoiceId: string, actorId: string, reason?: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!inv) throw new AppError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
    if (!canTransitionInvoice(inv.status, 'void')) throw new AppError('INVOICE_NOT_VOIDABLE', `Cannot void a ${inv.status} invoice`, 409);
    if (inv.amountPaidPaise > 0n) throw new AppError('INVOICE_PARTIALLY_PAID', 'Invoice has payments; issue a credit note instead', 409);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.creditNote.updateMany({ where: { appliedInvoiceId: invoiceId, status: 'applied' }, data: { status: 'issued', appliedInvoiceId: null, appliedAt: null } });
      return tx.invoice.update({ where: { id: invoiceId }, data: { status: 'void', voidedAt: new Date(), creditAppliedPaise: 0n, notes: reason ? `${inv.notes ?? ''}\nVoided: ${reason}`.trim() : inv.notes } });
    });
    await this.audit.record({ actorId, action: 'invoice.void', entityType: 'invoice', entityId: invoiceId, before: { status: inv.status }, after: { status: 'void', reason } });
    return toInvoiceDto(updated);
  }

  async recordPayment(tx: Tx, invoiceId: string, amountPaise: bigint, at = new Date()): Promise<{ paid: boolean; appliedPaise: bigint }> {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM invoices WHERE id = ${invoiceId}::uuid FOR UPDATE`;
    if (!locked.length) return { paid: false, appliedPaise: 0n };
    const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    if (inv.status === 'paid' || inv.status === 'void') return { paid: inv.status === 'paid', appliedPaise: 0n };
    const due = amountDue(inv);
    const applied = amountPaise >= due ? due : amountPaise;
    const nowPaid = applied >= due;
    await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        amountPaidPaise: { increment: applied },
        ...(nowPaid && canTransitionInvoice(inv.status, 'paid') ? { status: 'paid', paidAt: at } : inv.status === 'draft' ? { status: 'pending' } : {}),
      },
    });
    return { paid: nowPaid, appliedPaise: applied };
  }

  private async withPdf(rows: Parameters<typeof toInvoiceDto>[0][]): Promise<InvoiceDto[]> {
    return Promise.all(rows.map(async (r) => toInvoiceDto(r, await this.documents.presign(r.pdfKey, 300, `${r.number.replace(/\//g, '-')}.pdf`))));
  }

  async listForBrand(brandId: string, q: InvoiceListQuery) {
    const { page, pageSize, skip, take } = pageArgs(q);
    const where = { brandId, kind: 'brand' as const, ...(q.status ? { status: q.status } : {}), ...(q.campaignId ? { campaignId: q.campaignId } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({ where, orderBy: sortArg(q.sort, ['issuedAt', 'totalPaise', 'number'], { issuedAt: 'desc' }), skip, take }),
      this.prisma.invoice.count({ where }),
    ]);
    return listResult(await this.withPdf(rows), total, page, pageSize);
  }

  async listForCreator(creatorId: string, q: InvoiceListQuery) {
    const { page, pageSize, skip, take } = pageArgs(q);
    const where = { creatorId, kind: 'creator' as const, ...(q.status ? { status: q.status } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({ where, orderBy: sortArg(q.sort, ['issuedAt', 'totalPaise'], { issuedAt: 'desc' }), skip, take }),
      this.prisma.invoice.count({ where }),
    ]);
    return listResult(await this.withPdf(rows), total, page, pageSize);
  }

  async listAdmin(q: InvoiceListQuery) {
    const { page, pageSize, skip, take } = pageArgs(q);
    const where = {
      kind: 'brand' as const,
      ...(q.status ? { status: q.status } : {}),
      ...(q.brandId ? { brandId: q.brandId } : {}),
      ...(q.campaignId ? { campaignId: q.campaignId } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({ where, orderBy: sortArg(q.sort, ['issuedAt', 'totalPaise', 'number'], { issuedAt: 'desc' }), skip, take }),
      this.prisma.invoice.count({ where }),
    ]);
    return listResult(await this.withPdf(rows), total, page, pageSize);
  }

  async createCreatorInvoice(creatorId: string, userId: string, input: CreatorInvoiceCreateInput): Promise<InvoiceDto> {
    const [gstDoc, gstRule] = await Promise.all([
      this.prisma.kycDocument.findUnique({ where: { creatorId_type: { creatorId, type: 'gst' } }, select: { status: true, vendorResult: true } }),
      this.fees.gst(),
    ]);
    const creatorGstin = gstDoc?.status === 'verified' ? ((gstDoc.vendorResult ?? {}) as { gstin?: string }).gstin : undefined;
    if (input.applyGst && !creatorGstin) throw new AppError('GST_NOT_REGISTERED', 'Add and verify your GSTIN before charging GST', 422);
    const applyGst = input.applyGst ?? !!creatorGstin;
    if (input.campaignId) {
      const app = await this.prisma.application.findFirst({ where: { campaignId: input.campaignId, creatorId }, select: { id: true } });
      if (!app) throw new AppError('CAMPAIGN_NOT_FOUND', 'You have no application for this campaign', 404);
    }
    const supplierState = stateFromGstin(creatorGstin) ?? '';
    const pos = stateFromGstin(input.brandGstin) ?? null;
    const invoice = await this.prisma.$transaction((tx) =>
      this.createInvoiceTx(tx, {
        kind: 'creator',
        issuerKey: `creator:${creatorId}`,
        creatorId,
        brandName: input.brandName,
        campaignId: input.campaignId ?? null,
        recipientGstin: input.brandGstin ?? null,
        billToAddress: input.brandAddress ?? null,
        billToStateCode: pos,
        placeOfSupply: pos,
        lines: input.items.map((i) => ({ description: i.description, quantity: i.quantity ?? 1, unitPaise: BigInt(i.amountPaise), taxable: true, sac: '998397' })),
        gstRateBps: applyGst ? gstRule.rateBps : 0,
        sac: '998397',
        supplierState,
        supplierGstin: creatorGstin ?? null,
        supplier: { gstin: creatorGstin ?? null, stateCode: supplierState || null },
        status: input.status ?? 'pending',
        issuedAt: input.issuedAt ? new Date(`${input.issuedAt}T00:00:00Z`) : undefined,
        dueAt: input.dueAt ? new Date(`${input.dueAt}T00:00:00Z`) : null,
        notes: input.notes ?? null,
        createdById: userId,
      }),
    );
    return toInvoiceDto(invoice);
  }

  async requestCreatorInvoicePdf(creatorId: string, userId: string, invoiceId: string) {
    const inv = await this.prisma.invoice.findFirst({ where: { id: invoiceId, creatorId, kind: 'creator' }, select: { id: true } });
    if (!inv) throw new AppError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
    return this.documents.request('creator-invoice', userId, { invoiceId });
  }

  async getForBrand(brandId: string, invoiceId: string) {
    const inv = await this.prisma.invoice.findFirst({ where: { id: invoiceId, brandId, kind: 'brand' } });
    if (!inv) throw new AppError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
    return inv;
  }
}
