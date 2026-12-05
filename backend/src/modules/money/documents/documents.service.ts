import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { formatInr } from '@velvet/shared/money';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { StorageService } from '../../../infra/cloud/storage/storage.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { JobsService } from '../../core/jobs/jobs.service.js';
import { AppError } from '../../../common/errors.js';
import { MONEY_CONFIG, type MoneyConfig } from '../money.config.js';
import { maskPan } from '../domain/money-math.js';
import { paiseToWords } from '../domain/words.js';
import type { RateCardInput } from '../dto/schemas.js';
import { PdfRendererService } from './pdf-renderer.service.js';

export type PdfKind = 'invoice' | 'credit-note' | 'creator-invoice' | 'rate-card' | 'portfolio';

export const PORTFOLIO_TEMPLATES: Record<string, { file: string; name: string; accent: string; layout: string }> = {
  tpl_min: { file: 'portfolio-tpl_min', name: 'Minimal Mono', accent: '#111827', layout: 'grid-2' },
  tpl_edito: { file: 'portfolio-tpl_edito', name: 'Editorial', accent: '#7C3AED', layout: 'hero-list' },
  tpl_bold: { file: 'portfolio-tpl_bold', name: 'Bold Split', accent: '#DC2626', layout: 'split' },
  tpl_soft: { file: 'portfolio-tpl_soft', name: 'Soft Pastel', accent: '#F472B6', layout: 'grid-3' },
  tpl_dark: { file: 'portfolio-tpl_dark', name: 'Studio Dark', accent: '#F59E0B', layout: 'grid-2' },
};

const TEMPLATE_ALIASES: Record<string, string> = {
  minimal: 'tpl_min',
  editorial: 'tpl_edito',
  bold: 'tpl_bold',
  grid: 'tpl_soft',
  soft: 'tpl_soft',
  split: 'tpl_dark',
  dark: 'tpl_dark',
};

export function resolvePortfolioTemplate(id: string): string | undefined {
  const key = TEMPLATE_ALIASES[id] ?? id;
  return PORTFOLIO_TEMPLATES[key] ? key : undefined;
}

function inr(v: bigint | number | null | undefined): string {
  return formatInr(typeof v === 'bigint' ? v : BigInt(Math.round(Number(v ?? 0))), { decimals: 'always' });
}

function compact(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (v >= 10_000_000) return `${(v / 10_000_000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (v >= 100_000) return `${(v / 100_000).toFixed(1).replace(/\.0$/, '')}L`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(v);
}

function dateLabel(d: Date | null | undefined): string {
  if (!d) return '';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
}

@Injectable()
export class DocumentsService {
  private readonly log = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly queue: QueueService,
    private readonly jobs: JobsService,
    private readonly renderer: PdfRendererService,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  async request(kind: PdfKind, ownerUserId: string | null, payload: Record<string, unknown>): Promise<{ jobId: string }> {
    const { jobId } = await this.jobs.create(`pdf.${kind}`, ownerUserId, payload, 'pdf');
    await this.queue.enqueue('pdf', kind, { ...payload, jobId }, { jobId: `pdf-${jobId}` });
    return { jobId };
  }

  async presign(key: string | null | undefined, ttlSec = 300, downloadName?: string): Promise<string | undefined> {
    if (!key) return undefined;
    try {
      return await this.storage.presignGet({ bucket: 'private', key, ttlSec, downloadName });
    } catch (err) {
      this.log.warn(`presign failed for ${key}: ${(err as Error).message}`);
      return undefined;
    }
  }

  async handle(kind: PdfKind, data: Record<string, unknown>): Promise<{ key: string }> {
    const jobId = typeof data.jobId === 'string' ? data.jobId : undefined;
    try {
      const key = await this.produce(kind, data);
      if (jobId) await this.jobs.complete(jobId, key);
      return { key };
    } catch (err) {
      if (jobId) await this.jobs.fail(jobId, (err as Error).message.slice(0, 500));
      throw err;
    }
  }

  private async upload(prefix: string, buf: Buffer): Promise<string> {
    const key = `documents/${prefix}/${randomUUID()}.pdf`;
    await this.storage.putObject('private', key, buf, 'application/pdf');
    return key;
  }

  private async produce(kind: PdfKind, data: Record<string, unknown>): Promise<string> {
    switch (kind) {
      case 'invoice':
      case 'creator-invoice':
        return this.invoicePdf(String(data.invoiceId));
      case 'credit-note':
        return this.creditNotePdf(String(data.creditNoteId));
      case 'rate-card':
        return this.rateCardPdf(String(data.creatorId), data.input as RateCardInput);
      case 'portfolio':
        return this.portfolioPdf(String(data.creatorId), String(data.templateId), Array.isArray(data.itemIds) ? (data.itemIds as string[]) : []);
      default:
        throw new AppError('PDF_KIND_UNKNOWN', `Unknown PDF kind ${String(kind)}`, 400);
    }
  }

  private supplierView(inv: { supplier: unknown; supplierGstin: string | null }) {
    const s = (inv.supplier ?? {}) as Record<string, string | undefined>;
    return {
      legalName: s.legalName || this.cfg.supplier.legalName,
      gstin: (inv.supplierGstin || s.gstin || this.cfg.supplier.gstin) ?? '',
      pan: (s.pan || this.cfg.supplier.pan) ?? '',
      address: s.address || this.cfg.supplier.address,
      stateCode: s.stateCode || this.cfg.supplier.stateCode,
      email: (s.email || this.cfg.supplier.email) ?? '',
    };
  }

  async invoicePdf(invoiceId: string): Promise<string> {
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId }, include: { lines: { orderBy: { position: 'asc' } } } });
    if (!inv) throw new AppError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
    const lines = inv.lines.map((l, i) => ({
      n: i + 1,
      description: l.description,
      sac: l.sac ?? inv.sacCode ?? '',
      quantity: l.quantity,
      unit: inr(l.unitPaise),
      amount: inr(l.amountPaise),
      taxable: l.taxable,
    }));
    const base = {
      number: inv.number,
      issuedAt: dateLabel(inv.issuedAt),
      dueAt: dateLabel(inv.dueAt),
      status: inv.status,
      brandName: inv.brandName,
      billToGstin: inv.recipientGstin ?? '',
      billToAddress: inv.billToAddress ?? '',
      placeOfSupply: inv.placeOfSupply ?? '',
      sac: inv.sacCode ?? '',
      lines,
      taxable: inr(inv.amountPaise),
      nonTaxable: inv.nonTaxablePaise > 0n ? inr(inv.nonTaxablePaise) : '',
      cgst: inv.cgstPaise > 0n ? inr(inv.cgstPaise) : '',
      sgst: inv.sgstPaise > 0n ? inr(inv.sgstPaise) : '',
      igst: inv.igstPaise > 0n ? inr(inv.igstPaise) : '',
      gst: inr(inv.gstPaise),
      total: inr(inv.totalPaise),
      creditApplied: inv.creditAppliedPaise > 0n ? inr(inv.creditAppliedPaise) : '',
      amountDue: inr(inv.totalPaise - inv.creditAppliedPaise - inv.amountPaidPaise),
      totalWords: paiseToWords(inv.totalPaise),
      reverseCharge: inv.reverseCharge ? 'Yes' : 'No',
      notes: inv.notes ?? '',
      generatedAt: dateLabel(new Date()),
    };
    let html: Buffer;
    let prefix: string;
    if (inv.kind === 'creator' && inv.creatorId) {
      const [creator, pan, gst, account] = await Promise.all([
        this.prisma.creator.findUnique({ where: { id: inv.creatorId }, select: { name: true, handle: true, city: true, state: true } }),
        this.prisma.kycDocument.findUnique({ where: { creatorId_type: { creatorId: inv.creatorId, type: 'pan' } }, select: { last4: true, numberEnc: true, nameOnDoc: true, vendorResult: true } }),
        this.prisma.kycDocument.findUnique({ where: { creatorId_type: { creatorId: inv.creatorId, type: 'gst' } }, select: { vendorResult: true, status: true } }),
        this.prisma.payoutAccount.findFirst({ where: { creatorId: inv.creatorId, isPrimary: true, deletedAt: null }, select: { holderName: true, accountLast4: true, ifsc: true } }),
      ]);
      const panMasked = ((pan?.vendorResult ?? {}) as { panMasked?: string }).panMasked;
      const gstin = inv.supplierGstin ?? ((gst?.vendorResult ?? {}) as { gstin?: string }).gstin ?? '';
      html = await this.renderer.renderPdf('creator-invoice', {
        ...base,
        creator: {
          name: pan?.nameOnDoc ?? creator?.name ?? '',
          handle: creator?.handle ?? '',
          location: [creator?.city, creator?.state].filter(Boolean).join(', '),
          pan: panMasked ?? '',
          gstin,
        },
        bank: account ? { holderName: account.holderName, account: `XXXX${account.accountLast4}`, ifsc: account.ifsc } : null,
      });
      prefix = `creator-invoices/${inv.creatorId}`;
    } else {
      html = await this.renderer.renderPdf('invoice', { ...base, supplier: this.supplierView(inv) });
      prefix = `invoices/${inv.brandId ?? 'unknown'}`;
    }
    const key = await this.upload(prefix, html);
    const old = inv.pdfKey;
    await this.prisma.invoice.update({ where: { id: inv.id }, data: { pdfKey: key } });
    if (old && old !== key) await this.storage.deleteObject('private', old).catch(() => undefined);
    return key;
  }

  async creditNotePdf(creditNoteId: string): Promise<string> {
    const cn = await this.prisma.creditNote.findUnique({ where: { id: creditNoteId } });
    if (!cn) throw new AppError('CREDIT_NOTE_NOT_FOUND', 'Credit note not found', 404);
    const [brand, original] = await Promise.all([
      this.prisma.brand.findUnique({ where: { id: cn.brandId }, select: { name: true, legalName: true, gstin: true, stateCode: true, billingAddress: true } }),
      cn.invoiceId ? this.prisma.invoice.findUnique({ where: { id: cn.invoiceId }, select: { number: true, issuedAt: true, supplier: true, supplierGstin: true } }) : null,
    ]);
    const addr = brand?.billingAddress && typeof brand.billingAddress === 'object' ? Object.values(brand.billingAddress as Record<string, unknown>).filter((v) => typeof v === 'string').join(', ') : '';
    const pdf = await this.renderer.renderPdf('credit-note', {
      number: cn.number,
      issuedAt: dateLabel(cn.issuedAt),
      reason: cn.reason,
      supplier: this.supplierView({ supplier: original?.supplier ?? {}, supplierGstin: original?.supplierGstin ?? null }),
      brandName: brand?.legalName ?? brand?.name ?? '',
      billToGstin: brand?.gstin ?? '',
      billToAddress: addr,
      originalInvoice: original ? { number: original.number, issuedAt: dateLabel(original.issuedAt) } : null,
      taxable: inr(cn.taxablePaise),
      cgst: cn.cgstPaise > 0n ? inr(cn.cgstPaise) : '',
      sgst: cn.sgstPaise > 0n ? inr(cn.sgstPaise) : '',
      igst: cn.igstPaise > 0n ? inr(cn.igstPaise) : '',
      total: inr(cn.totalPaise),
      totalWords: paiseToWords(cn.totalPaise),
      generatedAt: dateLabel(new Date()),
    });
    const key = await this.upload(`credit-notes/${cn.brandId}`, pdf);
    await this.prisma.creditNote.update({ where: { id: cn.id }, data: { pdfKey: key } });
    return key;
  }

  private async creatorCard(creatorId: string) {
    const c = await this.prisma.creator.findUnique({
      where: { id: creatorId },
      select: {
        name: true,
        handle: true,
        bio: true,
        avatarUrl: true,
        coverUrl: true,
        categoryKey: true,
        tier: true,
        city: true,
        state: true,
        followers: true,
        engagementRate: true,
        avgViews: true,
        trustScore: true,
        yearsExperience: true,
        collabs: true,
      },
    });
    if (!c) throw new AppError('CREATOR_NOT_FOUND', 'Creator not found', 404);
    return {
      name: c.name,
      handle: c.handle.startsWith('@') ? c.handle : `@${c.handle}`,
      bio: c.bio ?? '',
      avatarUrl: this.renderer.imageUrl(c.avatarUrl),
      coverUrl: c.coverUrl ?? '',
      category: c.categoryKey.charAt(0).toUpperCase() + c.categoryKey.slice(1),
      tier: c.tier.charAt(0).toUpperCase() + c.tier.slice(1),
      location: [c.city, c.state].filter(Boolean).join(', '),
      followers: compact(c.followers),
      engagementRate: `${(Math.round(c.engagementRate * 10) / 10).toFixed(1)}%`,
      avgViews: compact(c.avgViews),
      trustScore: c.trustScore ?? '',
      yearsExperience: c.yearsExperience,
      collabs: c.collabs,
      initials: c.name
        .split(/\s+/)
        .map((p) => p[0] ?? '')
        .join('')
        .slice(0, 2)
        .toUpperCase(),
    };
  }

  async rateCardPdf(creatorId: string, input: RateCardInput): Promise<string> {
    const creator = await this.creatorCard(creatorId);
    const deliverables = input.deliverables.map((d) =>
      typeof d === 'string' ? { label: d, rate: '' } : { label: d.label, rate: d.ratePaise !== undefined ? inr(d.ratePaise) : '' },
    );
    const validUntil = new Date(Date.now() + (input.validDays ?? 30) * 86_400_000);
    const pdf = await this.renderer.renderPdf('rate-card', {
      creator,
      brandName: input.brandName,
      deliverables,
      total: inr(input.ratePaise),
      validUntil: dateLabel(validUntil),
      notes: input.notes ?? '',
      issuedAt: dateLabel(new Date()),
    });
    return this.upload(`rate-cards/${creatorId}`, pdf);
  }

  async portfolioPdf(creatorId: string, templateId: string, itemIds: string[]): Promise<string> {
    const key = resolvePortfolioTemplate(templateId);
    if (!key) throw new AppError('TEMPLATE_NOT_FOUND', 'Unknown portfolio template', 404);
    const tpl = PORTFOLIO_TEMPLATES[key]!;
    const creator = await this.creatorCard(creatorId);
    const items = await this.prisma.portfolioItem.findMany({
      where: { creatorId, ...(itemIds.length ? { id: { in: itemIds } } : {}) },
      orderBy: { position: 'asc' },
      take: 60,
    });
    const pdf = await this.renderer.renderPdf(tpl.file, {
      creator,
      template: { id: key, name: tpl.name, accent: tpl.accent, layout: tpl.layout },
      items: items.map((i) => ({
        title: i.title,
        brandName: i.brandName,
        type: i.type.charAt(0).toUpperCase() + i.type.slice(1),
        coverUrl: this.renderer.imageUrl(i.coverUrl),
        link: i.link,
        views: i.views != null ? compact(i.views) : '',
        likes: i.likes != null ? compact(i.likes) : '',
      })),
      hero: items[0] ? { title: items[0].title, brandName: items[0].brandName, coverUrl: this.renderer.imageUrl(items[0].coverUrl) } : null,
      generatedAt: dateLabel(new Date()),
    });
    return this.upload(`portfolios/${creatorId}`, pdf);
  }

  async renderTablePdf(title: string, subtitle: string, columns: string[], rows: unknown[][]): Promise<Buffer> {
    return this.renderer.renderPdf(
      'export-table',
      {
        title,
        subtitle,
        columns,
        rows: rows.map((r) => ({ cells: r.map((c) => (c === null || c === undefined ? '' : String(c))) })),
        count: rows.length,
        generatedAt: dateLabel(new Date()),
      },
      { landscape: columns.length > 6 },
    );
  }
}
