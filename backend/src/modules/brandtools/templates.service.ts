import { Injectable } from '@nestjs/common';
import type { CampaignType, ContentType, CreatorTier, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { requireBrand } from '../marketplace/access.js';
import type { CreateTemplateBody, TemplatesQuery, UseTemplateBody } from './brandtools.schemas.js';

export interface TemplateBrief {
  title: string;
  type: CampaignType;
  contentType: ContentType;
  guidelines: string;
  budgetPaise: number | null;
  productValuePaise: number | null;
  slots: number;
  deliverables: { label: string; contentType: ContentType | null; quantity: number | null }[];
  criteria: { categoryKey: string | null; minFollowers: number | null; minEngagement: number | null; anyLocation: boolean; tiers: CreatorTier[]; languages: string[]; locations: string[] };
}

const campaignSelect = {
  id: true,
  title: true,
  type: true,
  contentType: true,
  guidelines: true,
  budgetPaise: true,
  productValuePaise: true,
  slots: true,
  pageId: true,
  coverUrl: true,
  coverKey: true,
  creditCost: true,
  deliverables: { orderBy: { position: 'asc' as const }, select: { label: true, contentType: true, quantity: true } },
  criteria: { select: { categoryKey: true, minFollowers: true, minEngagement: true, anyLocation: true } },
  criteriaTiers: { select: { tier: true } },
  criteriaLanguages: { select: { languageCode: true } },
  criteriaLocations: { select: { cityName: true } },
} satisfies Prisma.CampaignSelect;

type CampaignForBrief = Prisma.CampaignGetPayload<{ select: typeof campaignSelect }>;

@Injectable()
export class TemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser, q: TemplatesQuery) {
    const actor = requireBrand(user);
    const where: Prisma.CampaignTemplateWhereInput = { deletedAt: null, ...(q.scope === 'starter' ? { brandId: null } : { brandId: actor.brandId }), ...(q.category ? { categoryKey: q.category } : {}) };
    const [rows, cats] = await Promise.all([
      this.prisma.campaignTemplate.findMany({ where, orderBy: [{ usageCount: 'desc' }, { createdAt: 'desc' }], take: 100 }),
      this.prisma.campaignTemplate.findMany({ where: { deletedAt: null, brandId: null, categoryKey: { not: null } }, distinct: ['categoryKey'], select: { categoryKey: true } }),
    ]);
    return { items: rows.map((r) => this.toDto(r)), categories: cats.map((c) => c.categoryKey!).sort() };
  }

  async create(user: AuthUser, body: CreateTemplateBody) {
    const actor = requireBrand(user);
    const campaign = await this.loadCampaign(actor.brandId, body.campaignId);
    const brief = this.briefOf(campaign);
    const row = await this.prisma.campaignTemplate.create({
      data: { brandId: actor.brandId, name: body.name, description: body.description ?? '', categoryKey: brief.criteria.categoryKey, brief: brief as unknown as Prisma.InputJsonValue, createdById: user.userId },
    });
    return this.toDto(row);
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const actor = requireBrand(user);
    const res = await this.prisma.campaignTemplate.updateMany({ where: { id, brandId: actor.brandId, deletedAt: null }, data: { deletedAt: new Date() } });
    if (!res.count) throw AppError.notFound('Template');
  }

  async use(user: AuthUser, id: string, body: UseTemplateBody) {
    const actor = requireBrand(user);
    const tpl = await this.prisma.campaignTemplate.findFirst({ where: { id, deletedAt: null, OR: [{ brandId: actor.brandId }, { brandId: null }] } });
    if (!tpl) throw AppError.notFound('Template');
    const brief = tpl.brief as unknown as TemplateBrief;
    const campaignId = await this.createDraft(actor.brandId, user.userId, { ...brief, title: body.title ?? brief.title }, body.deadline);
    await this.prisma.campaignTemplate.update({ where: { id }, data: { usageCount: { increment: 1 } } });
    return { campaignId };
  }

  async duplicate(user: AuthUser, campaignId: string) {
    const actor = requireBrand(user);
    const campaign = await this.loadCampaign(actor.brandId, campaignId);
    const brief = this.briefOf(campaign);
    const id = await this.createDraft(actor.brandId, user.userId, { ...brief, title: `${brief.title} (copy)`.slice(0, 120) }, undefined, { pageId: campaign.pageId, coverUrl: campaign.coverUrl, coverKey: campaign.coverKey, creditCost: campaign.creditCost });
    return { campaignId: id };
  }

  private async loadCampaign(brandId: string, id: string): Promise<CampaignForBrief> {
    const c = await this.prisma.campaign.findFirst({ where: { id, brandId, deletedAt: null }, select: campaignSelect });
    if (!c) throw AppError.notFound('Campaign');
    return c;
  }

  private briefOf(c: CampaignForBrief): TemplateBrief {
    return {
      title: c.title,
      type: c.type,
      contentType: c.contentType,
      guidelines: c.guidelines,
      budgetPaise: c.budgetPaise == null ? null : Number(c.budgetPaise),
      productValuePaise: c.productValuePaise == null ? null : Number(c.productValuePaise),
      slots: c.slots,
      deliverables: c.deliverables.map((d) => ({ label: d.label, contentType: d.contentType, quantity: d.quantity })),
      criteria: {
        categoryKey: c.criteria?.categoryKey ?? null,
        minFollowers: c.criteria?.minFollowers ?? null,
        minEngagement: c.criteria?.minEngagement ?? null,
        anyLocation: c.criteria?.anyLocation ?? false,
        tiers: c.criteriaTiers.map((t) => t.tier),
        languages: c.criteriaLanguages.map((l) => l.languageCode),
        locations: c.criteriaLocations.map((l) => l.cityName),
      },
    };
  }

  private async createDraft(brandId: string, userId: string, b: TemplateBrief, deadline?: string, extra: { pageId?: string | null; coverUrl?: string | null; coverKey?: string | null; creditCost?: number } = {}): Promise<string> {
    const due = deadline ? new Date(`${deadline}T00:00:00Z`) : new Date(Date.now() + 30 * 86_400_000);
    const c = b.criteria;
    const created = await this.prisma.campaign.create({
      data: {
        brandId,
        title: b.title,
        type: b.type,
        contentType: b.contentType,
        guidelines: b.guidelines,
        budgetPaise: b.budgetPaise == null ? null : BigInt(b.budgetPaise),
        productValuePaise: b.productValuePaise == null ? null : BigInt(b.productValuePaise),
        slots: b.slots,
        deadline: due,
        status: 'draft',
        createdById: userId,
        pageId: extra.pageId ?? null,
        coverUrl: extra.coverUrl ?? null,
        coverKey: extra.coverKey ?? null,
        ...(extra.creditCost ? { creditCost: extra.creditCost } : {}),
        deliverables: { create: b.deliverables.map((d, i) => ({ label: d.label, contentType: d.contentType, quantity: d.quantity, position: i })) },
        criteria: { create: { categoryKey: c.categoryKey, minFollowers: c.minFollowers, minEngagement: c.minEngagement, anyLocation: c.anyLocation } },
        criteriaTiers: { create: c.tiers.map((tier) => ({ tier })) },
        criteriaLanguages: { create: c.languages.map((languageCode) => ({ languageCode })) },
        criteriaLocations: { create: c.locations.map((cityName) => ({ cityName })) },
      },
      select: { id: true },
    });
    return created.id;
  }

  private toDto(r: { id: string; name: string; description: string; categoryKey: string | null; brandId: string | null; usageCount: number; createdAt: Date; brief: Prisma.JsonValue }) {
    return { id: r.id, name: r.name, description: r.description, categoryKey: r.categoryKey, starter: r.brandId === null, usageCount: r.usageCount, createdAt: r.createdAt.toISOString(), brief: r.brief as unknown as TemplateBrief };
  }
}
