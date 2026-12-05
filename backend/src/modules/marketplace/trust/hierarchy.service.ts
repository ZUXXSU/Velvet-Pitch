import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { requireBrand } from '../access.js';
import { PAGE_SUMMARY_SELECT, toPageSummary } from '../mappers.js';
import { isPrismaUniqueViolation } from '../marketplace.util.js';
import { PagesService, slugify } from '../pages/pages.service.js';
import type { PageAccountBody } from '../pages/pages.schemas.js';
import type { AdminPageUpdateBody, AdminPagesQuery, BranchRequestBody, BranchRequestsQuery, DecisionBody, MasterPageCreateBody } from './trust.schemas.js';

const REQUEST_SELECT = {
  id: true,
  status: true,
  message: true,
  reason: true,
  decidedByType: true,
  decidedById: true,
  createdAt: true,
  decidedAt: true,
  brandId: true,
  page: { select: PAGE_SUMMARY_SELECT },
  master: { select: PAGE_SUMMARY_SELECT },
  brand: { select: { id: true, name: true } },
} satisfies Prisma.BranchRequestSelect;

type RequestRow = Prisma.BranchRequestGetPayload<{ select: typeof REQUEST_SELECT }>;

function toRequest(r: RequestRow) {
  return {
    id: r.id,
    page: toPageSummary(r.page),
    master: toPageSummary(r.master),
    requestedByBrand: { id: r.brand.id, name: r.brand.name },
    message: r.message ?? null,
    status: r.status,
    decidedBy: r.decidedById ? { kind: r.decidedByType as 'admin' | 'master_owner', id: r.decidedById } : null,
    reason: r.reason ?? null,
    createdAt: r.createdAt.toISOString(),
    decidedAt: r.decidedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class HierarchyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pages: PagesService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  async branches(slug: string, query: { cursor?: string; limit: number }) {
    const master = await this.prisma.brandPage.findFirst({ where: { slug: slug.toLowerCase(), ...this.pages.pageVisibleWhere() }, select: { id: true } });
    if (!master) throw AppError.notFound('Page');
    const rows = await this.prisma.brandPage.findMany({
      where: { parentPageId: master.id, kind: 'branch', ...this.pages.pageVisibleWhere(), ...(query.cursor ? { id: { gt: query.cursor } } : {}) },
      orderBy: { id: 'asc' },
      take: query.limit + 1,
      select: PAGE_SUMMARY_SELECT,
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { data: items.map(toPageSummary), meta: { nextCursor: more ? (items[items.length - 1]?.id ?? null) : null, limit: query.limit } };
  }

  async branchCampaigns(user: AuthUser | undefined, slug: string, query: { cursor?: string; limit: number }) {
    const master = await this.prisma.brandPage.findFirst({ where: { slug: slug.toLowerCase(), ...this.pages.pageVisibleWhere() }, select: { id: true } });
    if (!master) throw AppError.notFound('Page');
    return this.pages.campaignsWhere(user, { page: { parentPageId: master.id, kind: 'branch' } }, query);
  }

  async request(user: AuthUser, pageId: string, body: BranchRequestBody, ip?: string) {
    const actor = requireBrand(user);
    const link = await this.prisma.brandPageAccount.findUnique({
      where: { pageId_brandId: { pageId, brandId: actor.brandId } },
      select: { role: true, page: { select: { kind: true, parentPageId: true, deletedAt: true, status: true } } },
    });
    if (!link || link.page.deletedAt || link.page.status !== 'active') throw AppError.notFound('Page');
    if (link.role !== 'owner') throw new AppError('PAGE_ROLE_FORBIDDEN', 'Only page owners can request a branch', 403);
    if (link.page.kind !== 'independent') throw AppError.conflict('ALREADY_BRANCH', 'Only independent pages can become a branch');
    const master = await this.prisma.brandPage.findFirst({ where: { id: body.masterPageId, deletedAt: null, status: 'active' }, select: { kind: true } });
    if (!master || master.kind === 'branch' || body.masterPageId === pageId) throw new AppError('NOT_A_MASTER', 'Branches can only be added under a master or independent page', 422);
    const pending = await this.prisma.branchRequest.count({ where: { pageId, status: 'pending' } });
    if (pending) throw AppError.conflict('REQUEST_PENDING', 'A branch request for this page is already pending');
    const row = await this.prisma.branchRequest.create({
      data: { id: randomUUID(), pageId, masterPageId: body.masterPageId, brandId: actor.brandId, message: body.message ?? null },
      select: REQUEST_SELECT,
    });
    await this.audit.record({ actorId: user.userId, action: 'branch_request.create', entityType: 'branch_request', entityId: row.id, ip, data: { pageId, masterPageId: body.masterPageId } });
    return toRequest(row);
  }

  async listForBrand(user: AuthUser) {
    const actor = requireBrand(user);
    const rows = await this.prisma.branchRequest.findMany({
      where: { OR: [{ brandId: actor.brandId }, { master: { accounts: { some: { brandId: actor.brandId, role: 'owner' } } } }] },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: REQUEST_SELECT,
    });
    return { data: rows.map((r) => ({ ...toRequest(r), direction: r.brandId === actor.brandId ? 'outgoing' : 'incoming' })) };
  }

  async listForAdmin(query: BranchRequestsQuery) {
    const { page, pageSize, skip } = parsePage(query);
    const where: Prisma.BranchRequestWhereInput = query.status ? { status: query.status } : {};
    const [rows, total] = await Promise.all([
      this.prisma.branchRequest.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: pageSize, select: REQUEST_SELECT }),
      this.prisma.branchRequest.count({ where }),
    ]);
    return toPage(rows.map(toRequest), total, page, pageSize);
  }

  async decideAsBrand(user: AuthUser, id: string, approve: boolean, body: DecisionBody, ip?: string) {
    const actor = requireBrand(user);
    const req = await this.prisma.branchRequest.findUnique({ where: { id }, select: { masterPageId: true } });
    if (!req) throw AppError.notFound('Branch request');
    const owner = await this.prisma.brandPageAccount.findUnique({ where: { pageId_brandId: { pageId: req.masterPageId, brandId: actor.brandId } }, select: { role: true } });
    if (owner?.role !== 'owner') throw AppError.notFound('Branch request');
    return this.decide(id, approve, body, 'master_owner', user.userId, ip);
  }

  async decide(id: string, approve: boolean, body: DecisionBody, by: 'admin' | 'master_owner', actorId: string, ip?: string) {
    if (!approve && !body.reason) throw AppError.badRequest('VALIDATION_FAILED', 'A reason is required to reject');
    const req = await this.prisma.branchRequest.findUnique({ where: { id }, select: { status: true, pageId: true, masterPageId: true, brandId: true } });
    if (!req) throw AppError.notFound('Branch request');
    if (req.status !== 'pending') throw AppError.conflict('ALREADY_DECIDED', 'This request has already been decided');
    await this.prisma.$transaction(async (tx) => {
      await tx.branchRequest.update({
        where: { id },
        data: { status: approve ? 'approved' : 'rejected', decidedByType: by, decidedById: actorId, reason: body.reason ?? null, decidedAt: new Date() },
      });
      if (approve) await tx.brandPage.update({ where: { id: req.pageId }, data: { kind: 'branch', parentPageId: req.masterPageId } });
    });
    await this.audit.record({ actorId, action: approve ? 'branch_request.approve' : 'branch_request.reject', entityType: 'branch_request', entityId: id, ip, data: { by } });
    const owners = await this.prisma.brandMember.findMany({ where: { brandId: req.brandId, role: 'owner', removedAt: null }, select: { userId: true } });
    for (const o of owners) {
      await this.notifications.notify(o.userId, {
        type: 'system',
        title: approve ? 'Branch request approved' : 'Branch request rejected',
        body: approve ? 'Your page now appears as a branch of the master page.' : `Your branch request was rejected: ${body.reason}`,
        deepLink: '/pages',
      });
    }
    const row = await this.prisma.branchRequest.findUniqueOrThrow({ where: { id }, select: REQUEST_SELECT });
    return toRequest(row);
  }

  private adminSelect = {
    ...PAGE_SUMMARY_SELECT,
    status: true,
    bio: true,
    website: true,
    socials: true,
    coverUrl: true,
    createdAt: true,
    accounts: { orderBy: { addedAt: 'asc' }, select: { brandId: true, role: true, brand: { select: { name: true, tier: true } } } },
  } satisfies Prisma.BrandPageSelect;

  private async toAdmin(row: Prisma.BrandPageGetPayload<{ select: HierarchyService['adminSelect'] }>) {
    const reportsOpen = await this.prisma.report.count({ where: { targetType: 'page', targetId: row.id, status: 'open' } });
    return {
      ...toPageSummary({ ...row, accounts: row.accounts.filter((a) => a.role === 'owner').slice(0, 1) }),
      status: row.status,
      bio: row.bio ?? null,
      website: row.website ?? null,
      socials: row.socials,
      coverUrl: row.coverUrl ?? null,
      createdAt: row.createdAt.toISOString(),
      accounts: row.accounts.map((a) => ({ brandId: a.brandId, name: a.brand.name, role: a.role })),
      reportsOpen,
    };
  }

  async adminList(query: AdminPagesQuery) {
    const { page, pageSize, skip } = parsePage(query);
    const where: Prisma.BrandPageWhereInput = {
      deletedAt: null,
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { OR: [{ name: { contains: query.q, mode: 'insensitive' } }, { slug: { contains: query.q.toLowerCase() } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.brandPage.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: pageSize, select: this.adminSelect }),
      this.prisma.brandPage.count({ where }),
    ]);
    return toPage(await Promise.all(rows.map((r) => this.toAdmin(r))), total, page, pageSize);
  }

  async adminGet(id: string) {
    const row = await this.prisma.brandPage.findFirst({ where: { id, deletedAt: null }, select: this.adminSelect });
    if (!row) throw AppError.notFound('Page');
    return this.toAdmin(row);
  }

  async createMaster(user: AuthUser, body: MasterPageCreateBody, ip?: string) {
    if (!(await this.prisma.category.count({ where: { key: body.categoryKey } }))) throw AppError.badRequest('VALIDATION_FAILED', 'Unknown category');
    const nameKey = await this.pages.assertNameFree(body.name);
    const clash = await this.prisma.brandPage.count({ where: { nameKey, deletedAt: null, kind: 'master' } });
    if (clash) throw AppError.conflict('NAME_RESERVED', 'A master page with this name already exists');
    const id = randomUUID();
    try {
      await this.prisma.brandPage.create({
        data: {
          id,
          slug: body.slug ?? slugify(body.name),
          name: body.name,
          nameKey,
          kind: 'master',
          categoryKey: body.categoryKey,
          bio: body.bio ?? null,
          website: body.website ?? null,
          socials: body.socials ?? {},
          verified: true,
        },
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err)) throw AppError.conflict('SLUG_TAKEN', 'This page handle is already taken');
      throw err;
    }
    await this.audit.record({ actorId: user.userId, action: 'brand_page.create_master', entityType: 'brand_page', entityId: id, ip, data: { name: body.name } });
    return this.adminGet(id);
  }

  async adminUpdate(user: AuthUser, id: string, body: AdminPageUpdateBody, ip?: string) {
    const page = await this.prisma.brandPage.findFirst({ where: { id, deletedAt: null }, select: { kind: true } });
    if (!page) throw AppError.notFound('Page');
    let nameKey: string | undefined;
    if (body.name !== undefined) {
      nameKey = await this.pages.assertNameFree(body.name, id);
      if (page.kind === 'master') {
        const dup = await this.prisma.brandPage.count({ where: { nameKey, deletedAt: null, id: { not: id } } });
        if (dup) throw AppError.conflict('NAME_RESERVED', 'Another page already uses this name');
      }
    }
    try {
      await this.prisma.brandPage.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name, nameKey } : {}),
          ...(body.slug !== undefined ? { slug: body.slug } : {}),
          ...(body.bio !== undefined ? { bio: body.bio } : {}),
          ...(body.website !== undefined ? { website: body.website } : {}),
          ...(body.socials !== undefined ? { socials: body.socials } : {}),
          ...(body.verified !== undefined ? { verified: body.verified } : {}),
        },
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err)) throw AppError.conflict('SLUG_TAKEN', 'This page handle is already taken');
      throw err;
    }
    await this.audit.record({ actorId: user.userId, action: 'brand_page.admin_update', entityType: 'brand_page', entityId: id, ip, data: { fields: Object.keys(body) } });
    return this.adminGet(id);
  }

  async adminSetAccount(user: AuthUser, id: string, body: PageAccountBody, ip?: string) {
    await this.adminGet(id);
    const brand = await this.prisma.brand.findFirst({ where: { id: body.brandId, deletedAt: null }, select: { id: true } });
    if (!brand) throw AppError.notFound('Brand');
    await this.prisma.brandPageAccount.upsert({
      where: { pageId_brandId: { pageId: id, brandId: body.brandId } },
      create: { pageId: id, brandId: body.brandId, role: body.role, addedById: user.userId },
      update: { role: body.role },
    });
    await this.audit.record({ actorId: user.userId, action: 'brand_page.admin_account_set', entityType: 'brand_page', entityId: id, ip, data: body });
    return this.adminGet(id);
  }
}
