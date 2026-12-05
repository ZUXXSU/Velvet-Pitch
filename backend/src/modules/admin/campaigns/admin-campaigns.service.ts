import type { Prisma } from '../../../generated/prisma/client.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { StorageService } from '../../../infra/cloud/storage/storage.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import type {
  AdminCampaignCreate,
  AdminCampaignPatch,
  AdminCampaignQuery,
  CampaignRequestApiStatus,
  CampaignRequestPatch,
  CampaignRequestQuery,
} from '../admin.schemas.js';
import { CAMPAIGN_INCLUDE, pageMeta, parseSort, toBrandSummary, toCampaign, type CampaignRow } from '../admin.mappers.js';

type CampaignOrderBy = Prisma.CampaignOrderByWithRelationInput | Prisma.CampaignOrderByWithRelationInput[];
type CampaignWhere = Prisma.CampaignWhereInput;
type Tx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];
type CampaignStatus = 'draft' | 'pending_review' | 'live' | 'paused' | 'completed' | 'cancelled';
type DbRequestStatus = 'new' | 'in_progress' | 'converted' | 'rejected';

const CAMPAIGN_SORT = ['createdAt', 'deadline', 'publishedAt', 'title', 'applicantsCount'] as const;
const DEFAULT_CREDIT_COST = 25;

const TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ['pending_review', 'live', 'cancelled'],
  pending_review: ['draft', 'live', 'cancelled'],
  live: ['paused', 'completed', 'cancelled'],
  paused: ['live', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const REQUEST_STATUS_TO_DB: Record<CampaignRequestApiStatus, DbRequestStatus> = {
  new: 'new',
  in_progress: 'in_progress',
  converted: 'converted',
  rejected: 'rejected',
};
const REQUEST_STATUS_FROM_DB: Record<DbRequestStatus, CampaignRequestApiStatus> = {
  new: 'new',
  in_progress: 'in_progress',
  converted: 'converted',
  rejected: 'rejected',
};

@Injectable()
export class AdminCampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  async list(q: AdminCampaignQuery) {
    const and: CampaignWhere[] = [{ deletedAt: null }];
    if (q.q) and.push({ OR: [{ title: { contains: q.q, mode: 'insensitive' } }, { brand: { name: { contains: q.q, mode: 'insensitive' } } }] });
    if (q.brandId) and.push({ brandId: q.brandId });
    if (q.status) and.push({ status: q.status });
    if (q.type) and.push({ type: q.type });
    if (q.managed !== undefined) and.push({ managedByVelvet: q.managed });
    const where: CampaignWhere = { AND: and };
    const { field, dir } = parseSort(q.sort, CAMPAIGN_SORT, 'createdAt');
    const [rows, total] = await Promise.all([
      this.prisma.campaign.findMany({
        where,
        orderBy: [{ [field]: field === 'publishedAt' ? { sort: dir, nulls: 'last' } : dir }, { id: 'asc' }] as CampaignOrderBy,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: CAMPAIGN_INCLUDE,
      }),
      this.prisma.campaign.count({ where }),
    ]);
    return { data: rows.map((c) => toCampaign(c as unknown as CampaignRow)), meta: pageMeta(q.page, q.pageSize, total) };
  }

  async get(id: string) {
    const c = await this.prisma.campaign.findFirst({ where: { id, deletedAt: null }, include: CAMPAIGN_INCLUDE });
    if (!c) throw new AppError('NOT_FOUND', 'Campaign not found', 404);
    const byStatus = await this.prisma.application.groupBy({ by: ['status'], where: { campaignId: id }, _count: { _all: true } });
    return {
      ...toCampaign(c as unknown as CampaignRow),
      applicationsByStatus: Object.fromEntries(byStatus.map((g) => [g.status, g._count._all])),
    };
  }

  async create(body: AdminCampaignCreate, actor: AuthUser, ip?: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: body.brandId, deletedAt: null }, select: { id: true, status: true } });
    if (!brand) throw new AppError('BRAND_NOT_FOUND', 'Brand not found', 404);
    if (brand.status === 'suspended') throw new AppError('BRAND_SUSPENDED', 'Brand is suspended', 422);
    this.assertMoney(body.type, body.budgetPaise ?? null, body.productValuePaise ?? null);
    await this.assertCriteria(body.criteria.category ?? null, body.criteria.languages);
    if (body.publish && !actor.permissions.includes('campaign.publish')) {
      throw new AppError('FORBIDDEN', 'Missing permission campaign.publish', 403);
    }
    if (body.campaignRequestId) {
      const req = await this.prisma.campaignRequest.findUnique({ where: { id: body.campaignRequestId }, select: { brandId: true, campaignId: true } });
      if (!req || req.brandId !== body.brandId) throw new AppError('INVALID_REQUEST', 'Campaign request does not belong to this brand', 422);
      if (req.campaignId) throw new AppError('REQUEST_ALREADY_CONVERTED', 'Campaign request already has a campaign', 409);
    }

    const now = new Date();
    const campaign = await this.prisma.$transaction(async (tx) => {
      const c = await tx.campaign.create({
        data: {
          brandId: body.brandId,
          title: body.title,
          coverKey: body.coverKey ?? null,
          coverUrl: body.coverKey ? this.storage.publicUrl(body.coverKey) : null,
          type: body.type,
          contentType: body.contentType,
          budgetPaise: body.budgetPaise != null ? BigInt(body.budgetPaise) : null,
          productValuePaise: body.productValuePaise != null ? BigInt(body.productValuePaise) : null,
          slots: body.slots,
          deadline: new Date(`${body.deadline}T00:00:00.000Z`),
          guidelines: body.guidelines,
          creditCost: body.creditCost ?? DEFAULT_CREDIT_COST,
          managedByVelvet: true,
          createdById: actor.userId,
          status: body.publish ? 'live' : 'draft',
          publishedAt: body.publish ? now : null,
        },
      });
      await this.writeChildren(tx, c.id, body.deliverables, body.criteria);
      await tx.delegationRule.create({
        data: { campaignId: c.id, delegateToVelvet: body.delegateToVelvet ?? true, updatedById: actor.userId },
      });
      if (body.campaignRequestId) {
        await tx.campaignRequest.update({
          where: { id: body.campaignRequestId },
          data: { campaignId: c.id, status: 'converted', handledById: actor.userId },
        });
      }
      return c;
    });

    await this.audit.record({
      actorId: actor.userId,
      action: 'campaign.create_on_behalf',
      entityType: 'campaign',
      entityId: campaign.id,
      after: { brandId: body.brandId, title: body.title, status: campaign.status, campaignRequestId: body.campaignRequestId },
      ip,
    });
    await this.notifyBrandOwners(body.brandId, {
      title: 'Velvet Pitch created a campaign for you',
      body: `"${body.title}" was ${body.publish ? 'published' : 'drafted'} by the Velvet Pitch team.`,
      deepLink: `/campaigns/view/?id=${campaign.id}`,
    });
    return this.get(campaign.id);
  }

  async patch(id: string, body: AdminCampaignPatch, actor: AuthUser, ip?: string) {
    const before = await this.prisma.campaign.findFirst({ where: { id, deletedAt: null }, include: CAMPAIGN_INCLUDE });
    if (!before) throw new AppError('NOT_FOUND', 'Campaign not found', 404);
    const type = body.type ?? before.type;
    const budget = body.budgetPaise !== undefined ? body.budgetPaise : before.budgetPaise != null ? Number(before.budgetPaise) : null;
    const product =
      body.productValuePaise !== undefined ? body.productValuePaise : before.productValuePaise != null ? Number(before.productValuePaise) : null;
    this.assertMoney(type, budget, product);
    if (body.criteria) await this.assertCriteria(body.criteria.category ?? null, body.criteria.languages);
    if (body.slots !== undefined && body.slots < before.slotsFilled) {
      throw new AppError('SLOTS_BELOW_FILLED', `Slots cannot be below already filled slots (${before.slotsFilled})`, 422);
    }

    let statusPatch: { status?: CampaignStatus; publishedAt?: Date; pausedAt?: Date | null; closedAt?: Date } = {};
    if (body.status && body.status !== before.status) {
      const from = before.status as CampaignStatus;
      if (!TRANSITIONS[from].includes(body.status)) {
        throw new AppError('INVALID_TRANSITION', `Cannot move campaign from ${from} to ${body.status}`, 409);
      }
      if (body.status === 'live' && !actor.permissions.includes('campaign.publish')) {
        throw new AppError('FORBIDDEN', 'Missing permission campaign.publish', 403);
      }
      const now = new Date();
      statusPatch = {
        status: body.status,
        ...(body.status === 'live' && !before.publishedAt ? { publishedAt: now } : {}),
        ...(body.status === 'live' ? { pausedAt: null } : {}),
        ...(body.status === 'paused' ? { pausedAt: now } : {}),
        ...(body.status === 'completed' || body.status === 'cancelled' ? { closedAt: now } : {}),
      };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.campaign.update({
        where: { id },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.coverKey !== undefined
            ? { coverKey: body.coverKey, coverUrl: body.coverKey ? this.storage.publicUrl(body.coverKey) : null }
            : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.contentType !== undefined ? { contentType: body.contentType } : {}),
          ...(body.budgetPaise !== undefined ? { budgetPaise: body.budgetPaise != null ? BigInt(body.budgetPaise) : null } : {}),
          ...(body.productValuePaise !== undefined
            ? { productValuePaise: body.productValuePaise != null ? BigInt(body.productValuePaise) : null }
            : {}),
          ...(body.slots !== undefined ? { slots: body.slots } : {}),
          ...(body.deadline !== undefined ? { deadline: new Date(`${body.deadline}T00:00:00.000Z`) } : {}),
          ...(body.guidelines !== undefined ? { guidelines: body.guidelines, guidelinesMasked: false } : {}),
          ...(body.creditCost !== undefined ? { creditCost: body.creditCost } : {}),
          ...statusPatch,
        },
      });
      if (body.deliverables || body.criteria) {
        await this.writeChildren(tx, id, body.deliverables, body.criteria, true);
      }
      if (body.delegateToVelvet !== undefined) {
        await tx.delegationRule.upsert({
          where: { campaignId: id },
          update: { delegateToVelvet: body.delegateToVelvet, updatedById: actor.userId },
          create: { campaignId: id, delegateToVelvet: body.delegateToVelvet, updatedById: actor.userId },
        });
      }
    });

    await this.audit.record({
      actorId: actor.userId,
      action: body.status && body.status !== before.status ? `campaign.status.${body.status}` : 'campaign.update',
      entityType: 'campaign',
      entityId: id,
      before: { status: before.status, title: before.title, slots: before.slots },
      after: { ...body },
      ip,
    });
    return this.get(id);
  }


  async listRequests(q: CampaignRequestQuery) {
    const where = {
      ...(q.status ? { status: REQUEST_STATUS_TO_DB[q.status] } : {}),
      ...(q.brandId ? { brandId: q.brandId } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.campaignRequest.findMany({
        where,
        orderBy: [{ createdAt: q.sort === 'createdAt' ? 'asc' : 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          brand: { select: { id: true, name: true, logoUrl: true, coverUrl: true, categoryKey: true, city: true, verified: true, rating: true } },
          campaign: { select: { id: true, title: true, status: true } },
        },
      }),
      this.prisma.campaignRequest.count({ where }),
    ]);
    return { data: rows.map((r) => this.toRequest(r)), meta: pageMeta(q.page, q.pageSize, total) };
  }

  async patchRequest(id: string, body: CampaignRequestPatch, actor: AuthUser, ip?: string) {
    const req = await this.prisma.campaignRequest.findUnique({ where: { id } });
    if (!req) throw new AppError('NOT_FOUND', 'Campaign request not found', 404);
    if (body.campaignId) {
      const c = await this.prisma.campaign.findFirst({ where: { id: body.campaignId, deletedAt: null }, select: { brandId: true } });
      if (!c || c.brandId !== req.brandId) throw new AppError('INVALID_CAMPAIGN', 'Campaign does not belong to the requesting brand', 422);
      const taken = await this.prisma.campaignRequest.findFirst({ where: { campaignId: body.campaignId, NOT: { id } }, select: { id: true } });
      if (taken) throw new AppError('CAMPAIGN_ALREADY_LINKED', 'Campaign is already linked to another request', 409);
    }
    const status = REQUEST_STATUS_TO_DB[body.status];
    const updated = await this.prisma.campaignRequest.update({
      where: { id },
      data: {
        status,
        handledById: actor.userId,
        ...(body.campaignId !== undefined ? { campaignId: body.campaignId } : {}),
        ...(body.note !== undefined ? { note: body.note } : {}),
      },
      include: {
        brand: { select: { id: true, name: true, logoUrl: true, coverUrl: true, categoryKey: true, city: true, verified: true, rating: true } },
        campaign: { select: { id: true, title: true, status: true } },
      },
    });
    await this.audit.record({
      actorId: actor.userId,
      action: 'campaign_request.update',
      entityType: 'campaign_request',
      entityId: id,
      before: { status: req.status, campaignId: req.campaignId },
      after: { status, campaignId: updated.campaignId },
      ip,
    });
    if (req.status !== status) {
      const label = { new: 'reopened', in_progress: 'is in progress', converted: 'is ready', rejected: 'was declined' }[status];
      await this.notifyUser(req.requestedById, {
        title: 'Campaign request update',
        body: `Your managed campaign request ${label}.`,
        deepLink: updated.campaignId ? `/campaigns/view/?id=${updated.campaignId}` : '/campaigns/',
      });
    }
    return this.toRequest(updated);
  }


  private toRequest(r: {
    id: string;
    brief: string;
    briefMasked: boolean;
    status: string;
    campaignId: string | null;
    handledById: string | null;
    note: string | null;
    createdAt: Date;
    updatedAt: Date;
    brand: Parameters<typeof toBrandSummary>[0];
    campaign: { id: string; title: string; status: string } | null;
  }) {
    return {
      id: r.id,
      brand: toBrandSummary(r.brand),
      brief: r.brief,
      briefMasked: r.briefMasked,
      status: REQUEST_STATUS_FROM_DB[r.status as DbRequestStatus],
      campaignId: r.campaignId ?? undefined,
      campaign: r.campaign ?? undefined,
      handledById: r.handledById ?? undefined,
      note: r.note ?? undefined,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private assertMoney(type: string, budget: number | null, product: number | null) {
    if (type === 'paid' && (budget == null || budget <= 0)) {
      throw new AppError('BUDGET_REQUIRED', 'Paid campaigns need budgetPaise', 422);
    }
    if (type === 'barter' && (product == null || product <= 0)) {
      throw new AppError('PRODUCT_VALUE_REQUIRED', 'Barter campaigns need productValuePaise', 422);
    }
  }

  private async assertCriteria(category: string | null, languages: string[]) {
    if (category) {
      const c = await this.prisma.category.findUnique({ where: { key: category }, select: { key: true } });
      if (!c) throw new AppError('INVALID_CATEGORY', `Unknown category "${category}"`, 422);
    }
    if (languages.length) {
      const found = await this.prisma.language.count({ where: { code: { in: languages } } });
      if (found !== new Set(languages).size) throw new AppError('INVALID_LANGUAGE', 'One or more languages are unknown', 422);
    }
  }

  private async writeChildren(
    tx: Tx,
    campaignId: string,
    deliverables: string[] | undefined,
    criteria: AdminCampaignCreate['criteria'] | undefined,
    replace = false,
  ) {
    if (deliverables) {
      if (replace) await tx.campaignDeliverable.deleteMany({ where: { campaignId } });
      await tx.campaignDeliverable.createMany({ data: deliverables.map((label, position) => ({ campaignId, label, position })) });
    }
    if (criteria) {
      const base = {
        categoryKey: criteria.category ?? null,
        minEngagement: criteria.minEngagement ?? null,
        minFollowers: criteria.minFollowers ?? null,
        anyLocation: criteria.locations.length === 0,
      };
      await tx.campaignCriteria.upsert({ where: { campaignId }, update: base, create: { campaignId, ...base } });
      if (replace) {
        await tx.campaignCriteriaTier.deleteMany({ where: { campaignId } });
        await tx.campaignCriteriaLanguage.deleteMany({ where: { campaignId } });
        await tx.campaignCriteriaLocation.deleteMany({ where: { campaignId } });
      }
      const tiers = [...new Set(criteria.tiers)];
      const langs = [...new Set(criteria.languages)];
      const locs = [...new Set(criteria.locations)];
      if (tiers.length) await tx.campaignCriteriaTier.createMany({ data: tiers.map((tier) => ({ campaignId, tier })) });
      if (langs.length) await tx.campaignCriteriaLanguage.createMany({ data: langs.map((languageCode) => ({ campaignId, languageCode })) });
      if (locs.length) await tx.campaignCriteriaLocation.createMany({ data: locs.map((cityName) => ({ campaignId, cityName })) });
    }
  }

  private async notifyBrandOwners(brandId: string, n: { title: string; body: string; deepLink?: string }) {
    const members = await this.prisma.brandMember.findMany({
      where: { brandId, removedAt: null, role: { in: ['owner', 'campaign_manager'] } },
      select: { userId: true },
    });
    await Promise.all(members.map((m) => this.notifyUser(m.userId, n)));
  }

  private async notifyUser(userId: string, n: { title: string; body: string; deepLink?: string }) {
    await this.notifications.notify(userId, { type: 'system', title: n.title, body: n.body, deepLink: n.deepLink, channels: ['push'] });
  }
}
