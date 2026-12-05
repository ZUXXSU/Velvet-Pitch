import { Injectable } from '@nestjs/common';
import type {
  BlockCreatorBody,
  BlockedCreator,
  BrandProfile,
  BrandProfileUpdateBody,
  BrandSettings,
  BrandSettingsUpdateBody,
} from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { BrandPrismaService } from '../../../infra/prisma/brand-prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { requireBrand } from '../access.js';
import { BRAND_ANY_ROLE, BRAND_CAMPAIGN_EDITOR_ROLES, BRAND_PROFILE_EDITOR_ROLES, MODERATION_ENTITY } from '../marketplace.constants.js';
import { MediaService } from '../media.service.js';
import { ModerationService } from '../moderation/moderation.service.js';

export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  notifications: { email: true, push: true, newApplicants: true, weeklyReport: true, invoices: true },
  defaultDelegation: { delegateToVelvet: false, autoApprove: false },
  timezone: 'Asia/Kolkata',
  twoStepApprovals: false,
};

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function mergeBrandSettings(stored: unknown): BrandSettings {
  const s = asObject(stored);
  const n = asObject(s.notifications);
  const d = asObject(s.defaultDelegation);
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const def = DEFAULT_BRAND_SETTINGS;
  return {
    notifications: {
      email: bool(n.email, def.notifications.email),
      push: bool(n.push, def.notifications.push),
      newApplicants: bool(n.newApplicants, def.notifications.newApplicants),
      weeklyReport: bool(n.weeklyReport, def.notifications.weeklyReport),
      invoices: bool(n.invoices, def.notifications.invoices),
    },
    defaultDelegation: {
      delegateToVelvet: bool(d.delegateToVelvet, def.defaultDelegation.delegateToVelvet),
      autoApprove: bool(d.autoApprove, def.defaultDelegation.autoApprove),
    },
    timezone: typeof s.timezone === 'string' && s.timezone.length <= 64 ? s.timezone : def.timezone,
    twoStepApprovals: bool(s.twoStepApprovals, def.twoStepApprovals),
  };
}

const BRAND_PROFILE_SELECT = {
  id: true,
  name: true,
  legalName: true,
  gstin: true,
  categoryKey: true,
  city: true,
  state: true,
  website: true,
  about: true,
  handles: true,
  logoUrl: true,
  logoKey: true,
  coverUrl: true,
  coverKey: true,
  verified: true,
  rating: true,
  status: true,
  billingEmail: true,
  createdAt: true,
} as const;

@Injectable()
export class BrandsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brandPrisma: BrandPrismaService,
    private readonly media: MediaService,
    private readonly moderation: ModerationService,
    private readonly audit: AuditService,
  ) {}

  async getProfile(user: AuthUser): Promise<BrandProfile> {
    const actor = requireBrand(user, BRAND_ANY_ROLE);
    return this.profileOf(actor.brandId);
  }

  private async profileOf(brandId: string): Promise<BrandProfile> {
    const [b, campaignsCount] = await Promise.all([
      this.prisma.brand.findFirst({ where: { id: brandId, deletedAt: null }, select: BRAND_PROFILE_SELECT }),
      this.prisma.campaign.count({ where: { brandId, deletedAt: null } }),
    ]);
    if (!b) throw AppError.notFound('Brand');
    return {
      campaignsCount,
      id: b.id,
      name: b.name,
      logoUrl: b.logoUrl ?? null,
      coverUrl: b.coverUrl ?? null,
      category: b.categoryKey,
      city: b.city ?? null,
      verified: b.verified,
      rating: b.rating ?? null,
      legalName: b.legalName ?? null,
      gstin: b.gstin ?? null,
      state: b.state ?? null,
      website: b.website ?? null,
      about: b.about ?? null,
      handles: b.handles,
      status: b.status,
      billingEmail: b.billingEmail ?? null,
      createdAt: b.createdAt.toISOString(),
    };
  }

  async updateProfile(user: AuthUser, body: BrandProfileUpdateBody, ip?: string): Promise<BrandProfile> {
    const actor = requireBrand(user, BRAND_PROFILE_EDITOR_ROLES);
    const existing = await this.prisma.brand.findFirst({ where: { id: actor.brandId, deletedAt: null }, select: BRAND_PROFILE_SELECT });
    if (!existing) throw AppError.notFound('Brand');
    if (body.category !== undefined) {
      const cat = await this.prisma.category.findFirst({ where: { key: body.category, active: true }, select: { key: true } });
      if (!cat) throw AppError.badRequest('INVALID_CATEGORY', 'Unknown category', { category: body.category });
    }
    const handles = body.handles?.map((h) => h.replace(/^@/, '').toLowerCase());
    const about =
      body.about !== undefined && body.about !== null
        ? this.moderation.inspect(body.about, { allowHandles: handles ?? existing.handles, allowDomains: this.hostOf(body.website ?? existing.website) })
        : null;
    const logo =
      body.logoKey && body.logoKey !== existing.logoKey
        ? await this.media.attachPublic(user.userId, body.logoKey, 'brand_logo', 'brand', actor.brandId)
        : null;
    const cover =
      body.coverKey && body.coverKey !== existing.coverKey
        ? await this.media.attachPublic(user.userId, body.coverKey, 'campaign_cover', 'brand_cover', actor.brandId)
        : null;
    await this.prisma.$transaction(async (tx) => {
      await tx.brand.update({
        where: { id: actor.brandId },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.legalName !== undefined ? { legalName: body.legalName } : {}),
          ...(body.category !== undefined ? { categoryKey: body.category } : {}),
          ...(body.city !== undefined ? { city: body.city } : {}),
          ...(body.state !== undefined ? { state: body.state } : {}),
          ...(body.website !== undefined ? { website: body.website } : {}),
          ...(body.about === null ? { about: null } : about ? { about: about.text } : {}),
          ...(handles ? { handles: [...new Set(handles)] } : {}),
          ...(body.billingEmail !== undefined ? { billingEmail: body.billingEmail } : {}),
          ...(body.logoKey === null ? { logoKey: null, logoUrl: null } : logo ? { logoKey: logo.key, logoUrl: logo.url } : {}),
          ...(body.coverKey === null ? { coverKey: null, coverUrl: null } : cover ? { coverKey: cover.key, coverUrl: cover.url } : {}),
        },
      });
      if ((logo || body.logoKey === null) && existing.logoKey) await this.media.release(existing.logoKey, tx);
      if ((cover || body.coverKey === null) && existing.coverKey) await this.media.release(existing.coverKey, tx);
      if (about) await this.moderation.record(about, MODERATION_ENTITY.brandProfile, actor.brandId, 'about', user.userId, tx);
    });
    await this.audit.record({
      actorId: user.userId,
      action: 'brand.profile.update',
      entityType: 'brand',
      entityId: actor.brandId,
      orgId: actor.brandId,
      before: { name: existing.name, category: existing.categoryKey, website: existing.website, logoKey: existing.logoKey },
      after: { fields: Object.keys(body) },
      ip: ip ?? null,
    });
    return this.profileOf(actor.brandId);
  }

  private hostOf(website: string | null | undefined): string[] {
    if (!website) return [];
    const parsed = URL.parse(website);
    return parsed ? [parsed.hostname.replace(/^www\./, '')] : [];
  }

  async getSettings(user: AuthUser): Promise<BrandSettings> {
    const actor = requireBrand(user, BRAND_ANY_ROLE);
    const row = await this.prisma.brandSetting.findUnique({ where: { brandId: actor.brandId } });
    return mergeBrandSettings(row?.data);
  }

  async updateSettings(user: AuthUser, body: BrandSettingsUpdateBody, ip?: string): Promise<BrandSettings> {
    const actor = requireBrand(user, BRAND_PROFILE_EDITOR_ROLES);
    const current = await this.getSettings(user);
    const next = mergeBrandSettings({
      ...current,
      ...body,
      notifications: { ...current.notifications, ...(body.notifications ?? {}) },
      defaultDelegation: { ...current.defaultDelegation, ...(body.defaultDelegation ?? {}) },
    });
    await this.prisma.brandSetting.upsert({
      where: { brandId: actor.brandId },
      create: { brandId: actor.brandId, data: next },
      update: { data: next },
    });
    await this.audit.record({
      actorId: user.userId,
      action: 'brand.settings.update',
      entityType: 'brand',
      entityId: actor.brandId,
      orgId: actor.brandId,
      before: current,
      after: next,
      ip: ip ?? null,
    });
    return next;
  }

  async listBlockedCreators(user: AuthUser): Promise<BlockedCreator[]> {
    const actor = requireBrand(user, BRAND_ANY_ROLE);
    const rows = await this.brandPrisma.brandBlockedCreator.findMany({
      where: { brandId: actor.brandId },
      orderBy: { createdAt: 'desc' },
      select: { creatorId: true, reason: true, createdAt: true, creator: { select: { name: true, handle: true, avatarUrl: true } } },
    });
    return rows.map((r) => ({
      creatorId: r.creatorId,
      name: r.creator.name,
      handle: r.creator.handle,
      avatarUrl: r.creator.avatarUrl ?? null,
      reason: r.reason ?? null,
      blockedAt: r.createdAt.toISOString(),
    }));
  }

  async blockCreator(user: AuthUser, body: BlockCreatorBody, ip?: string): Promise<BlockedCreator[]> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    const creator = await this.brandPrisma.creator.findFirst({ where: { id: body.creatorId, deletedAt: null }, select: { id: true } });
    if (!creator) throw AppError.notFound('Creator');
    await this.prisma.brandBlockedCreator.upsert({
      where: { brandId_creatorId: { brandId: actor.brandId, creatorId: body.creatorId } },
      create: { brandId: actor.brandId, creatorId: body.creatorId, reason: body.reason ?? null },
      update: { reason: body.reason ?? null },
    });
    await this.audit.record({
      actorId: user.userId,
      action: 'brand.block_creator',
      entityType: 'creator',
      entityId: body.creatorId,
      orgId: actor.brandId,
      after: { reason: body.reason ?? null },
      ip: ip ?? null,
    });
    return this.listBlockedCreators(user);
  }

  async unblockCreator(user: AuthUser, creatorId: string, ip?: string): Promise<{ ok: true }> {
    const actor = requireBrand(user, BRAND_CAMPAIGN_EDITOR_ROLES);
    const res = await this.prisma.brandBlockedCreator.deleteMany({ where: { brandId: actor.brandId, creatorId } });
    if (res.count === 0) throw AppError.notFound('Blocked creator');
    await this.audit.record({ actorId: user.userId, action: 'brand.unblock_creator', entityType: 'creator', entityId: creatorId, orgId: actor.brandId, ip: ip ?? null });
    return { ok: true };
  }
}
