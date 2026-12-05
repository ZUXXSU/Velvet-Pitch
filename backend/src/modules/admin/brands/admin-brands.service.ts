import type { Prisma } from '../../../generated/prisma/client.js';
import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { MailService } from '../../../infra/cloud/mail/mail.service.js';
import { StorageService } from '../../../infra/cloud/storage/storage.service.js';
import { ConfigService } from '../../../config/config.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import type { AdminBrandCreate, AdminBrandPatch, AdminBrandQuery } from '../admin.schemas.js';
import { pageMeta, parseSort, toBrandAdmin, toIso, type BrandRow } from '../admin.mappers.js';
import { ADMIN_MAIL_TEMPLATES } from '../admin.constants.js';

type BrandOrderBy = Prisma.BrandOrderByWithRelationInput | Prisma.BrandOrderByWithRelationInput[];
type BrandWhere = Prisma.BrandWhereInput;

const BRAND_SORT = ['createdAt', 'name', 'verifiedAt'] as const;
const OWNER_INVITE_TTL_DAYS = 7;

@Injectable()
export class AdminBrandsService {
  private readonly logger = new Logger(AdminBrandsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async list(q: AdminBrandQuery) {
    const and: BrandWhere[] = [{ deletedAt: null }];
    if (q.q) {
      and.push({
        OR: [
          { name: { contains: q.q, mode: 'insensitive' } },
          { legalName: { contains: q.q, mode: 'insensitive' } },
          { gstin: { contains: q.q.toUpperCase() } },
        ],
      });
    }
    if (q.verified !== undefined) and.push({ verified: q.verified });
    if (q.status) and.push({ status: q.status });
    if (q.category) and.push({ categoryKey: q.category });
    const where: BrandWhere = { AND: and };
    const { field, dir } = parseSort(q.sort, BRAND_SORT, 'createdAt');

    const [rows, total] = await Promise.all([
      this.prisma.brand.findMany({
        where,
        orderBy: [{ [field]: dir }, { id: 'asc' }] as BrandOrderBy,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { _count: { select: { campaigns: true, members: { where: { removedAt: null } } } } },
      }),
      this.prisma.brand.count({ where }),
    ]);
    return {
      data: rows.map((b) => toBrandAdmin(b as unknown as BrandRow, { campaigns: b._count.campaigns, members: b._count.members })),
      meta: pageMeta(q.page, q.pageSize, total),
    };
  }

  async get(id: string) {
    const brand = await this.prisma.brand.findFirst({
      where: { id, deletedAt: null },
      include: {
        _count: { select: { campaigns: true, members: { where: { removedAt: null } } } },
        members: {
          where: { removedAt: null },
          select: { id: true, userId: true, role: true, joinedAt: true, lastActiveAt: true, user: { select: { name: true, email: true, avatarUrl: true } } },
          orderBy: { joinedAt: 'asc' },
        },
        invites: {
          where: { status: 'pending' },
          select: { id: true, email: true, role: true, sentAt: true, expiresAt: true },
          orderBy: { sentAt: 'desc' },
        },
      },
    });
    if (!brand) throw new AppError('NOT_FOUND', 'Brand not found', 404);
    const liveCampaigns = await this.prisma.campaign.count({ where: { brandId: id, status: 'live', deletedAt: null } });
    return {
      ...toBrandAdmin(brand as unknown as BrandRow, { campaigns: brand._count.campaigns, members: brand._count.members, liveCampaigns }),
      team: brand.members.map((m) => ({
        id: m.id,
        userId: m.userId,
        name: m.user.name,
        email: m.user.email ?? '',
        role: m.role,
        avatarUrl: m.user.avatarUrl ?? undefined,
        lastActiveAt: toIso(m.lastActiveAt),
      })),
      invites: brand.invites.map((i) => ({ id: i.id, email: i.email, role: i.role, sentAt: i.sentAt.toISOString(), expiresAt: i.expiresAt.toISOString() })),
    };
  }

  async create(body: AdminBrandCreate, actor: AuthUser, ip?: string) {
    await this.assertCategory(body.category);
    if (body.gstin) {
      const dupe = await this.prisma.brand.findFirst({ where: { gstin: body.gstin }, select: { id: true } });
      if (dupe) throw new AppError('GSTIN_EXISTS', 'A brand with this GSTIN already exists', 409, { brandId: dupe.id });
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + OWNER_INVITE_TTL_DAYS * 86_400_000);
    const verified = body.verified === true;

    const { brand, invite } = await this.prisma.$transaction(async (tx) => {
      const brand = await tx.brand.create({
        data: {
          name: body.name,
          legalName: body.legalName ?? null,
          gstin: body.gstin ?? null,
          stateCode: body.gstin ? body.gstin.slice(0, 2) : null,
          categoryKey: body.category,
          city: body.city ?? null,
          state: body.state ?? null,
          website: body.website ?? null,
          about: body.about ?? null,
          logoKey: body.logoKey ?? null,
          logoUrl: body.logoKey ? this.storage.publicUrl(body.logoKey) : null,
          billingEmail: body.billingEmail ?? body.owner.email,
          status: 'active',
          verified,
          verifiedAt: verified ? new Date() : null,
          verifiedById: verified ? actor.userId : null,
        },
      });
      const invite = await tx.brandInvite.create({
        data: { brandId: brand.id, email: body.owner.email, role: 'owner', tokenHash, invitedById: actor.userId, expiresAt },
      });
      return { brand, invite };
    });

    await this.sendOwnerInvite(brand.name, body.owner.email, body.owner.name, token, expiresAt);
    await this.audit.record({
      actorId: actor.userId,
      action: 'brand.create',
      entityType: 'brand',
      entityId: brand.id,
      after: { name: brand.name, gstin: brand.gstin, verified, ownerInviteId: invite.id },
      ip,
    });
    return this.get(brand.id);
  }

  async patch(id: string, body: AdminBrandPatch, actor: AuthUser, ip?: string) {
    const before = await this.prisma.brand.findFirst({ where: { id, deletedAt: null } });
    if (!before) throw new AppError('NOT_FOUND', 'Brand not found', 404);
    if (body.category) await this.assertCategory(body.category);
    if (body.gstin && body.gstin !== before.gstin) {
      const dupe = await this.prisma.brand.findFirst({ where: { gstin: body.gstin, NOT: { id } }, select: { id: true } });
      if (dupe) throw new AppError('GSTIN_EXISTS', 'A brand with this GSTIN already exists', 409);
    }
    const { category, ...rest } = body;
    const data = {
      ...rest,
      ...(category ? { categoryKey: category } : {}),
      ...(body.gstin !== undefined ? { stateCode: body.gstin ? body.gstin.slice(0, 2) : null } : {}),
      ...(body.gstin !== undefined && body.gstin !== before.gstin ? { verified: false, verifiedAt: null, verifiedById: null } : {}),
    };
    await this.prisma.brand.update({ where: { id }, data });
    await this.audit.record({
      actorId: actor.userId,
      action: 'brand.update',
      entityType: 'brand',
      entityId: id,
      before: pick(before as unknown as Record<string, unknown>, Object.keys(data)),
      after: data,
      ip,
    });
    return this.get(id);
  }

  async verify(id: string, actor: AuthUser, ip?: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id, deletedAt: null }, select: { id: true, verified: true, gstin: true, status: true } });
    if (!brand) throw new AppError('NOT_FOUND', 'Brand not found', 404);
    if (!brand.gstin) throw new AppError('GSTIN_REQUIRED', 'Brand must have a GSTIN before it can be verified', 422);
    if (!brand.verified) {
      await this.prisma.brand.update({
        where: { id },
        data: { verified: true, verifiedAt: new Date(), verifiedById: actor.userId, ...(brand.status === 'pending' ? { status: 'active' } : {}) },
      });
      await this.audit.record({
        actorId: actor.userId,
        action: 'brand.verify',
        entityType: 'brand',
        entityId: id,
        before: { verified: false },
        after: { verified: true },
        ip,
      });
    }
    return this.get(id);
  }

  private async assertCategory(key: string) {
    const cat = await this.prisma.category.findUnique({ where: { key }, select: { key: true, active: true } });
    if (!cat || !cat.active) throw new AppError('INVALID_CATEGORY', `Unknown category "${key}"`, 422);
  }

  private async sendOwnerInvite(brandName: string, email: string, name: string | undefined, token: string, expiresAt: Date) {
    const base = String(this.config.get('PUBLIC_WEB_URL')).replace(/\/$/, '');
    const acceptUrl = `${base}/invite/accept/?token=${encodeURIComponent(token)}`;
    try {
      await this.mail.send({
        to: email,
        template: ADMIN_MAIL_TEMPLATES.brandOwnerInvite,
        data: {
          brandName,
          name: name ?? '',
          inviterName: 'The Velvet Pitch team',
          roleLabel: 'Owner',
          acceptUrl,
          expiresOn: expiresAt.toISOString().slice(0, 10),
        },
      });
    } catch (err) {
      this.logger.error({ err, brandName }, 'Failed to send brand owner invite email');
    }
  }
}

function pick(obj: Record<string, unknown>, keys: string[]) {
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = obj[k];
  return out;
}
