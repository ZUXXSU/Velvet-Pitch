import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import { DocumentsService } from '../money/documents/documents.service.js';

const n = (v: bigint | number | null | undefined): number => Number(v ?? 0);
const CLOSED = ['failed', 'reversed'];

export function fyOf(d: Date): string {
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

function fyRange(fy: string): { from: Date; to: Date } {
  const y = Number(fy.slice(0, 4));
  if (!Number.isFinite(y) || y < 2000 || y > 2100) throw AppError.badRequest('INVALID_FY', 'Invalid financial year');
  return { from: new Date(Date.UTC(y, 3, 1)), to: new Date(Date.UTC(y + 1, 3, 1)) };
}

const rupees = (p: number): string => (p / 100).toFixed(2);

@Injectable()
export class EarningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
  ) {}

  async summary(creatorId: string, fyIn?: string) {
    const fy = fyIn ?? fyOf(new Date());
    const { from, to } = fyRange(fy);
    const [payouts, invoices, first] = await Promise.all([
      this.prisma.payout.findMany({
        where: { creatorId, OR: [{ paidAt: { gte: from, lt: to } }, { paidAt: null, createdAt: { gte: from, lt: to } }] },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          campaignTitle: true,
          status: true,
          grossPaise: true,
          commissionPaise: true,
          tdsPaise: true,
          tdsSection: true,
          netPaise: true,
          paidAt: true,
          expectedAt: true,
          createdAt: true,
          campaign: { select: { brand: { select: { name: true } } } },
        },
      }),
      this.prisma.invoice.findMany({
        where: { creatorId, kind: 'creator', status: { not: 'void' }, issuedAt: { gte: from, lt: to } },
        select: { amountPaise: true, gstPaise: true, totalPaise: true },
      }),
      this.prisma.payout.findFirst({ where: { creatorId }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    ]);
    const live = payouts.filter((p) => !CLOSED.includes(p.status));
    const totals = { grossPaise: 0, commissionPaise: 0, tdsPaise: 0, netPaise: 0, paidPaise: 0, pendingPaise: 0 };
    const months = new Map<string, { month: string; grossPaise: number; netPaise: number; paidPaise: number; pendingPaise: number }>();
    for (let i = 0; i < 12; i++) {
      const d = new Date(Date.UTC(from.getUTCFullYear(), 3 + i, 1));
      const k = d.toISOString().slice(0, 7);
      months.set(k, { month: k, grossPaise: 0, netPaise: 0, paidPaise: 0, pendingPaise: 0 });
    }
    const brands = new Map<string, { brandName: string; count: number; grossPaise: number; netPaise: number }>();
    const sections = new Map<string, number>();
    for (const p of live) {
      const gross = n(p.grossPaise);
      const net = n(p.netPaise);
      const paid = p.status === 'paid';
      totals.grossPaise += gross;
      totals.commissionPaise += n(p.commissionPaise);
      totals.tdsPaise += n(p.tdsPaise);
      totals.netPaise += net;
      if (paid) totals.paidPaise += net;
      else totals.pendingPaise += net;
      const m = months.get((p.paidAt ?? p.createdAt).toISOString().slice(0, 7));
      if (m) {
        m.grossPaise += gross;
        m.netPaise += net;
        if (paid) m.paidPaise += net;
        else m.pendingPaise += net;
      }
      const brandName = p.campaign?.brand.name ?? 'Velvet Pitch';
      const b = brands.get(brandName) ?? { brandName, count: 0, grossPaise: 0, netPaise: 0 };
      b.count++;
      b.grossPaise += gross;
      b.netPaise += net;
      brands.set(brandName, b);
      if (n(p.tdsPaise) > 0) sections.set(p.tdsSection ?? '194R', (sections.get(p.tdsSection ?? '194R') ?? 0) + n(p.tdsPaise));
    }
    const nowFy = fyOf(new Date());
    const firstY = Number(fyOf(first?.createdAt ?? new Date()).slice(0, 4));
    const fys: string[] = [];
    for (let y = Number(nowFy.slice(0, 4)); y >= Math.min(firstY, Number(fy.slice(0, 4))); y--) fys.push(`${y}-${String((y + 1) % 100).padStart(2, '0')}`);
    return {
      fy,
      fys,
      totals,
      monthly: [...months.values()],
      byBrand: [...brands.values()].sort((a, b) => b.grossPaise - a.grossPaise),
      tax: {
        tdsPaise: totals.tdsPaise,
        tdsBySection: [...sections.entries()].map(([section, paise]) => ({ section, paise })),
        gstInvoicedPaise: invoices.reduce((s, i) => s + n(i.gstPaise), 0),
        invoicedPaise: invoices.reduce((s, i) => s + n(i.totalPaise), 0),
        invoiceCount: invoices.length,
      },
      payouts: payouts.map((p) => ({
        id: p.id,
        campaignTitle: p.campaignTitle,
        brandName: p.campaign?.brand.name ?? 'Velvet Pitch',
        status: p.status,
        grossPaise: n(p.grossPaise),
        tdsPaise: n(p.tdsPaise),
        netPaise: n(p.netPaise),
        paidAt: p.paidAt?.toISOString() ?? null,
        expectedAt: p.expectedAt?.toISOString() ?? null,
      })),
    };
  }

  async export(creatorId: string, fy: string | undefined, format: 'csv' | 'pdf'): Promise<{ body: Buffer | string; contentType: string; filename: string }> {
    const s = await this.summary(creatorId, fy);
    const columns = ['Date', 'Brand', 'Campaign', 'Status', 'Gross (₹)', 'TDS (₹)', 'Net (₹)'];
    const rows = s.payouts.map((p) => [(p.paidAt ?? p.expectedAt ?? '').slice(0, 10), p.brandName, p.campaignTitle, p.status, rupees(p.grossPaise), rupees(p.tdsPaise), rupees(p.netPaise)]);
    rows.push(['', 'TOTAL', '', '', rupees(s.totals.grossPaise), rupees(s.totals.tdsPaise), rupees(s.totals.netPaise)]);
    const filename = `velvet-earnings-FY${s.fy}.${format}`;
    if (format === 'csv') {
      const esc = (v: unknown) => {
        const str = String(v ?? '');
        const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
        return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
      };
      const extra = [[], ['Summary'], ['Paid (₹)', rupees(s.totals.paidPaise)], ['Pending (₹)', rupees(s.totals.pendingPaise)], ['Platform fee (₹)', rupees(s.totals.commissionPaise)], ['TDS deducted (₹)', rupees(s.tax.tdsPaise)], ['GST invoiced (₹)', rupees(s.tax.gstInvoicedPaise)]];
      const csv = [columns, ...rows, ...extra].map((r) => r.map(esc).join(',')).join('\n');
      return { body: '﻿' + csv + '\n', contentType: 'text/csv; charset=utf-8', filename };
    }
    try {
      const pdf = await this.documents.renderTablePdf(
        `Earnings · FY ${s.fy}`,
        `Net ₹${rupees(s.totals.netPaise)} · Paid ₹${rupees(s.totals.paidPaise)} · Pending ₹${rupees(s.totals.pendingPaise)} · TDS ₹${rupees(s.tax.tdsPaise)} · GST invoiced ₹${rupees(s.tax.gstInvoicedPaise)}`,
        columns,
        rows,
      );
      return { body: pdf, contentType: 'application/pdf', filename };
    } catch {
      throw new AppError('PDF_UNAVAILABLE', 'PDF rendering is unavailable right now. Try CSV.', 503);
    }
  }
}
