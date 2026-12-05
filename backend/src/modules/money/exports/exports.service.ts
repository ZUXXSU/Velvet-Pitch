import { createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { Injectable, Logger } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { BrandPrismaService } from '../../../infra/prisma/brand-prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { StorageService } from '../../../infra/cloud/storage/storage.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { JobsService } from '../../core/jobs/jobs.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AppError } from '../../../common/errors.js';
import { csvRow, sanitizeCell } from '../domain/csv.js';
import type { ExportInput } from '../dto/schemas.js';
import { DocumentsService } from '../documents/documents.service.js';

type Scope = ExportInput['scope'];
type Row = Record<string, unknown>;

interface ScopeDef {
  kind: 'brand_member' | 'admin';
  permission: string;
  fields: Record<string, string>;
  defaults: string[];
  contactFields?: string[];
  title: string;
}

const CONTACT_FIELDS = ['email', 'phone', 'whatsapp'];
const PAGE = 500;
const PDF_ROW_CAP = 2_000;

export const EXPORT_SCOPES: Record<Scope, ScopeDef> = {
  brand_campaign: {
    kind: 'brand_member',
    permission: 'campaign.read',
    title: 'Campaigns',
    fields: {
      id: 'Campaign ID',
      title: 'Title',
      type: 'Type',
      contentType: 'Content type',
      status: 'Status',
      budgetPaise: 'Budget (₹)',
      productValuePaise: 'Product value (₹)',
      slots: 'Slots',
      slotsFilled: 'Slots filled',
      applicantsCount: 'Applicants',
      deadline: 'Deadline',
      publishedAt: 'Published at',
      createdAt: 'Created at',
    },
    defaults: ['title', 'type', 'status', 'budgetPaise', 'slots', 'slotsFilled', 'applicantsCount', 'deadline'],
  },
  brand_applicants: {
    kind: 'brand_member',
    permission: 'application.read',
    title: 'Applicants',
    fields: {
      applicationId: 'Application ID',
      campaignTitle: 'Campaign',
      status: 'Status',
      appliedAt: 'Applied at',
      creatorName: 'Creator',
      handle: 'Handle',
      tier: 'Tier',
      category: 'Category',
      city: 'City',
      state: 'State',
      followers: 'Followers',
      engagementRate: 'Engagement %',
      avgViews: 'Avg views',
      trustScore: 'Trust score',
      trustBand: 'Trust band',
      liveLink: 'Live link',
    },
    defaults: ['campaignTitle', 'creatorName', 'handle', 'tier', 'followers', 'engagementRate', 'status', 'appliedAt'],
  },
  admin_creators: {
    kind: 'admin',
    permission: 'creator.export',
    title: 'Creators',
    fields: {
      id: 'Creator ID',
      name: 'Name',
      handle: 'Handle',
      category: 'Category',
      tier: 'Tier',
      city: 'City',
      state: 'State',
      followers: 'Followers',
      engagementRate: 'Engagement %',
      avgViews: 'Avg views',
      trustScore: 'Trust score',
      trustBand: 'Trust band',
      ratePaise: 'Rate (₹)',
      kycStatus: 'KYC status',
      premium: 'Premium',
      collabs: 'Collabs',
      createdAt: 'Joined',
      email: 'Email',
      phone: 'Phone',
      whatsapp: 'WhatsApp',
    },
    defaults: ['name', 'handle', 'category', 'tier', 'city', 'followers', 'engagementRate', 'trustScore', 'kycStatus'],
    contactFields: CONTACT_FIELDS,
  },
  admin_campaigns: {
    kind: 'admin',
    permission: 'campaign.read',
    title: 'Campaigns',
    fields: {
      id: 'Campaign ID',
      brandName: 'Brand',
      title: 'Title',
      type: 'Type',
      status: 'Status',
      budgetPaise: 'Budget (₹)',
      productValuePaise: 'Product value (₹)',
      slots: 'Slots',
      slotsFilled: 'Slots filled',
      applicantsCount: 'Applicants',
      deadline: 'Deadline',
      managedByVelvet: 'Managed by Velvet Pitch',
      createdAt: 'Created at',
    },
    defaults: ['brandName', 'title', 'type', 'status', 'budgetPaise', 'slotsFilled', 'applicantsCount', 'deadline'],
  },
  admin_payouts: {
    kind: 'admin',
    permission: 'payout.read',
    title: 'Payouts',
    fields: {
      id: 'Payout ID',
      creatorName: 'Creator',
      handle: 'Handle',
      campaignTitle: 'Campaign',
      kind: 'Kind',
      grossPaise: 'Gross (₹)',
      commissionPaise: 'Commission (₹)',
      tdsSection: 'TDS section',
      tdsPaise: 'TDS (₹)',
      netPaise: 'Net (₹)',
      status: 'Status',
      expectedAt: 'Expected',
      paidAt: 'Paid at',
      utr: 'UTR',
      provider: 'Provider',
      batchId: 'Batch',
    },
    defaults: ['creatorName', 'campaignTitle', 'grossPaise', 'commissionPaise', 'tdsPaise', 'netPaise', 'status', 'expectedAt', 'paidAt', 'utr'],
  },
};

const PAISE_FIELDS = new Set(['budgetPaise', 'productValuePaise', 'ratePaise', 'grossPaise', 'commissionPaise', 'tdsPaise', 'netPaise']);

function rangeStart(range?: string): Date | undefined {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : undefined;
  return days ? new Date(Date.now() - days * 86_400_000) : undefined;
}

function filterStr(filters: ExportInput['filters'], key: string): string | undefined {
  const v = filters?.[key];
  return typeof v === 'string' && v.length ? v : undefined;
}

function display(field: string, v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (PAISE_FIELDS.has(field)) return Number(v) / 100;
  if (v instanceof Date) return v.toISOString().slice(0, field === 'deadline' || field === 'expectedAt' ? 10 : 19).replace('T', ' ');
  if (typeof v === 'bigint') return Number(v);
  return v;
}

@Injectable()
export class ExportsService {
  private readonly log = new Logger(ExportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly brandPrisma: BrandPrismaService,
    private readonly crypto: CryptoService,
    private readonly storage: StorageService,
    private readonly queue: QueueService,
    private readonly jobs: JobsService,
    private readonly audit: AuditService,
    private readonly documents: DocumentsService,
  ) {}

  resolveFields(scope: Scope, requested: string[], user: AuthUser): { fields: string[]; includesContact: boolean } {
    const def = EXPORT_SCOPES[scope];
    const list = requested.length ? [...new Set(requested)] : def.defaults;
    const unknown = list.filter((f) => !(f in def.fields));
    if (unknown.length) throw new AppError('FIELD_NOT_ALLOWED', 'Some fields are not exportable for this scope', 400, { fields: unknown });
    const includesContact = list.some((f) => CONTACT_FIELDS.includes(f));
    if (includesContact) {
      if (!def.contactFields) throw new AppError('FIELD_NOT_ALLOWED', 'Contact fields are never exportable for this scope', 400);
      if (!user.permissions.includes('creator.read_contact')) throw new AppError('FORBIDDEN', 'Exporting contact details requires creator.read_contact', 403);
    }
    return { fields: list, includesContact };
  }

  async request(user: AuthUser, input: ExportInput, ip?: string): Promise<{ jobId: string }> {
    const def = EXPORT_SCOPES[input.scope];
    if (user.kind !== def.kind) throw new AppError('FORBIDDEN', 'This export scope is not available to you', 403);
    if (!user.permissions.includes(def.permission)) throw new AppError('FORBIDDEN', `Missing permission ${def.permission}`, 403);
    if (def.kind === 'brand_member' && !user.brandId) throw new AppError('BRAND_REQUIRED', 'Brand membership required', 403);
    if (def.kind === 'brand_member' && input.filters?.campaignId) {
      const owns = await this.prisma.campaign.count({ where: { id: String(input.filters.campaignId), brandId: user.brandId! } });
      if (!owns) throw new AppError('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    }
    const { fields, includesContact } = this.resolveFields(input.scope, input.fields, user);
    if (includesContact && !input.reasonCode) throw new AppError('REASON_REQUIRED', 'A reasonCode is required to export contact details', 400);
    const payload = { scope: input.scope, format: input.format, range: input.range, fields, filters: input.filters ?? {}, brandId: user.brandId ?? null, userId: user.userId, includesContact };
    const { jobId } = await this.jobs.create(`export.${input.scope}`, user.userId, payload, 'export');
    await this.queue.enqueue('export', 'export', { ...payload, jobId }, { jobId: `export-${jobId}` });
    await this.audit.record({
      actorId: user.userId,
      action: includesContact ? 'creator.contact.export' : 'export.request',
      entityType: 'export',
      entityId: jobId,
      orgId: user.brandId ?? null,
      reasonCode: input.reasonCode ?? null,
      after: { scope: input.scope, format: input.format, fields },
      ip,
    });
    return { jobId };
  }

  async handle(data: { jobId: string; scope: Scope; format: 'xlsx' | 'csv' | 'pdf'; range?: string; fields: string[]; filters: Record<string, unknown>; brandId: string | null; userId: string; includesContact: boolean }) {
    try {
      const def = EXPORT_SCOPES[data.scope];
      const fields = data.fields.filter((f) => f in def.fields && (def.contactFields ? true : !CONTACT_FIELDS.includes(f)));
      if (def.kind === 'brand_member' && !data.brandId) throw new Error('brand export without brandId');
      const headers = fields.map((f) => def.fields[f]!);
      const stamp = new Date().toISOString().slice(0, 10);
      const fileBase = `${data.scope}-${stamp}`;
      let key: string;
      if (data.format === 'pdf') {
        const rows: unknown[][] = [];
        for await (const batch of this.rows(data)) {
          for (const r of batch) {
            if (rows.length >= PDF_ROW_CAP) break;
            rows.push(fields.map((f) => sanitizeCell(display(f, r[f]))));
          }
          if (rows.length >= PDF_ROW_CAP) break;
        }
        const pdf = await this.documents.renderTablePdf(`${def.title} export`, `${rows.length} rows · ${stamp}${rows.length >= PDF_ROW_CAP ? ' · truncated, use XLSX for full data' : ''}`, headers, rows);
        key = `exports/${data.userId}/${randomUUID()}/${fileBase}.pdf`;
        await this.storage.putObject('private', key, pdf, 'application/pdf');
      } else {
        const dir = await mkdtemp(path.join(tmpdir(), 'velvet-export-'));
        const file = path.join(dir, `${fileBase}.${data.format}`);
        try {
          if (data.format === 'xlsx') {
            const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ filename: file, useStyles: true, useSharedStrings: false });
            const ws = wb.addWorksheet(def.title, { views: [{ state: 'frozen', ySplit: 1 }] });
            ws.columns = fields.map((f, i) => ({ header: headers[i], key: f, width: Math.min(40, Math.max(12, headers[i]!.length + 4)) }));
            ws.getRow(1).font = { bold: true };
            ws.getRow(1).commit();
            for await (const batch of this.rows(data)) {
              for (const r of batch) ws.addRow(fields.map((f) => sanitizeCell(display(f, r[f])))).commit();
            }
            ws.commit();
            await wb.commit();
          } else {
            const out = createWriteStream(file, { encoding: 'utf8' });
            out.write('﻿');
            out.write(csvRow(headers));
            for await (const batch of this.rows(data)) {
              for (const r of batch) {
                if (!out.write(csvRow(fields.map((f) => display(f, r[f]))))) await once(out, 'drain');
              }
            }
            out.end();
            await once(out, 'finish');
          }
          const body = await readFile(file);
          key = `exports/${data.userId}/${randomUUID()}/${fileBase}.${data.format}`;
          await this.storage.putObject(
            'private',
            key,
            body,
            data.format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv; charset=utf-8',
          );
        } finally {
          await rm(dir, { recursive: true, force: true }).catch(() => undefined);
        }
      }
      await this.jobs.complete(data.jobId, key);
      return { key };
    } catch (err) {
      await this.jobs.fail(data.jobId, err);
      throw err;
    }
  }

  private async *rows(data: { scope: Scope; range?: string; filters: Record<string, unknown>; brandId: string | null; fields: string[]; includesContact: boolean }): AsyncGenerator<Row[]> {
    const since = rangeStart(data.range);
    const filters = data.filters as ExportInput['filters'];
    let cursor: string | undefined;
    for (;;) {
      const page = await this.page(data, since, filters, cursor);
      if (!page.rows.length) return;
      yield page.rows;
      if (page.rows.length < PAGE || !page.next) return;
      cursor = page.next;
    }
  }

  private cursorArgs(cursor?: string) {
    return cursor ? { cursor: { id: cursor }, skip: 1 } : {};
  }

  private async page(
    data: { scope: Scope; brandId: string | null; includesContact: boolean },
    since: Date | undefined,
    filters: ExportInput['filters'],
    cursor?: string,
  ): Promise<{ rows: Row[]; next?: string }> {
    switch (data.scope) {
      case 'brand_campaign': {
        const items = await this.brandPrisma.campaign.findMany({
          where: {
            brandId: data.brandId!,
            deletedAt: null,
            ...(since ? { createdAt: { gte: since } } : {}),
            ...(filterStr(filters, 'status') ? { status: filterStr(filters, 'status') as 'live' } : {}),
            ...(filterStr(filters, 'campaignId') ? { id: filterStr(filters, 'campaignId') } : {}),
          },
          orderBy: { id: 'asc' },
          take: PAGE,
          ...this.cursorArgs(cursor),
          select: { id: true, title: true, type: true, contentType: true, status: true, budgetPaise: true, productValuePaise: true, slots: true, slotsFilled: true, applicantsCount: true, deadline: true, publishedAt: true, createdAt: true },
        });
        return { rows: items, next: items.at(-1)?.id };
      }
      case 'brand_applicants': {
        const items = await this.brandPrisma.application.findMany({
          where: {
            campaign: { brandId: data.brandId! },
            ...(since ? { appliedAt: { gte: since } } : {}),
            ...(filterStr(filters, 'campaignId') ? { campaignId: filterStr(filters, 'campaignId') } : {}),
            ...(filterStr(filters, 'status') ? { status: filterStr(filters, 'status') as 'applied' } : {}),
          },
          orderBy: { id: 'asc' },
          take: PAGE,
          ...this.cursorArgs(cursor),
          select: {
            id: true,
            status: true,
            appliedAt: true,
            liveLink: true,
            campaign: { select: { title: true } },
            creator: { select: { name: true, handle: true, tier: true, categoryKey: true, city: true, state: true, followers: true, engagementRate: true, avgViews: true, trustScore: true, trustBand: true } },
          },
        });
        return {
          rows: items.map((a) => ({
            applicationId: a.id,
            campaignTitle: a.campaign.title,
            status: a.status,
            appliedAt: a.appliedAt,
            liveLink: a.liveLink,
            creatorName: a.creator.name,
            handle: a.creator.handle,
            tier: a.creator.tier,
            category: a.creator.categoryKey,
            city: a.creator.city,
            state: a.creator.state,
            followers: a.creator.followers,
            engagementRate: a.creator.engagementRate,
            avgViews: a.creator.avgViews,
            trustScore: a.creator.trustScore,
            trustBand: a.creator.trustBand,
          })),
          next: items.at(-1)?.id,
        };
      }
      case 'admin_creators': {
        const items = await this.prisma.creator.findMany({
          where: {
            deletedAt: null,
            ...(since ? { createdAt: { gte: since } } : {}),
            ...(filterStr(filters, 'tier') ? { tier: filterStr(filters, 'tier') as 'nano' } : {}),
            ...(filterStr(filters, 'category') ? { categoryKey: filterStr(filters, 'category') } : {}),
            ...(filterStr(filters, 'state') ? { state: filterStr(filters, 'state') } : {}),
            ...(filterStr(filters, 'city') ? { city: filterStr(filters, 'city') } : {}),
            ...(filterStr(filters, 'kycStatus') ? { kycStatus: filterStr(filters, 'kycStatus') as 'verified' } : {}),
          },
          orderBy: { id: 'asc' },
          take: PAGE,
          ...this.cursorArgs(cursor),
          select: {
            id: true,
            name: true,
            handle: true,
            categoryKey: true,
            tier: true,
            city: true,
            state: true,
            followers: true,
            engagementRate: true,
            avgViews: true,
            trustScore: true,
            trustBand: true,
            ratePaise: true,
            kycStatus: true,
            premium: true,
            collabs: true,
            createdAt: true,
          },
        });
        const contacts = new Map<string, { email?: string | null; phone?: string | null; whatsapp?: string | null }>();
        if (data.includesContact && items.length) {
          const rows = await this.prisma.creatorContact.findMany({ where: { creatorId: { in: items.map((c) => c.id) } }, select: { creatorId: true, emailEnc: true, phoneEnc: true, whatsappEnc: true } });
          for (const r of rows) {
            contacts.set(r.creatorId, {
              email: await this.crypto.decryptNullable(r.emailEnc),
              phone: await this.crypto.decryptNullable(r.phoneEnc),
              whatsapp: await this.crypto.decryptNullable(r.whatsappEnc),
            });
          }
        }
        return {
          rows: items.map((c) => ({ ...c, category: c.categoryKey, ...(data.includesContact ? (contacts.get(c.id) ?? {}) : {}) })),
          next: items.at(-1)?.id,
        };
      }
      case 'admin_campaigns': {
        const items = await this.prisma.campaign.findMany({
          where: {
            deletedAt: null,
            ...(since ? { createdAt: { gte: since } } : {}),
            ...(filterStr(filters, 'status') ? { status: filterStr(filters, 'status') as 'live' } : {}),
            ...(filterStr(filters, 'brandId') ? { brandId: filterStr(filters, 'brandId') } : {}),
          },
          orderBy: { id: 'asc' },
          take: PAGE,
          ...this.cursorArgs(cursor),
          include: { brand: { select: { name: true } } },
        });
        return { rows: items.map((c) => ({ ...c, brandName: c.brand.name })), next: items.at(-1)?.id };
      }
      case 'admin_payouts': {
        const items = await this.prisma.payout.findMany({
          where: {
            ...(since ? { createdAt: { gte: since } } : {}),
            ...(filterStr(filters, 'status') ? { status: filterStr(filters, 'status') as 'paid' } : {}),
            ...(filterStr(filters, 'batchId') ? { batchId: filterStr(filters, 'batchId') } : {}),
          },
          orderBy: { id: 'asc' },
          take: PAGE,
          ...this.cursorArgs(cursor),
          include: { creator: { select: { name: true, handle: true } } },
        });
        return { rows: items.map((p) => ({ ...p, creatorName: p.creator.name, handle: p.creator.handle })), next: items.at(-1)?.id };
      }
      default:
        return { rows: [] };
    }
  }
}
