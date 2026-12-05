import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { CacheService } from '../../infra/cache/cache.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { requireBrand } from '../marketplace/access.js';
import { TeamService } from '../marketplace/team/team.service.js';
import { AGENCY_PERMISSION_OPTIONS, type AgencyGrantPatch, type AgencyInviteBody } from './brandtools.schemas.js';
import { RoiService } from './roi.service.js';

type GrantRow = { id: string; email: string; agencyName: string; permissions: string[]; userId: string | null; createdAt: Date };

@Injectable()
export class AgencyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly team: TeamService,
    private readonly roi: RoiService,
  ) {}

  async myBrands(user: AuthUser) {
    requireBrand(user);
    const me = await this.prisma.user.findUnique({ where: { id: user.userId }, select: { email: true } });
    const email = me?.email?.toLowerCase();
    const members = await this.prisma.brandMember.findMany({
      where: { userId: user.userId, removedAt: null, brand: { deletedAt: null } },
      orderBy: { joinedAt: 'asc' },
      select: { brandId: true, role: true, brand: { select: { name: true, logoUrl: true, categoryKey: true } } },
    });
    const grants = await this.prisma.brandAgencyGrant.findMany({
      where: { brandId: { in: members.map((m) => m.brandId) }, revokedAt: null, OR: [{ userId: user.userId }, ...(email ? [{ email }] : [])] },
      select: { brandId: true, agencyName: true, permissions: true },
    });
    const byBrand = new Map(grants.map((g) => [g.brandId, g]));
    const items = await Promise.all(
      members.map(async (m) => {
        const g = byBrand.get(m.brandId);
        return {
          brandId: m.brandId,
          name: m.brand.name,
          logoUrl: m.brand.logoUrl,
          categoryKey: m.brand.categoryKey,
          role: m.role,
          active: m.brandId === user.brandId,
          agency: g ? { agencyName: g.agencyName, permissions: g.permissions } : null,
          stats: await this.roi.quick(m.brandId),
        };
      }),
    );
    return { items };
  }

  async grants(user: AuthUser) {
    const actor = requireBrand(user);
    const rows = await this.prisma.brandAgencyGrant.findMany({ where: { brandId: actor.brandId, revokedAt: null }, orderBy: { createdAt: 'desc' } });
    await this.linkUsers(actor.brandId, rows);
    const users = await this.usersFor(rows);
    return { items: rows.map((r) => this.toDto(r, users)), permissionOptions: AGENCY_PERMISSION_OPTIONS };
  }

  async invite(user: AuthUser, body: AgencyInviteBody, ip?: string) {
    const actor = requireBrand(user, ['owner']);
    const email = body.email.trim().toLowerCase();
    const me = await this.prisma.user.findUnique({ where: { id: user.userId }, select: { email: true } });
    if (me?.email?.toLowerCase() === email) throw AppError.forbidden('You cannot grant agency access to yourself');
    const existing = await this.prisma.brandMember.findFirst({ where: { brandId: actor.brandId, removedAt: null, user: { email: { equals: email, mode: 'insensitive' } } }, select: { id: true, role: true } });
    if (existing?.role === 'owner') throw AppError.forbidden('Agency access cannot be granted to a brand owner');
    const prior = await this.prisma.brandAgencyGrant.findUnique({ where: { brandId_email: { brandId: actor.brandId, email } }, select: { revokedAt: true, createdMember: true } });
    if (!existing) await this.team.invite(user, [{ email, role: body.role }], ip);
    const createdMember = !existing || Boolean(prior && !prior.revokedAt && prior.createdMember);
    const row = await this.prisma.brandAgencyGrant.upsert({
      where: { brandId_email: { brandId: actor.brandId, email } },
      create: { brandId: actor.brandId, email, agencyName: body.agencyName, permissions: body.permissions, invitedById: user.userId, createdMember },
      update: { agencyName: body.agencyName, permissions: body.permissions, revokedAt: null, invitedById: user.userId, createdMember },
    });
    await this.flush(actor.brandId, row);
    return this.toDto(row, await this.usersFor([row]));
  }

  async patch(user: AuthUser, id: string, body: AgencyGrantPatch) {
    const actor = requireBrand(user, ['owner']);
    const row = await this.prisma.brandAgencyGrant.findFirst({ where: { id, brandId: actor.brandId, revokedAt: null } });
    if (!row) throw AppError.notFound('Agency access');
    const updated = await this.prisma.brandAgencyGrant.update({ where: { id }, data: { permissions: body.permissions } });
    await this.flush(actor.brandId, updated);
    return this.toDto(updated, await this.usersFor([updated]));
  }

  async revoke(user: AuthUser, id: string, ip?: string): Promise<void> {
    const actor = requireBrand(user, ['owner']);
    const row = await this.prisma.brandAgencyGrant.findFirst({ where: { id, brandId: actor.brandId, revokedAt: null } });
    if (!row) throw AppError.notFound('Agency access');
    await this.prisma.brandAgencyGrant.update({ where: { id }, data: { revokedAt: new Date() } });
    if (row.createdMember) {
      const member = await this.prisma.brandMember.findFirst({ where: { brandId: actor.brandId, removedAt: null, user: { email: { equals: row.email, mode: 'insensitive' } } }, select: { id: true, role: true, userId: true } });
      if (member && member.role !== 'owner' && member.userId !== user.userId) await this.team.remove(user, member.id, ip);
      const invites = await this.prisma.brandInvite.findMany({ where: { brandId: actor.brandId, email: row.email, status: 'pending' }, select: { id: true } });
      for (const inv of invites) await this.team.revoke(user, inv.id, ip);
    }
    await this.flush(actor.brandId, row);
  }

  private async linkUsers(brandId: string, rows: GrantRow[]) {
    for (const r of rows.filter((x) => !x.userId)) {
      const m = await this.prisma.brandMember.findFirst({ where: { brandId, removedAt: null, user: { email: r.email } }, select: { userId: true } });
      if (m) {
        await this.prisma.brandAgencyGrant.update({ where: { id: r.id }, data: { userId: m.userId } });
        r.userId = m.userId;
      }
    }
  }

  private async usersFor(rows: GrantRow[]) {
    const emails = rows.map((r) => r.email);
    const list = await this.prisma.user.findMany({ where: { email: { in: emails }, brandMembers: { some: {} } }, select: { id: true, email: true, name: true } });
    return new Map(list.map((u) => [u.email!.toLowerCase(), u]));
  }

  private async flush(brandId: string, row: GrantRow) {
    const u = await this.prisma.user.findFirst({ where: { email: { equals: row.email.toLowerCase(), mode: 'insensitive' } }, select: { id: true } });
    if (u) await this.cache.del(`agency-grant:${brandId}:${u.id}`);
  }

  private toDto(r: GrantRow, users: Map<string, { id: string; name: string }>) {
    const u = users.get(r.email);
    return { id: r.id, email: r.email, agencyName: r.agencyName, permissions: r.permissions, userId: r.userId ?? u?.id ?? null, name: u?.name ?? null, joined: Boolean(r.userId), createdAt: r.createdAt.toISOString() };
  }
}
