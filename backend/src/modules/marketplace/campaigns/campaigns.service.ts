import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  canTransitionCampaign,
  type BrandCampaignsQuery,
  type Campaign,
  type CampaignCreateBody,
  type CampaignCriteriaBody,
  type CampaignRequestBody,
  type CampaignStatus,
  type CampaignUpdateBody,
  type CampaignsQuery,
  type ContactScanOptions,
  type CreatorTier,
  type DelegationRules,
  type DelegationRulesBody,
  type Paginated,
  type TrackedPost,
} from '@velvet/shared';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService, type PrismaTx } from '../../../infra/prisma/prisma.service.js';
import { BrandPrismaService } from '../../../infra/prisma/brand-prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { MetricsService } from '../../intel/metrics/metrics.service.js';
import { requireBrand, requireCreator, type BrandActor } from '../access.js';
import {
  BRAND_CAMPAIGN_EDITOR_ROLES,
  BRAND_READ_ROLES,
  CAMPAIGN_REQUEST_PERMISSION,
  EDITABLE_STATUSES,
  LIVE_EDITABLE_FIELDS,
  MODERATION_ENTITY,
} from '../marketplace.constants.js';
import { clampCreditCost, creditCostFor, istToday, parseDateOnly, parseSort, uniqueStrings } from '../marketplace.util.js';
import { BRAND_SUMMARY_SELECT, CAMPAIGN_INCLUDE, toBrandSummary, toCampaign, type CampaignRow } from '../mappers.js';
import { MediaService } from '../media.service.js';
import { isTestLabel } from '../test-data.js';
import { ModerationService, type ModerationInspection } from '../moderation/moderation.service.js';
import { MarketplaceNotifier } from '../notifier.service.js';
import { checkEligibility, eligibilityWhere, type CreatorEligibilityContext, type EligibilityFailure } from './eligibility.js';

const CREATOR_SORT_FIELDS = ['publishedAt', 'deadline', 'budgetPaise', 'creditCost', 'createdAt'] as const;
const BRAND_SORT_FIELDS = ['createdAt', 'publishedAt', 'deadline', 'title', 'applicantsCount', 'status'] as const;

export interface CampaignRequestDto {
  id: string;
  brand: ReturnType<typeof toBrandSummary>;
  brief: string;
  status: 'new' | 'in_progress' | 'converted' | 'rejected';
  campaignId: string | null;
  requestedBy: { id: string; name: string } | null;
  handledById: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ModeratedCampaignText {
  title?: ModerationInspection;
  guidelines?: ModerationInspection;
  deliverables?: Array<{ id: string; inspection: ModerationInspection }>;
}

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brandPrisma: BrandPrismaService,
    private readonly moderation: ModerationService,
    private readonly media: MediaService,
    private readonly metrics: MetricsService,
    private readonly notifier: MarketplaceNotifier,
    private readonly audit: AuditService,
  ) {}

  async creatorContext(creatorId: string): Promise<CreatorEligibilityContext> {
    const c = await this.prisma.creator.findFirst({
      where: { id: creatorId, deletedAt: null },
      select: {
        id: true,
        tier: true,
        categoryKey: true,
        city: true,
        followers: true,
        engagementRate: true,
        trustScore: true,
        status: true,
        languages: { select: { languageCode: true } },
      },
    });
    if (!c) throw AppError.notFound('Creator');
    if (c.status !== 'active') throw new AppError('ACCOUNT_SUSPENDED', 'Your creator account is not active', 403);
    return {
      id: c.id,
      tier: c.tier as CreatorTier,
      categoryKey: c.categoryKey,
      city: c.city,
      followers: c.followers,
      engagementRate: c.engagementRate,
      trustScore: c.trustScore,
      languages: c.languages.map((l) => l.languageCode),
    };
  }

  private creatorVisibilityWhere(creatorId: string): Prisma.CampaignWhereInput {
    return {
      deletedAt: null,
      brand: {
        deletedAt: null,
        status: { not: 'suspended' },
        blockedCreators: { none: { creatorId } },
        blockedByCreators: { none: { creatorId } },
      },
    };
  }

  checkEligibility(campaign: CampaignRow, ctx: CreatorEligibilityContext): EligibilityFailure[] {
    return checkEligibility(campaign, ctx);
  }

  async listForCreator(user: AuthUser, query: CampaignsQuery): Promise<Paginated<Campaign>> {
    const creatorId = requireCreator(user);
    const ctx = await this.creatorContext(creatorId);
    const { page, pageSize, skip, take } = parsePage(query);
    const sort = parseSort(query.sort, CREATOR_SORT_FIELDS, { field: 'publishedAt', dir: 'desc' });
    const and: Prisma.CampaignWhereInput[] = [
      this.creatorVisibilityWhere(creatorId),
      { status: 'live', deadline: { gte: istToday() } },
      ...eligibilityWhere(ctx),
    ];
    if (query.q) {
      and.push({
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { brand: { name: { contains: query.q, mode: 'insensitive' } } },
        ],
      });
    }
    if (query.type) and.push({ type: query.type });
    if (query.category) {
      and.push({ OR: [{ criteria: { is: { categoryKey: query.category } } }, { brand: { categoryKey: query.category } }] });
    }
    if (query.tier) and.push({ OR: [{ criteriaTiers: { none: {} } }, { criteriaTiers: { some: { tier: query.tier } } }] });
    if (query.budgetMin !== undefined) and.push({ budgetPaise: { gte: BigInt(query.budgetMin) } });
    if (query.budgetMax !== undefined) and.push({ budgetPaise: { lte: BigInt(query.budgetMax) } });
    const where: Prisma.CampaignWhereInput = { AND: and };
    const [rows, total] = await Promise.all([
      this.prisma.campaign.findMany({
        where,
        include: CAMPAIGN_INCLUDE,
        orderBy: [{ [sort.field]: sort.dir } as Prisma.CampaignOrderByWithRelationInput, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.campaign.count({ where }),
    ]);
    const applied = await this.appliedSet(creatorId, rows.map((r) => r.id));
    return toPage(
      rows.map((r) => toCampaign(r, applied.has(r.id))),
      total,
      page,
      pageSize,
    );
  }

  async getForCreator(user: AuthUser, id: string): Promise<Campaign> {
    const creatorId = requireCreator(user);
    const row = await this.prisma.campaign.findFirst({
      where: { id, ...this.creatorVisibilityWhere(creatorId) },
      include: CAMPAIGN_INCLUDE,
    });
    if (!row) throw AppError.notFound('Campaign');
    const applied = await this.appliedSet(creatorId, [row.id]);
    if (row.status !== 'live' && !applied.has(row.id)) throw AppError.notFound('Campaign');
    return toCampaign(row, applied.has(row.id));
  }

  private async appliedSet(creatorId: string, campaignIds: string[]): Promise<Set<string>> {
    if (!campaignIds.length) return new Set();
    const apps = await this.prisma.application.findMany({
      where: { creatorId, campaignId: { in: campaignIds } },
      select: { campaignId: true },
    });
    return new Set(apps.map((a) => a.campaignId));
  }

  async listForBrand(user: AuthUser, query: BrandCampaignsQuery): Promise<Paginated<Campaign>> {
    const actor = requireBrand(user, BRAND_READ_ROLES.concat('finance'));
    const { page, pageSize, skip, take } = parsePage(query);
    const sort = parseSort(query.sort, BRAND_SORT_FIELDS, { field: 'createdAt', dir: 'desc' });
    const where: Prisma.CampaignWhereInput = {
      brandId: actor.brandId,
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.brandPrisma.campaign.findMany({ where, include: CAMPAIGN_INCLUDE, orderBy: [{ [sort.field]: sort.dir } as Prisma.CampaignOrderByWithRelationInput, { id: 'asc' }], skip, take }),
      this.brandPrisma.campaign.count({ where }),
    ]);
    return toPage(rows.map((r) => toCampaign(r)), total, page, pageSize);
  }

  async getForBrand(user: AuthUser, id: string): Promise<Campaign> {
    const actor = requireBrand(user, BRAND_READ_ROLES.concat('finance'));
    return toCampaign(await this.loadBrandCampaign(actor, id));
  }

  async loadBrandCampaign(actor: BrandActor, id: string, tx?: PrismaTx): Promise<CampaignRow> {
    const db = tx ?? this.prisma;
    const row = await db.campaign.findFirst({ where: { id, brandId: actor.brandId, deletedAt: null }, include: CAMPAIGN_INCLUDE });
    if (!row) throw AppError.notFound('Campaign');
    return row;
  }

  private async scanOptions(brandId: string): Promise<ContactScanOptions> {
    const brand = await this.prisma.brand.findUnique({ where: { id: brandId }, select: { handles: true, website: true } });
    return { allowHandles: brand?.handles ?? [], allowDomains: this.hostOf(brand?.website) };
  }

  private hostOf(website: string | null | undefined): string[] {
    if (!website) return [];
    const parsed = URL.parse(website);
    return parsed ? [parsed.hostname.replace(/^www\./, '')] : [];
  }

  private async validateCriteria(criteria: CampaignCriteriaBody): Promise<{ languages: string[]; locations: string[]; anyLocation: boolean }> {
    if (criteria.category) {
      const cat = await this.prisma.category.findFirst({ where: { key: criteria.category, active: true }, select: { key: true } });
      if (!cat) throw AppError.badRequest('INVALID_CATEGORY', 'Unknown category', { category: criteria.category });
    }
    const languages = uniqueStrings(criteria.languages);
    if (languages.length) {
      const found = await this.prisma.language.findMany({ where: { code: { in: languages } }, select: { code: true } });
      if (found.length !== languages.length) {
        const known = new Set(found.map((l) => l.code));
        throw AppError.badRequest('INVALID_LANGUAGE', 'Unknown language code', { unknown: languages.filter((l) => !known.has(l)) });
      }
    }
    const rawLocations = uniqueStrings(criteria.locations);
    const anyLocation = rawLocations.some((l) => l.toLowerCase() === 'any');
    return { languages, locations: anyLocation ? [] : rawLocations, anyLocation };
  }

  private async writeCriteria(tx: PrismaTx, campaignId: string, criteria: CampaignCriteriaBody, checked: { languages: string[]; locations: string[]; anyLocation: boolean }) {
    await tx.campaignCriteriaTier.deleteMany({ where: { campaignId } });
    await tx.campaignCriteriaLanguage.deleteMany({ where: { campaignId } });
    await tx.campaignCriteriaLocation.deleteMany({ where: { campaignId } });
    await tx.campaignCriteria.upsert({
      where: { campaignId },
      create: {
        campaignId,
        categoryKey: criteria.category ?? null,
        minEngagement: criteria.minEngagement ?? null,
        minFollowers: criteria.minFollowers ?? null,
        anyLocation: checked.anyLocation,
      },
      update: {
        categoryKey: criteria.category ?? null,
        minEngagement: criteria.minEngagement ?? null,
        minFollowers: criteria.minFollowers ?? null,
        anyLocation: checked.anyLocation,
      },
    });
    const tiers = [...new Set(criteria.tiers)];
    if (tiers.length) await tx.campaignCriteriaTier.createMany({ data: tiers.map((tier) => ({ campaignId, tier })) });
    if (checked.languages.length) {
      await tx.campaignCriteriaLanguage.createMany({ data: checked.languages.map((languageCode) => ({ campaignId, languageCode })) });
    }
    if (checked.locations.length) {
      await tx.campaignCriteriaLocation.createMany({ data: checked.locations.map((cityName) => ({ campaignId, cityName })) });
    }
  }

  private inspectTexts(input: { title?: string; guidelines?: string; deliverables?: string[] }, options: ContactScanOptions): ModeratedCampaignText {
    const out: ModeratedCampaignText = {};
    if (input.title !== undefined) out.title = this.moderation.inspect(input.title, options);
    if (input.guidelines !== undefined) out.guidelines = this.moderation.inspect(input.guidelines, options);
    if (input.deliverables !== undefined) {
      out.deliverables = input.deliverables.map((d) => ({ id: randomUUID(), inspection: this.moderation.inspect(d, options) }));
    }
    return out;
  }

  private async resolvePageId(brandId: string, pageId?: string): Promise<string | null> {
    if (pageId) {
      const link = await this.prisma.brandPageAccount.findUnique({ where: { pageId_brandId: { pageId, brandId } }, select: { page: { select: { deletedAt: true } } } });
      if (!link || link.page.deletedAt) throw AppError.forbidden('This page is not managed by your brand');
      return pageId;
    }
    const owned = await this.prisma.brandPageAccount.findFirst({
      where: { brandId, role: 'owner', page: { deletedAt: null } },
      orderBy: { addedAt: 'asc' },
      select: { pageId: true },
    });
    return owned?.pageId ?? null;
  }

  private async recordTexts(tx: PrismaTx, campaignId: string, texts: ModeratedCampaignText, userId: string): Promise<void> {
    if (texts.title) await this.moderation.record(texts.title, MODERATION_ENTITY.campaign, campaignId, 'title', userId, tx);
    if (texts.guidelines) await this.moderation.record(texts.guidelines, MODERATION_ENTITY.campaign, campaignId, 'guidelines', userId, tx);
    for (const d of texts.deliverables ?? []) {
      await this.moderation.record(d.inspection, MODERATION_ENTITY.campaignDeliverable, d.id, 'label', userId, tx);
    }
  }

  async create(user: AuthUser, body: CampaignCreateBody, ip?: string): Promise<Campaign> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    await this.assertBrandActive(actor.brandId);
    this.assertFutureDeadline(body.deadline);
    const checked = await this.validateCriteria(body.criteria);
    const id = randomUUID();
    const options = await this.scanOptions(actor.brandId);
    const texts = this.inspectTexts({ title: body.title, guidelines: body.guidelines, deliverables: body.deliverables }, options);
    const pageId = await this.resolvePageId(actor.brandId, body.pageId);
    const cover = body.coverKey ? await this.media.attachPublic(user.userId, body.coverKey, 'campaign_cover', 'campaign', id) : null;
    const creditCost = clampCreditCost(
      creditCostFor({ type: body.type, budgetPaise: body.budgetPaise, productValuePaise: body.productValuePaise, slots: body.slots }),
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.campaign.create({
        data: {
          id,
          brandId: actor.brandId,
          pageId,
          isTest: isTestLabel(body.title) || (await this.prisma.brand.count({ where: { id: actor.brandId, isTest: true } })) > 0,
          title: texts.title!.text,
          coverKey: cover?.key ?? null,
          coverUrl: cover?.url ?? null,
          type: body.type,
          contentType: body.contentType,
          budgetPaise: body.budgetPaise !== undefined ? BigInt(body.budgetPaise) : null,
          productValuePaise: body.productValuePaise !== undefined ? BigInt(body.productValuePaise) : null,
          slots: body.slots,
          deadline: parseDateOnly(body.deadline),
          guidelines: texts.guidelines!.text,
          guidelinesMasked: texts.guidelines!.flagged,
          status: 'draft',
          creditCost,
          createdById: user.userId,
        },
      });
      await tx.campaignDeliverable.createMany({
        data: texts.deliverables!.map((d, i) => ({ id: d.id, campaignId: id, label: d.inspection.text, contentType: body.contentType, position: i })),
      });
      await this.writeCriteria(tx, id, body.criteria, checked);
      await this.recordTexts(tx, id, texts, user.userId);
    });
    const row = await this.loadBrandCampaign(actor, id);
    await this.audit.record({
      actorId: user.userId,
      action: 'campaign.create',
      entityType: 'campaign',
      entityId: id,
      orgId: actor.brandId,
      after: { title: row.title, type: row.type, slots: row.slots, creditCost },
      ip: ip ?? null,
    });
    return toCampaign(row);
  }

  async update(user: AuthUser, id: string, body: CampaignUpdateBody, ip?: string): Promise<Campaign> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    const existing = await this.loadBrandCampaign(actor, id);
    if (existing.status === 'completed' || existing.status === 'cancelled') {
      throw new AppError('CAMPAIGN_CLOSED', 'Closed campaigns cannot be edited', 409);
    }
    const fields = Object.keys(body).filter((k) => (body as Record<string, unknown>)[k] !== undefined);
    if (existing.status === 'live') {
      const blocked = fields.filter((f) => !(LIVE_EDITABLE_FIELDS as readonly string[]).includes(f));
      if (blocked.length) {
        throw new AppError('CAMPAIGN_LIVE', 'Pause the campaign to change these fields', 409, { fields: blocked, editable: LIVE_EDITABLE_FIELDS });
      }
    } else if (!(EDITABLE_STATUSES as readonly string[]).includes(existing.status)) {
      throw new AppError('CAMPAIGN_LOCKED', 'This campaign cannot be edited in its current state', 409);
    }
    if (body.deadline !== undefined) this.assertFutureDeadline(body.deadline);
    if (body.slots !== undefined && body.slots < existing.slotsFilled) {
      throw AppError.badRequest('INVALID_SLOTS', `Slots cannot be lower than the ${existing.slotsFilled} already filled`);
    }
    const type = body.type ?? existing.type;
    const budgetPaise = body.budgetPaise !== undefined ? body.budgetPaise : existing.budgetPaise;
    const productValuePaise = body.productValuePaise !== undefined ? body.productValuePaise : existing.productValuePaise;
    if (type === 'paid' && (budgetPaise === null || budgetPaise === undefined || Number(budgetPaise) <= 0)) {
      throw AppError.badRequest('VALIDATION_FAILED', 'Paid campaigns need a budget');
    }
    if (type === 'barter' && (productValuePaise === null || productValuePaise === undefined || Number(productValuePaise) <= 0)) {
      throw AppError.badRequest('VALIDATION_FAILED', 'Barter campaigns need a product value');
    }
    const checked = body.criteria ? await this.validateCriteria(body.criteria) : null;
    const options = await this.scanOptions(actor.brandId);
    const texts = this.inspectTexts({ title: body.title, guidelines: body.guidelines, deliverables: body.deliverables }, options);
    let cover: { key: string | null; url: string | null } | undefined;
    if (body.coverKey === null) cover = { key: null, url: null };
    else if (body.coverKey && body.coverKey !== existing.coverKey) cover = await this.media.attachPublic(user.userId, body.coverKey, 'campaign_cover', 'campaign', id);
    const pageId = body.pageId === undefined ? undefined : body.pageId === null ? null : await this.resolvePageId(actor.brandId, body.pageId);
    const slots = body.slots ?? existing.slots;
    const creditCost =
      existing.status === 'live'
        ? existing.creditCost
        : clampCreditCost(creditCostFor({ type, budgetPaise, productValuePaise, slots }));
    await this.prisma.$transaction(async (tx) => {
      await tx.campaign.update({
        where: { id },
        data: {
          ...(texts.title ? { title: texts.title.text } : {}),
          ...(texts.guidelines ? { guidelines: texts.guidelines.text, guidelinesMasked: texts.guidelines.flagged } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.contentType !== undefined ? { contentType: body.contentType } : {}),
          ...(body.budgetPaise !== undefined ? { budgetPaise: BigInt(body.budgetPaise) } : {}),
          ...(body.productValuePaise !== undefined ? { productValuePaise: BigInt(body.productValuePaise) } : {}),
          ...(body.slots !== undefined ? { slots: body.slots } : {}),
          ...(body.deadline !== undefined ? { deadline: parseDateOnly(body.deadline) } : {}),
          ...(cover ? { coverKey: cover.key, coverUrl: cover.url } : {}),
          ...(pageId !== undefined ? { pageId } : {}),
          creditCost,
        },
      });
      if (cover && existing.coverKey && existing.coverKey !== cover.key) await this.media.release(existing.coverKey, tx);
      if (texts.deliverables) {
        await tx.campaignDeliverable.deleteMany({ where: { campaignId: id } });
        await tx.campaignDeliverable.createMany({
          data: texts.deliverables.map((d, i) => ({
            id: d.id,
            campaignId: id,
            label: d.inspection.text,
            contentType: body.contentType ?? existing.contentType,
            position: i,
          })),
        });
      }
      if (body.criteria && checked) await this.writeCriteria(tx, id, body.criteria, checked);
      await this.recordTexts(tx, id, texts, user.userId);
    });
    const row = await this.loadBrandCampaign(actor, id);
    await this.audit.record({
      actorId: user.userId,
      action: 'campaign.update',
      entityType: 'campaign',
      entityId: id,
      orgId: actor.brandId,
      before: { title: existing.title, slots: existing.slots, deadline: existing.deadline, creditCost: existing.creditCost },
      after: { fields, title: row.title, slots: row.slots, deadline: row.deadline, creditCost: row.creditCost },
      ip: ip ?? null,
    });
    return toCampaign(row);
  }

  async publish(user: AuthUser, id: string, ip?: string): Promise<Campaign> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    const brand = await this.assertBrandActive(actor.brandId);
    const existing = await this.loadBrandCampaign(actor, id);
    if (existing.status !== 'draft' && existing.status !== 'pending_review') {
      throw new AppError('INVALID_TRANSITION', `Cannot publish a ${existing.status} campaign`, 409);
    }
    if (!existing.deliverables.length) throw AppError.badRequest('INCOMPLETE_CAMPAIGN', 'Add at least one deliverable before publishing');
    this.assertFutureDeadline(existing.deadline.toISOString().slice(0, 10));
    const target: CampaignStatus = brand.verified ? 'live' : 'pending_review';
    if (existing.status === target) return toCampaign(existing);
    const row = await this.transition(actor, existing, target, user.userId, ip);
    if (target === 'pending_review') {
      await this.notifier.toStaffWithPermission('campaign.publish', {
        type: 'system',
        title: 'Campaign awaiting review',
        body: `${brand.name} submitted "${existing.title}" for review.`,
        deepLink: `/admin/campaigns/view/?id=${id}`,
      });
    }
    return row;
  }

  async pause(user: AuthUser, id: string, ip?: string): Promise<Campaign> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    const existing = await this.loadBrandCampaign(actor, id);
    return this.transition(actor, existing, 'paused', user.userId, ip);
  }

  async resume(user: AuthUser, id: string, ip?: string): Promise<Campaign> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    await this.assertBrandActive(actor.brandId);
    const existing = await this.loadBrandCampaign(actor, id);
    if (existing.status !== 'paused') throw new AppError('INVALID_TRANSITION', `Cannot resume a ${existing.status} campaign`, 409);
    this.assertFutureDeadline(existing.deadline.toISOString().slice(0, 10));
    return this.transition(actor, existing, 'live', user.userId, ip);
  }

  async close(user: AuthUser, id: string, ip?: string): Promise<Campaign> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    const existing = await this.loadBrandCampaign(actor, id);
    const target: CampaignStatus = existing.status === 'live' || existing.status === 'paused' ? 'completed' : 'cancelled';
    return this.transition(actor, existing, target, user.userId, ip);
  }

  private async transition(actor: BrandActor, existing: CampaignRow, target: CampaignStatus, userId: string, ip?: string): Promise<Campaign> {
    if (!canTransitionCampaign(existing.status, target)) {
      throw new AppError(
        existing.status === 'completed' || existing.status === 'cancelled' ? 'CAMPAIGN_CLOSED' : 'INVALID_TRANSITION',
        `Cannot move campaign from ${existing.status} to ${target}`,
        409,
      );
    }
    const now = new Date();
    const res = await this.prisma.campaign.updateMany({
      where: { id: existing.id, brandId: actor.brandId, status: existing.status },
      data: {
        status: target,
        ...(target === 'live' && !existing.publishedAt ? { publishedAt: now } : {}),
        ...(target === 'paused' ? { pausedAt: now } : {}),
        ...(target === 'live' ? { pausedAt: null } : {}),
        ...(target === 'completed' || target === 'cancelled' ? { closedAt: now } : {}),
      },
    });
    if (res.count === 0) throw AppError.conflict('CONCURRENT_UPDATE', 'Campaign status changed; refresh and try again');
    await this.audit.record({
      actorId: userId,
      action: `campaign.${target}`,
      entityType: 'campaign',
      entityId: existing.id,
      orgId: actor.brandId,
      before: { status: existing.status },
      after: { status: target },
      ip: ip ?? null,
    });
    return toCampaign(await this.loadBrandCampaign(actor, existing.id));
  }

  async getDelegation(user: AuthUser, id: string): Promise<DelegationRules> {
    const actor = requireBrand(user, BRAND_READ_ROLES);
    await this.loadBrandCampaign(actor, id);
    const rule = await this.prisma.delegationRule.findUnique({ where: { campaignId: id } });
    return {
      delegateToVelvet: rule?.delegateToVelvet ?? false,
      autoApprove: rule?.autoApprove ?? false,
      minEngagement: rule?.minEngagement ?? null,
      minFollowers: rule?.minFollowers ?? null,
      minTrustScore: rule?.minTrustScore ?? null,
    };
  }

  async putDelegation(user: AuthUser, id: string, body: DelegationRulesBody, ip?: string): Promise<DelegationRules> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    const campaign = await this.loadBrandCampaign(actor, id);
    if (campaign.status === 'completed' || campaign.status === 'cancelled') {
      throw new AppError('CAMPAIGN_CLOSED', 'Closed campaigns cannot be changed', 409);
    }
    const before = await this.prisma.delegationRule.findUnique({ where: { campaignId: id } });
    const data = {
      delegateToVelvet: body.delegateToVelvet,
      autoApprove: body.autoApprove,
      minEngagement: body.minEngagement ?? null,
      minFollowers: body.minFollowers ?? null,
      minTrustScore: body.minTrustScore ?? null,
      updatedById: user.userId,
    };
    const rule = await this.prisma.delegationRule.upsert({ where: { campaignId: id }, create: { campaignId: id, ...data }, update: data });
    await this.audit.record({
      actorId: user.userId,
      action: 'campaign.delegation',
      entityType: 'campaign',
      entityId: id,
      orgId: actor.brandId,
      before: before ?? null,
      after: data,
      ip: ip ?? null,
    });
    if (body.delegateToVelvet && !before?.delegateToVelvet) {
      await this.notifier.toStaffWithPermission('application.decide', {
        type: 'system',
        title: 'Campaign delegated to Velvet Pitch',
        body: `"${campaign.title}" applicants will be reviewed by the Velvet Pitch team.`,
        deepLink: `/admin/campaigns/view/?id=${id}`,
      });
    }
    return {
      delegateToVelvet: rule.delegateToVelvet,
      autoApprove: rule.autoApprove,
      minEngagement: rule.minEngagement ?? null,
      minFollowers: rule.minFollowers ?? null,
      minTrustScore: rule.minTrustScore ?? null,
    };
  }

  async createRequest(user: AuthUser, body: CampaignRequestBody, ip?: string): Promise<CampaignRequestDto> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    const brand = await this.assertBrandActive(actor.brandId);
    const id = randomUUID();
    const brief = this.moderation.inspect(body.brief, await this.scanOptions(actor.brandId));
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.campaignRequest.create({
        data: { id, brandId: actor.brandId, requestedById: user.userId, brief: brief.text, briefMasked: brief.flagged },
      });
      await this.moderation.record(brief, MODERATION_ENTITY.campaignRequest, id, 'brief', user.userId, tx);
      return created;
    });
    await this.audit.record({ actorId: user.userId, action: 'campaign_request.create', entityType: 'campaign_request', entityId: id, orgId: actor.brandId, ip: ip ?? null });
    await this.notifier.toStaffWithPermission(CAMPAIGN_REQUEST_PERMISSION, {
      type: 'system',
      title: 'New managed campaign request',
      body: `${brand.name} asked Velvet Pitch to run a campaign.`,
      deepLink: `/admin/campaign-requests/`,
    });
    return this.toRequestDto(row.id);
  }

  async listRequests(user: AuthUser): Promise<CampaignRequestDto[]> {
    const actor = requireBrand(user, BRAND_READ_ROLES);
    const rows = await this.prisma.campaignRequest.findMany({ where: { brandId: actor.brandId }, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true } });
    return Promise.all(rows.map((r) => this.toRequestDto(r.id)));
  }

  private async toRequestDto(id: string): Promise<CampaignRequestDto> {
    const r = await this.prisma.campaignRequest.findUniqueOrThrow({ where: { id }, include: { brand: { select: BRAND_SUMMARY_SELECT } } });
    const requester = await this.prisma.user.findUnique({ where: { id: r.requestedById }, select: { id: true, name: true } });
    return {
      id: r.id,
      brand: toBrandSummary(r.brand),
      brief: r.brief,
      status: r.status,
      campaignId: r.campaignId ?? null,
      requestedBy: requester ? { id: requester.id, name: requester.name } : null,
      handledById: r.handledById ?? null,
      note: r.note ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  async posts(user: AuthUser, id: string, query: { page?: unknown; pageSize?: unknown } = {}): Promise<Paginated<TrackedPost>> {
    const actor = requireBrand(user, BRAND_READ_ROLES);
    await this.loadBrandCampaign(actor, id);
    const { page, pageSize, skip, take } = parsePage(query);
    const all = await this.metrics.campaignPosts(id);
    const posts = all.slice(skip, skip + take);
    const creatorIds = [...new Set(posts.map((p) => p.creatorId))];
    const creators = creatorIds.length
      ? await this.brandPrisma.creator.findMany({
          where: { id: { in: creatorIds } },
          select: { id: true, name: true, handle: true, avatarUrl: true, coverUrl: true, categoryKey: true },
        })
      : [];
    const byId = new Map(creators.map((c) => [c.id, c]));
    const items = posts.map((p): TrackedPost => {
      const c = byId.get(p.creatorId);
      return {
        id: p.trackedPostId,
        applicationId: p.applicationId,
        creatorId: p.creatorId,
        creatorName: c?.name ?? '',
        creatorHandle: c?.handle ?? '',
        creatorAvatarUrl: c?.avatarUrl ?? null,
        creatorCoverUrl: c?.coverUrl ?? null,
        creatorCategory: c?.categoryKey ?? null,
        platform: p.platform as TrackedPost['platform'],
        url: p.url,
        status: p.status as TrackedPost['status'],
        postedAt: p.postedAt,
        metrics: (p.metrics ?? null) as TrackedPost['metrics'],
      };
    });
    return toPage(items, all.length, page, pageSize);
  }

  private async assertBrandActive(brandId: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, deletedAt: null }, select: { id: true, name: true, status: true, verified: true } });
    if (!brand) throw AppError.notFound('Brand');
    if (brand.status === 'suspended') throw new AppError('ACCOUNT_SUSPENDED', 'This brand workspace is suspended', 403);
    return brand;
  }

  private assertFutureDeadline(deadline: string): void {
    if (parseDateOnly(deadline).getTime() < istToday().getTime()) {
      throw AppError.badRequest('INVALID_DEADLINE', 'Deadline must be today or later');
    }
  }
}
