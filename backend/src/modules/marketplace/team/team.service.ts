import { Injectable, Logger } from '@nestjs/common';
import { BRAND_ROLE_LABELS, type BrandRole, type InviteAcceptBody, type Team, type TeamInvite, type TeamInvitesBody, type TeamMember } from '@velvet/shared';
import { PrismaService, type PrismaTx } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { MailService } from '../../../infra/cloud/mail/mail.service.js';
import { CacheService } from '../../../infra/cache/cache.service.js';
import { ConfigService } from '../../../config/config.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { PasswordService } from '../../core/auth/password.service.js';
import { requireBrand } from '../access.js';
import { BRAND_ANY_ROLE, INVITE_MAX_RESENDS, INVITE_TTL_DAYS } from '../marketplace.constants.js';
import { isPrismaUniqueViolation } from '../marketplace.util.js';
import { MarketplaceNotifier } from '../notifier.service.js';

export interface InviteAcceptResult {
  brandId: string;
  brandName: string;
  role: BrandRole;
  userId: string;
  nextStep: 'sign_in' | 'set_password' | 'refresh_session';
  setPasswordToken?: string;
  setPasswordExpiresAt?: string;
}

@Injectable()
export class TeamService {
  private readonly logger = new Logger(TeamService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly mail: MailService,
    private readonly cache: CacheService,
    private readonly config: ConfigService,
    private readonly notifier: MarketplaceNotifier,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
  ) {}

  async team(user: AuthUser): Promise<Team> {
    const actor = requireBrand(user, BRAND_ANY_ROLE);
    const [members, invites] = await Promise.all([
      this.prisma.brandMember.findMany({
        where: { brandId: actor.brandId, removedAt: null },
        orderBy: { joinedAt: 'asc' },
        select: {
          id: true,
          userId: true,
          role: true,
          lastActiveAt: true,
          user: { select: { name: true, email: true, avatarUrl: true, lastActiveAt: true } },
        },
      }),
      this.prisma.brandInvite.findMany({
        where: { brandId: actor.brandId, status: 'pending', expiresAt: { gt: new Date() } },
        orderBy: { sentAt: 'desc' },
        select: { id: true, email: true, role: true, sentAt: true, expiresAt: true },
      }),
    ]);
    return {
      members: members.map(
        (m): TeamMember => ({
          id: m.id,
          userId: m.userId,
          name: m.user.name,
          email: m.user.email ?? '',
          role: m.role,
          avatarUrl: m.user.avatarUrl ?? null,
          lastActiveAt: (m.lastActiveAt ?? m.user.lastActiveAt)?.toISOString() ?? null,
        }),
      ),
      invites: invites.map((i) => this.toInvite(i)),
    };
  }

  private toInvite(i: { id: string; email: string; role: BrandRole; sentAt: Date; expiresAt: Date }): TeamInvite {
    return { id: i.id, email: i.email, role: i.role, sentAt: i.sentAt.toISOString(), expiresAt: i.expiresAt.toISOString() };
  }

  async invite(user: AuthUser, body: TeamInvitesBody, ip?: string): Promise<TeamInvite[]> {
    const actor = requireBrand(user, ['owner']);
    const brand = await this.prisma.brand.findFirst({ where: { id: actor.brandId, deletedAt: null }, select: { id: true, name: true, status: true } });
    if (!brand) throw AppError.notFound('Brand');
    if (brand.status === 'suspended') throw new AppError('ACCOUNT_SUSPENDED', 'This brand workspace is suspended', 403);
    const inviter = await this.prisma.user.findUnique({ where: { id: user.userId }, select: { name: true } });
    const out: TeamInvite[] = [];
    for (const item of body) {
      const email = item.email.trim().toLowerCase();
      const existingMember = await this.prisma.brandMember.findFirst({
        where: { brandId: actor.brandId, removedAt: null, user: { email } },
        select: { id: true },
      });
      if (existingMember) throw AppError.conflict('ALREADY_MEMBER', `${email} is already a team member`, { email });
      const otherKind = await this.prisma.user.findFirst({ where: { email, kind: { not: 'brand_member' } }, select: { id: true } });
      if (otherKind) throw AppError.conflict('EMAIL_NOT_ELIGIBLE', `${email} cannot join a brand workspace`, { email });
      await this.prisma.brandInvite.updateMany({
        where: { brandId: actor.brandId, email, status: 'pending' },
        data: { status: 'revoked' },
      });
      const token = this.crypto.randomToken(32);
      const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
      const invite = await this.prisma.brandInvite.create({
        data: { brandId: actor.brandId, email, role: item.role, tokenHash: this.crypto.sha256(token), invitedById: user.userId, expiresAt },
        select: { id: true, email: true, role: true, sentAt: true, expiresAt: true },
      });
      await this.sendInviteMail(email, token, brand.name, inviter?.name ?? 'A teammate', item.role, expiresAt);
      await this.audit.record({
        actorId: user.userId,
        action: 'brand.invite.create',
        entityType: 'brand_invite',
        entityId: invite.id,
        orgId: actor.brandId,
        after: { email, role: item.role },
        ip: ip ?? null,
      });
      out.push(this.toInvite(invite));
    }
    return out;
  }

  async resend(user: AuthUser, inviteId: string, ip?: string): Promise<TeamInvite> {
    const actor = requireBrand(user, ['owner']);
    const invite = await this.prisma.brandInvite.findFirst({
      where: { id: inviteId, brandId: actor.brandId },
      include: { brand: { select: { name: true } } },
    });
    if (!invite) throw AppError.notFound('Invite');
    if (invite.status !== 'pending' && invite.status !== 'expired') {
      throw AppError.conflict('INVITE_CLOSED', `This invite is ${invite.status}`);
    }
    if (invite.resendCount >= INVITE_MAX_RESENDS) {
      throw new AppError('RESEND_LIMIT', 'This invite was resent too many times; revoke it and invite again', 429);
    }
    const token = this.crypto.randomToken(32);
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
    const updated = await this.prisma.brandInvite.update({
      where: { id: inviteId },
      data: { tokenHash: this.crypto.sha256(token), status: 'pending', sentAt: new Date(), expiresAt, resendCount: { increment: 1 } },
      select: { id: true, email: true, role: true, sentAt: true, expiresAt: true },
    });
    const inviter = await this.prisma.user.findUnique({ where: { id: user.userId }, select: { name: true } });
    await this.sendInviteMail(updated.email, token, invite.brand.name, inviter?.name ?? 'A teammate', updated.role, expiresAt);
    await this.audit.record({ actorId: user.userId, action: 'brand.invite.resend', entityType: 'brand_invite', entityId: inviteId, orgId: actor.brandId, ip: ip ?? null });
    return this.toInvite(updated);
  }

  async revoke(user: AuthUser, inviteId: string, ip?: string): Promise<{ ok: true }> {
    const actor = requireBrand(user, ['owner']);
    const res = await this.prisma.brandInvite.updateMany({
      where: { id: inviteId, brandId: actor.brandId, status: 'pending' },
      data: { status: 'revoked' },
    });
    if (res.count === 0) throw AppError.notFound('Invite');
    await this.audit.record({ actorId: user.userId, action: 'brand.invite.revoke', entityType: 'brand_invite', entityId: inviteId, orgId: actor.brandId, ip: ip ?? null });
    return { ok: true };
  }

  async changeRole(user: AuthUser, memberId: string, role: BrandRole, ip?: string): Promise<TeamMember> {
    const actor = requireBrand(user, ['owner']);
    const updated = await this.prisma.$transaction(async (tx) => {
      const member = await tx.brandMember.findFirst({ where: { id: memberId, brandId: actor.brandId, removedAt: null } });
      if (!member) throw AppError.notFound('Team member');
      if (member.role === role) return member;
      if (member.role === 'owner' && role !== 'owner') await this.assertAnotherOwner(tx, actor.brandId, member.id);
      return tx.brandMember.update({ where: { id: memberId }, data: { role } });
    });
    await this.invalidateMembership(actor.brandId, updated.userId);
    await this.audit.record({
      actorId: user.userId,
      action: 'brand.member.role',
      entityType: 'brand_member',
      entityId: memberId,
      orgId: actor.brandId,
      after: { role },
      ip: ip ?? null,
    });
    await this.notifier.toUser(updated.userId, {
      type: 'system',
      title: 'Your role changed',
      body: `Your role is now ${BRAND_ROLE_LABELS[role].name}. Sign in again to continue.`,
    });
    const team = await this.team(user);
    const out = team.members.find((m) => m.id === memberId);
    if (!out) throw AppError.notFound('Team member');
    return out;
  }

  async remove(user: AuthUser, memberId: string, ip?: string): Promise<{ ok: true }> {
    const actor = requireBrand(user, ['owner']);
    const member = await this.prisma.$transaction(async (tx) => {
      const m = await tx.brandMember.findFirst({ where: { id: memberId, brandId: actor.brandId, removedAt: null } });
      if (!m) throw AppError.notFound('Team member');
      if (m.role === 'owner') await this.assertAnotherOwner(tx, actor.brandId, m.id);
      await tx.brandMember.update({ where: { id: memberId }, data: { removedAt: new Date() } });
      const remaining = await tx.brandMember.count({ where: { userId: m.userId, removedAt: null } });
      if (remaining === 0) {
        await tx.authSession.updateMany({ where: { userId: m.userId, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: 'brand_member_removed' } });
      }
      return m;
    });
    await this.invalidateMembership(actor.brandId, member.userId);
    await this.audit.record({
      actorId: user.userId,
      action: 'brand.member.remove',
      entityType: 'brand_member',
      entityId: memberId,
      orgId: actor.brandId,
      before: { userId: member.userId, role: member.role },
      ip: ip ?? null,
    });
    return { ok: true };
  }

  async accept(body: InviteAcceptBody, current?: AuthUser, ip?: string): Promise<InviteAcceptResult> {
    const tokenHash = this.crypto.sha256(body.token);
    const invite = await this.prisma.brandInvite.findUnique({
      where: { tokenHash },
      include: { brand: { select: { id: true, name: true, status: true, deletedAt: true } } },
    });
    if (!invite || invite.status !== 'pending') throw new AppError('INVITE_INVALID', 'This invite link is invalid or was already used', 410);
    if (invite.expiresAt.getTime() < Date.now()) {
      await this.prisma.brandInvite.update({ where: { id: invite.id }, data: { status: 'expired' } });
      throw new AppError('INVITE_EXPIRED', 'This invite has expired; ask for a new one', 410);
    }
    if (invite.brand.deletedAt || invite.brand.status === 'suspended') throw new AppError('INVITE_INVALID', 'This brand workspace is unavailable', 410);

    let userId: string;
    let nextStep: InviteAcceptResult['nextStep'];
    const existingUser = await this.prisma.user.findUnique({ where: { email: invite.email }, select: { id: true, kind: true, status: true, passwordHash: true } });
    if (current) {
      if (current.kind !== 'brand_member') throw AppError.forbidden('Only brand accounts can join a brand workspace');
      if (!existingUser || existingUser.id !== current.userId) {
        throw AppError.forbidden('Sign in with the email address this invite was sent to');
      }
      userId = current.userId;
      nextStep = 'refresh_session';
    } else if (existingUser) {
      if (existingUser.kind !== 'brand_member') throw AppError.conflict('EMAIL_NOT_ELIGIBLE', 'This email cannot join a brand workspace');
      if (existingUser.status === 'suspended' || existingUser.status === 'deleted') throw AppError.forbidden('This account is not active');
      userId = existingUser.id;
      nextStep = existingUser.passwordHash ? 'sign_in' : 'set_password';
    } else {
      const name = body.name?.trim();
      if (!name) throw AppError.badRequest('NAME_REQUIRED', 'Your name is required to create an account');
      try {
        const created = await this.prisma.user.create({
          data: {
            kind: 'brand_member',
            status: 'active',
            name,
            email: invite.email,
            emailHash: this.crypto.blindIndexEmail(invite.email),
            emailVerifiedAt: new Date(),
            ...(body.phone ? { phone: body.phone, phoneHash: this.crypto.blindIndexPhone(body.phone) } : {}),
          },
          select: { id: true },
        });
        userId = created.id;
      } catch (error) {
        if (isPrismaUniqueViolation(error)) throw AppError.conflict('ACCOUNT_EXISTS', 'An account with these details already exists; sign in instead');
        throw error;
      }
      nextStep = 'set_password';
    }

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.brandInvite.updateMany({
        where: { id: invite.id, status: 'pending' },
        data: { status: 'accepted', acceptedAt: new Date(), acceptedUserId: userId },
      });
      if (claimed.count === 0) throw new AppError('INVITE_INVALID', 'This invite link was already used', 410);
      const membership = await tx.brandMember.findUnique({ where: { brandId_userId: { brandId: invite.brandId, userId } } });
      if (membership && !membership.removedAt) throw AppError.conflict('ALREADY_MEMBER', 'You are already a member of this brand');
      if (membership) {
        await tx.brandMember.update({
          where: { id: membership.id },
          data: { removedAt: null, role: invite.role, invitedById: invite.invitedById, joinedAt: new Date() },
        });
      } else {
        await tx.brandMember.create({ data: { brandId: invite.brandId, userId, role: invite.role, invitedById: invite.invitedById } });
      }
    });
    await this.invalidateMembership(invite.brandId, userId);
    await this.audit.record({
      actorId: userId,
      action: 'brand.invite.accept',
      entityType: 'brand_invite',
      entityId: invite.id,
      orgId: invite.brandId,
      after: { role: invite.role },
      ip: ip ?? null,
    });
    await this.notifier.toBrand(
      invite.brandId,
      { type: 'system', title: 'New teammate joined', body: `${invite.email} joined ${invite.brand.name} as ${BRAND_ROLE_LABELS[invite.role].name}.` },
      ['owner'],
    );
    const result: InviteAcceptResult = { brandId: invite.brandId, brandName: invite.brand.name, role: invite.role, userId, nextStep };
    if (nextStep === 'set_password') {
      const issued = await this.passwords.issueSetPasswordToken(userId);
      result.setPasswordToken = issued.token;
      result.setPasswordExpiresAt = issued.expiresAt.toISOString();
    }
    return result;
  }

  private async assertAnotherOwner(tx: PrismaTx, brandId: string, exceptMemberId: string): Promise<void> {
    const owners = await tx.brandMember.count({ where: { brandId, role: 'owner', removedAt: null, id: { not: exceptMemberId } } });
    if (owners === 0) throw AppError.conflict('LAST_OWNER', 'A brand must keep at least one owner');
  }

  private async invalidateMembership(brandId: string, userId: string): Promise<void> {
    try {
      await this.cache.del(`brand-member:${brandId}:${userId}`);
    } catch (error) {
      this.logger.warn(`cache invalidate failed: ${String(error)}`);
    }
  }

  private async sendInviteMail(email: string, token: string, brandName: string, inviterName: string, role: BrandRole, expiresAt: Date): Promise<void> {
    const base = this.config.get('PUBLIC_WEB_URL').replace(/\/+$/, '');
    const acceptUrl = `${base}/invite/accept/?token=${encodeURIComponent(token)}`;
    await this.mail.send({
      to: email,
      template: 'brand_invite',
      data: {
        brandName,
        inviterName,
        roleLabel: BRAND_ROLE_LABELS[role].name,
        acceptUrl,
        expiresOn: expiresAt.toISOString().slice(0, 10),
      },
    });
  }
}
