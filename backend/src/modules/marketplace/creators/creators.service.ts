import { Injectable } from '@nestjs/common';
import type {
  BlockBrandBody,
  BlockedBrand,
  CreatorDashboard,
  CreatorProfile,
  CreatorProfileUpdateBody,
  CreatorPublic,
  CreatorSettings,
  CreatorSettingsUpdateBody,
  Credits,
  KycStatus,
  SocialAccount,
} from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { BrandPrismaService } from '../../../infra/prisma/brand-prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { ReportsService } from '../../intel/reports/reports.service.js';
import { requireCreator } from '../access.js';
import { CreditsService } from '../credits/credits.service.js';
import { MODERATION_ENTITY } from '../marketplace.constants.js';
import { uniqueStrings } from '../marketplace.util.js';
import { CREATOR_PUBLIC_SELECT, PORTFOLIO_SELECT, toCreatorPublic, toPortfolioItem } from '../mappers.js';
import { MediaService } from '../media.service.js';
import { ModerationService } from '../moderation/moderation.service.js';

export const DEFAULT_CREATOR_SETTINGS: CreatorSettings = {
  notifications: {
    push: true,
    email: true,
    whatsapp: true,
    newCampaigns: true,
    applicationUpdates: true,
    payouts: true,
    reminders: true,
  },
  language: 'en',
  profileVisible: true,
  preferredCategories: [],
};

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function mergeCreatorSettings(stored: unknown): CreatorSettings {
  const s = asObject(stored);
  const n = asObject(s.notifications);
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  const d = DEFAULT_CREATOR_SETTINGS;
  return {
    notifications: {
      push: bool(n.push, d.notifications.push),
      email: bool(n.email, d.notifications.email),
      whatsapp: bool(n.whatsapp, d.notifications.whatsapp),
      newCampaigns: bool(n.newCampaigns, d.notifications.newCampaigns),
      applicationUpdates: bool(n.applicationUpdates, d.notifications.applicationUpdates),
      payouts: bool(n.payouts, d.notifications.payouts),
      reminders: bool(n.reminders, d.notifications.reminders),
    },
    language: s.language === 'hi' ? 'hi' : 'en',
    profileVisible: bool(s.profileVisible, d.profileVisible),
    preferredCategories: Array.isArray(s.preferredCategories) ? s.preferredCategories.filter((c): c is string => typeof c === 'string').slice(0, 12) : [],
  };
}

@Injectable()
export class CreatorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brandPrisma: BrandPrismaService,
    private readonly moderation: ModerationService,
    private readonly media: MediaService,
    private readonly credits: CreditsService,
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
  ) {}

  async getPublic(creatorId: string, withPortfolio = false): Promise<CreatorPublic> {
    const row = await this.brandPrisma.creator.findFirst({
      where: { id: creatorId, deletedAt: null, status: 'active' },
      select: CREATOR_PUBLIC_SELECT,
    });
    if (!row) throw AppError.notFound('Creator');
    const portfolio = withPortfolio
      ? await this.brandPrisma.portfolioItem.findMany({ where: { creatorId }, orderBy: { position: 'asc' }, select: PORTFOLIO_SELECT })
      : null;
    return toCreatorPublic(row, portfolio);
  }

  async getProfile(user: AuthUser): Promise<CreatorProfile> {
    const creatorId = requireCreator(user);
    return this.buildProfile(creatorId);
  }

  async buildProfile(creatorId: string): Promise<CreatorProfile> {
    const row = await this.prisma.creator.findFirst({
      where: { id: creatorId, deletedAt: null },
      select: {
        ...CREATOR_PUBLIC_SELECT,
        bio: true,
        ratePaise: true,
        kycStatus: true,
        portfolio: { select: PORTFOLIO_SELECT, orderBy: { position: 'asc' } },
        socialAccounts: {
          select: { platform: true, username: true, connected: true, status: true, followers: true, lastSyncedAt: true },
          orderBy: { platform: 'asc' },
        },
      },
    });
    if (!row) throw AppError.notFound('Creator');
    const contact = await this.prisma.creatorContact.findPlain(creatorId);
    const socials: SocialAccount[] = row.socialAccounts.map((s) => ({
      platform: s.platform,
      username: s.username,
      connected: s.connected,
      status: s.status,
      followers: s.followers ?? null,
      lastSyncedAt: s.lastSyncedAt ? s.lastSyncedAt.toISOString() : null,
    }));
    return {
      ...toCreatorPublic(row),
      portfolio: row.portfolio.map(toPortfolioItem),
      bio: row.bio ?? null,
      ratePaise: row.ratePaise === null ? null : Number(row.ratePaise),
      email: contact?.email ?? '',
      whatsapp: contact?.whatsapp ?? contact?.phone ?? '',
      socials,
      kycStatus: row.kycStatus as KycStatus,
    };
  }

  async updateProfile(user: AuthUser, body: CreatorProfileUpdateBody): Promise<CreatorProfile> {
    const creatorId = requireCreator(user);
    const existing = await this.prisma.creator.findFirst({
      where: { id: creatorId, deletedAt: null },
      select: { id: true, name: true, bio: true, categoryKey: true, city: true, state: true, avatarKey: true, coverKey: true, ratePaise: true, yearsExperience: true },
    });
    if (!existing) throw AppError.notFound('Creator');

    if (body.category !== undefined) {
      const cat = await this.prisma.category.findFirst({ where: { key: body.category, active: true }, select: { key: true } });
      if (!cat) throw AppError.badRequest('INVALID_CATEGORY', 'Unknown category', { category: body.category });
    }
    let languages: string[] | undefined;
    if (body.languages !== undefined) {
      languages = uniqueStrings(body.languages);
      const found = await this.prisma.language.findMany({ where: { code: { in: languages }, active: true }, select: { code: true } });
      if (found.length !== languages.length) {
        const known = new Set(found.map((l) => l.code));
        throw AppError.badRequest('INVALID_LANGUAGE', 'Unknown language code', { unknown: languages.filter((l) => !known.has(l)) });
      }
    }
    let cityTier: number | null | undefined;
    if (body.city !== undefined) {
      const city = await this.prisma.city.findFirst({
        where: { name: { equals: body.city, mode: 'insensitive' }, ...(body.state ? { state: { equals: body.state, mode: 'insensitive' } } : {}) },
        select: { tier: true },
      });
      cityTier = city?.tier ?? null;
    }

    if (body.email !== undefined || body.whatsapp !== undefined) {
      const current = await this.prisma.creatorContact.findPlain(creatorId);
      const email = body.email ?? current?.email;
      if (!email) throw AppError.badRequest('EMAIL_REQUIRED', 'An email address is required');
      if (body.email !== undefined) {
        const owner = await this.prisma.creatorContact.findCreatorIdByEmail(body.email);
        if (owner && owner !== creatorId) throw AppError.conflict('EMAIL_IN_USE', 'This email is used by another account');
      }
      if (body.whatsapp !== undefined) {
        const owner = await this.prisma.creatorContact.findCreatorIdByPhone(body.whatsapp);
        if (owner && owner !== creatorId) throw AppError.conflict('PHONE_IN_USE', 'This number is used by another account');
      }
      await this.prisma.creatorContact.upsertPlain(creatorId, {
        email,
        phone: current?.phone ?? body.whatsapp ?? null,
        whatsapp: body.whatsapp ?? current?.whatsapp ?? null,
      });
    }

    const bio = body.bio !== undefined && body.bio !== null ? this.moderation.inspect(body.bio) : null;
    const avatar =
      body.avatarKey && body.avatarKey !== existing.avatarKey
        ? await this.media.attachPublic(user.userId, body.avatarKey, 'avatar', 'creator', creatorId)
        : null;
    const cover =
      body.coverKey && body.coverKey !== existing.coverKey
        ? await this.media.attachPublic(user.userId, body.coverKey, 'portfolio_cover', 'creator_cover', creatorId)
        : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.creator.update({
        where: { id: creatorId },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.bio === null ? { bio: null } : bio ? { bio: bio.text } : {}),
          ...(body.category !== undefined ? { categoryKey: body.category } : {}),
          ...(body.city !== undefined ? { city: body.city, cityTier: cityTier ?? null } : {}),
          ...(body.state !== undefined ? { state: body.state } : {}),
          ...(body.ratePaise !== undefined ? { ratePaise: body.ratePaise === null ? null : BigInt(body.ratePaise) } : {}),
          ...(body.yearsExperience !== undefined ? { yearsExperience: body.yearsExperience } : {}),
          ...(avatar ? { avatarKey: avatar.key, avatarUrl: avatar.url } : {}),
          ...(cover ? { coverKey: cover.key, coverUrl: cover.url } : {}),
        },
      });
      if (avatar) {
        await tx.user.update({ where: { id: user.userId }, data: { avatarKey: avatar.key, avatarUrl: avatar.url } });
        if (existing.avatarKey) await this.media.release(existing.avatarKey, tx);
      }
      if (cover && existing.coverKey) await this.media.release(existing.coverKey, tx);
      if (body.name !== undefined) await tx.user.update({ where: { id: user.userId }, data: { name: body.name } });
      if (languages) {
        await tx.creatorLanguage.deleteMany({ where: { creatorId } });
        await tx.creatorLanguage.createMany({ data: languages.map((languageCode) => ({ creatorId, languageCode })) });
      }
      if (bio) await this.moderation.record(bio, MODERATION_ENTITY.creatorBio, creatorId, 'bio', user.userId, tx);
    });

    await this.audit.record({
      actorId: user.userId,
      action: 'creator.profile.update',
      entityType: 'creator',
      entityId: creatorId,
      before: { name: existing.name, category: existing.categoryKey, city: existing.city },
      after: {
        fields: Object.keys(body).filter((k) => k !== 'email' && k !== 'whatsapp'),
        contactChanged: body.email !== undefined || body.whatsapp !== undefined,
      },
    });
    return this.buildProfile(creatorId);
  }

  async getSettings(user: AuthUser): Promise<CreatorSettings> {
    requireCreator(user);
    const row = await this.prisma.userSetting.findUnique({ where: { userId: user.userId } });
    return mergeCreatorSettings(row?.data);
  }

  async updateSettings(user: AuthUser, body: CreatorSettingsUpdateBody): Promise<CreatorSettings> {
    requireCreator(user);
    const current = await this.getSettings(user);
    const next = mergeCreatorSettings({
      ...current,
      ...body,
      notifications: { ...current.notifications, ...(body.notifications ?? {}) },
    });
    await this.prisma.userSetting.upsert({
      where: { userId: user.userId },
      create: { userId: user.userId, data: next },
      update: { data: next },
    });
    return next;
  }

  async listBlockedBrands(user: AuthUser): Promise<BlockedBrand[]> {
    const creatorId = requireCreator(user);
    const rows = await this.prisma.creatorBlockedBrand.findMany({
      where: { creatorId },
      orderBy: { createdAt: 'desc' },
      select: { brandId: true, createdAt: true, brand: { select: { name: true, logoUrl: true } } },
    });
    return rows.map((r) => ({ brandId: r.brandId, name: r.brand.name, logoUrl: r.brand.logoUrl ?? null, blockedAt: r.createdAt.toISOString() }));
  }

  async blockBrand(user: AuthUser, body: BlockBrandBody): Promise<BlockedBrand[]> {
    const creatorId = requireCreator(user);
    const brand = await this.prisma.brand.findFirst({ where: { id: body.brandId, deletedAt: null }, select: { id: true } });
    if (!brand) throw AppError.notFound('Brand');
    await this.prisma.creatorBlockedBrand.upsert({
      where: { creatorId_brandId: { creatorId, brandId: body.brandId } },
      create: { creatorId, brandId: body.brandId },
      update: {},
    });
    await this.audit.record({ actorId: user.userId, action: 'creator.block_brand', entityType: 'brand', entityId: body.brandId });
    return this.listBlockedBrands(user);
  }

  async unblockBrand(user: AuthUser, brandId: string): Promise<{ ok: true }> {
    const creatorId = requireCreator(user);
    const res = await this.prisma.creatorBlockedBrand.deleteMany({ where: { creatorId, brandId } });
    if (res.count === 0) throw AppError.notFound('Blocked brand');
    await this.audit.record({ actorId: user.userId, action: 'creator.unblock_brand', entityType: 'brand', entityId: brandId });
    return { ok: true };
  }

  async dashboard(user: AuthUser): Promise<CreatorDashboard> {
    const creatorId = requireCreator(user);
    return (await this.reports.creatorDashboard(creatorId)) as CreatorDashboard;
  }

  async getCredits(user: AuthUser): Promise<Credits> {
    return this.credits.getCredits(requireCreator(user));
  }
}
