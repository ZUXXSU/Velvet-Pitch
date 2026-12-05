import type { AuthUser } from '../../../common/types/auth-user.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import { num } from '../domain/money-math.js';

export interface InvoiceDto {
  id: string;
  number: string;
  brandName: string;
  campaignId?: string;
  issuedAt: string;
  amountPaise: number;
  gstPaise: number;
  totalPaise: number;
  status: string;
  pdfUrl?: string;
  kind?: string;
  dueAt?: string;
  amountDuePaise?: number;
  cgstPaise?: number;
  sgstPaise?: number;
  igstPaise?: number;
  creditAppliedPaise?: number;
  paidAt?: string;
}

export interface InvoiceRow {
  id: string;
  number: string;
  kind: string;
  brandName: string;
  campaignId: string | null;
  issuedAt: Date;
  dueAt: Date | null;
  amountPaise: bigint;
  nonTaxablePaise: bigint;
  gstPaise: bigint;
  cgstPaise: bigint;
  sgstPaise: bigint;
  igstPaise: bigint;
  totalPaise: bigint;
  creditAppliedPaise: bigint;
  amountPaidPaise: bigint;
  status: string;
  pdfKey: string | null;
  paidAt: Date | null;
}

export function isoDate(d: Date | null | undefined): string | undefined {
  return d ? d.toISOString().slice(0, 10) : undefined;
}

export function amountDue(inv: Pick<InvoiceRow, 'totalPaise' | 'creditAppliedPaise' | 'amountPaidPaise'>): bigint {
  const due = inv.totalPaise - inv.creditAppliedPaise - inv.amountPaidPaise;
  return due > 0n ? due : 0n;
}

export function toInvoiceDto(inv: InvoiceRow, pdfUrl?: string): InvoiceDto {
  return {
    id: inv.id,
    number: inv.number,
    brandName: inv.brandName,
    campaignId: inv.campaignId ?? undefined,
    issuedAt: isoDate(inv.issuedAt)!,
    amountPaise: num(inv.amountPaise + inv.nonTaxablePaise),
    gstPaise: num(inv.gstPaise),
    totalPaise: num(inv.totalPaise),
    status: inv.status,
    pdfUrl,
    kind: inv.kind,
    dueAt: isoDate(inv.dueAt),
    amountDuePaise: num(amountDue(inv)),
    cgstPaise: num(inv.cgstPaise),
    sgstPaise: num(inv.sgstPaise),
    igstPaise: num(inv.igstPaise),
    creditAppliedPaise: num(inv.creditAppliedPaise),
    paidAt: inv.paidAt?.toISOString(),
  };
}

export interface PayoutDto {
  id: string;
  campaignId: string;
  campaignTitle: string;
  grossPaise: number;
  commissionPaise: number;
  tdsPaise: number;
  netPaise: number;
  status: string;
  expectedAt?: string;
  paidAt?: string;
  utr?: string;
}

export interface PayoutRow {
  id: string;
  kind: string;
  campaignId: string | null;
  campaignTitle: string;
  grossPaise: bigint;
  commissionPaise: bigint;
  tdsPaise: bigint;
  netPaise: bigint;
  status: string;
  expectedAt: Date | null;
  paidAt: Date | null;
  utr: string | null;
}

export function toPayoutDto(p: PayoutRow): PayoutDto {
  return {
    id: p.id,
    campaignId: p.campaignId ?? '',
    campaignTitle: p.kind === 'adjustment' ? `${p.campaignTitle} (adjustment)` : p.campaignTitle,
    grossPaise: num(p.grossPaise),
    commissionPaise: num(p.commissionPaise),
    tdsPaise: num(p.tdsPaise),
    netPaise: num(p.netPaise),
    status: p.status,
    expectedAt: isoDate(p.expectedAt),
    paidAt: p.paidAt?.toISOString(),
    utr: p.utr ?? undefined,
  };
}

export function requireCreator(user: AuthUser): string {
  if (!user.creatorId) throw new AppError('CREATOR_PROFILE_REQUIRED', 'Creator profile required', 403);
  return user.creatorId;
}

export function requireBrand(user: AuthUser): string {
  if (!user.brandId) throw new AppError('BRAND_REQUIRED', 'Brand membership required', 403);
  return user.brandId;
}

export function pageArgs(q: { page?: number; pageSize?: number }): { page: number; pageSize: number; skip: number; take: number } {
  const { page, pageSize, skip, take } = parsePage(q);
  return { page, pageSize, skip, take };
}

export function listResult<T>(data: T[], total: number, page: number, pageSize: number) {
  return toPage(data, total, page, pageSize);
}

export function sortArg(sort: string | undefined, allowed: readonly string[], fallback: Record<string, 'asc' | 'desc'>): never {
  if (!sort) return fallback as never;
  const desc = sort.startsWith('-');
  const field = desc ? sort.slice(1) : sort;
  return (allowed.includes(field) ? { [field]: desc ? 'desc' : 'asc' } : fallback) as never;
}
