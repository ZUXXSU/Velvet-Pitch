import { Injectable } from '@nestjs/common';
import type { DeviceRegisterBody, Me, OnboardingStage } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AbilityFactory } from '../../../common/casl/ability.factory.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';

export type SessionRole = 'creator' | 'brand' | 'admin';

export interface SessionDto {
  user: { id: string; kind: string; name: string; avatarUrl: string | null; email: string | null; phone: string | null };
  roles: SessionRole[];
  primaryRole: SessionRole;
  creator: { id: string; name: string; handle: string | null; avatarUrl: string | null; onboardingStage: string; tier: string | null } | null;
  brandMemberships: {
    brandId: string;
    name: string;
    logoUrl: string | null;
    role: string;
    status: string;
    active: boolean;
    pages: { id: string; slug: string; name: string; logoUrl: string | null; verified: boolean; role: 'owner' | 'editor' | 'analyst' }[];
  }[];
  onboardingStage: string | null;
  permissions: string[];
}

@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilities: AbilityFactory,
  ) {}

  async build(userId: string, brandIdHint?: string | null): Promise<Me> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        kind: true,
        name: true,
        avatarUrl: true,
        status: true,
        creator: { select: { id: true, avatarUrl: true, onboardingStage: true } },
        brandMembers: {
          where: { removedAt: null, brand: { deletedAt: null } },
          orderBy: { joinedAt: 'asc' },
          select: { brandId: true, role: true, brand: { select: { status: true, name: true } } },
        },
      },
    });
    if (!user || user.status === 'deleted') throw AppError.unauthenticated('Account not found');
    const membership = user.brandMembers.find((m) => m.brandId === brandIdHint) ?? user.brandMembers[0];
    const access = await this.abilities.resolve({ userId: user.id, kind: user.kind, brandRole: membership?.role ?? null });
    let onboardingStage: OnboardingStage | null = null;
    if (user.kind === 'creator') onboardingStage = user.creator?.onboardingStage ?? 'signup';
    if (user.kind === 'brand_member') onboardingStage = membership ? (membership.brand.status === 'pending' ? 'profile' : 'complete') : 'signup';
    return {
      id: user.id,
      kind: user.kind,
      name: user.name,
      avatarUrl: user.avatarUrl ?? user.creator?.avatarUrl ?? null,
      creatorId: user.creator?.id ?? null,
      brandId: membership?.brandId ?? null,
      brandRole: membership?.role ?? null,
      adminRoles: access.adminRoles,
      permissions: access.permissions,
      onboardingStage,
    };
  }

  async session(userId: string, brandIdHint?: string | null): Promise<SessionDto> {
    const me = await this.build(userId, brandIdHint);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        email: true,
        phone: true,
        creator: { select: { id: true, name: true, handle: true, avatarUrl: true, onboardingStage: true, tier: true } },
        brandMembers: {
          where: { removedAt: null, brand: { deletedAt: null } },
          orderBy: { joinedAt: 'asc' },
          select: {
            role: true,
            brand: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
                status: true,
                pageAccounts: {
                  where: { page: { deletedAt: null } },
                  orderBy: { addedAt: 'asc' },
                  select: { role: true, page: { select: { id: true, slug: true, name: true, logoUrl: true, verified: true } } },
                },
              },
            },
          },
        },
      },
    });
    const roles: SessionRole[] = [];
    if (me.kind === 'creator' || user.creator) roles.push('creator');
    if (user.brandMembers.length) roles.push('brand');
    if (me.kind === 'admin') roles.push('admin');
    const primaryRole: SessionRole = me.kind === 'admin' ? 'admin' : me.kind === 'brand_member' ? 'brand' : 'creator';
    return {
      user: { id: me.id, kind: me.kind, name: me.name, avatarUrl: me.avatarUrl ?? null, email: user.email ?? null, phone: user.phone ?? null },
      roles,
      primaryRole,
      creator: user.creator
        ? {
            id: user.creator.id,
            name: user.creator.name,
            handle: user.creator.handle ?? null,
            avatarUrl: user.creator.avatarUrl ?? null,
            onboardingStage: user.creator.onboardingStage,
            tier: user.creator.tier ?? null,
          }
        : null,
      brandMemberships: user.brandMembers.map((m) => ({
        brandId: m.brand.id,
        name: m.brand.name,
        logoUrl: m.brand.logoUrl ?? null,
        role: m.role,
        status: m.brand.status,
        active: m.brand.id === me.brandId,
        pages: m.brand.pageAccounts.map((a) => ({ ...a.page, logoUrl: a.page.logoUrl ?? null, role: a.role })),
      })),
      onboardingStage: me.onboardingStage ?? null,
      permissions: me.permissions,
    };
  }

  async registerDevice(user: AuthUser, body: DeviceRegisterBody): Promise<{ ok: true }> {
    await this.prisma.deviceToken.upsert({
      where: { token: body.token },
      create: { userId: user.userId, token: body.token, platform: body.platform },
      update: { userId: user.userId, platform: body.platform, lastSeenAt: new Date(), invalidAt: null },
    });
    const count = await this.prisma.deviceToken.count({ where: { userId: user.userId } });
    if (count > 10) {
      const stale = await this.prisma.deviceToken.findMany({
        where: { userId: user.userId },
        orderBy: { lastSeenAt: 'asc' },
        take: count - 10,
        select: { id: true },
      });
      await this.prisma.deviceToken.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
    }
    return { ok: true };
  }

  async removeDevice(user: AuthUser, token: string): Promise<{ ok: true }> {
    await this.prisma.deviceToken.deleteMany({ where: { userId: user.userId, token } });
    return { ok: true };
  }
}
