import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { SessionService } from '../../core/auth/session.service.js';
import { CreditsService } from '../credits/credits.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import type { AppealBody, EnforcementActionKind, EnforcementBody, EnforcementQuery, EnforcementTarget } from './trust.schemas.js';

const PENDING_APPLICATION_STATUSES = ['applied', 'under_review', 'shortlisted'] as const;

interface TargetInfo {
  name: string;
  protectedTarget: boolean;
  ownerUserIds: string[];
}

export interface CascadeResult {
  campaignsPaused: number;
  applicationsNotified: number;
  creditsRefunded: number;
}

type ActionRow = Prisma.EnforcementActionGetPayload<object>;

@Injectable()
export class EnforcementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly sessions: SessionService,
    private readonly credits: CreditsService,
    private readonly moderation: ModerationService,
  ) {}

  private async setting(key: string, fallback: number): Promise<number> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key }, select: { value: true } });
    return typeof row?.value === 'number' ? row.value : fallback;
  }

  async target(type: EnforcementTarget, id: string): Promise<TargetInfo> {
    const campaignsLimit = await this.setting('enforcement.highVolumeCampaigns', 20);
    const applicationsLimit = await this.setting('enforcement.highVolumeApplications', 100);
    if (type === 'page') {
      const p = await this.prisma.brandPage.findFirst({
        where: { id, deletedAt: null },
        select: { name: true, verified: true, accounts: { where: { role: 'owner' }, select: { brand: { select: { tier: true, members: { where: { role: 'owner', removedAt: null }, select: { userId: true } } } } } } },
      });
      if (!p) throw AppError.notFound('Page');
      const campaigns = await this.prisma.campaign.count({ where: { pageId: id } });
      return {
        name: p.name,
        protectedTarget: p.verified || p.accounts.some((a) => a.brand.tier) || campaigns >= campaignsLimit,
        ownerUserIds: p.accounts.flatMap((a) => a.brand.members.map((m) => m.userId)),
      };
    }
    if (type === 'brand') {
      const b = await this.prisma.brand.findFirst({
        where: { id, deletedAt: null },
        select: { name: true, verified: true, tier: true, members: { where: { removedAt: null }, select: { userId: true, role: true } } },
      });
      if (!b) throw AppError.notFound('Brand');
      const campaigns = await this.prisma.campaign.count({ where: { brandId: id } });
      return { name: b.name, protectedTarget: b.verified || Boolean(b.tier) || campaigns >= campaignsLimit, ownerUserIds: b.members.filter((m) => m.role === 'owner').map((m) => m.userId) };
    }
    if (type === 'creator') {
      const c = await this.prisma.creator.findUnique({ where: { id }, select: { name: true, badgeTier: true, premium: true, userId: true } });
      if (!c) throw AppError.notFound('Creator');
      const apps = await this.prisma.application.count({ where: { creatorId: id } });
      return { name: c.name, protectedTarget: Boolean(c.badgeTier) || c.premium || apps >= applicationsLimit, ownerUserIds: [c.userId] };
    }
    const u = await this.prisma.user.findUnique({ where: { id }, select: { name: true, kind: true, creator: { select: { id: true, badgeTier: true } } } });
    if (!u) throw AppError.notFound('User');
    if (u.kind === 'admin') throw AppError.forbidden('Admin accounts are managed from staff settings');
    const apps = u.creator ? await this.prisma.application.count({ where: { creatorId: u.creator.id } }) : 0;
    return { name: u.name, protectedTarget: Boolean(u.creator?.badgeTier) || apps >= applicationsLimit, ownerUserIds: [id] };
  }

  private async toDto(row: ActionRow) {
    const ids = [row.createdById, row.approvedById].filter((x): x is string => Boolean(x));
    const users = new Map((await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u]));
    return {
      id: row.id,
      targetType: row.targetType,
      targetId: row.targetId,
      targetName: row.targetName,
      action: row.action,
      reason: row.reason,
      status: row.status,
      requiresSecondApproval: row.requiresSecondApproval,
      createdBy: users.get(row.createdById) ?? { id: row.createdById, name: 'Admin' },
      approvedBy: row.approvedById ? (users.get(row.approvedById) ?? { id: row.approvedById, name: 'Admin' }) : null,
      appealable: row.appealable,
      appeal: row.appealText
        ? { text: row.appealText, status: row.appealStatus, decidedReason: row.appealReason ?? null, createdAt: row.appealAt?.toISOString() ?? null, decidedAt: row.appealDecidedAt?.toISOString() ?? null }
        : null,
      cascade: (row.cascade as CascadeResult | null) ?? null,
      createdAt: row.createdAt.toISOString(),
      appliedAt: row.appliedAt?.toISOString() ?? null,
    };
  }

  async create(admin: AuthUser, body: EnforcementBody, ip?: string) {
    const info = await this.target(body.targetType, body.targetId);
    const reason = this.moderation.inspect(body.reason).text;
    const needsSecond = body.action !== 'reinstate' && info.protectedTarget;
    const pending = await this.prisma.enforcementAction.count({ where: { targetType: body.targetType, targetId: body.targetId, status: 'pending_approval' } });
    if (pending) throw AppError.conflict('ACTION_PENDING', 'Another action on this target is waiting for approval');
    const row = await this.prisma.enforcementAction.create({
      data: {
        id: randomUUID(),
        targetType: body.targetType,
        targetId: body.targetId,
        targetName: info.name,
        action: body.action,
        reason,
        status: needsSecond ? 'pending_approval' : 'applied',
        requiresSecondApproval: needsSecond,
        createdById: admin.userId,
        appealable: body.appealable,
      },
    });
    await this.audit.record({ actorId: admin.userId, action: `enforcement.${body.action}.${needsSecond ? 'requested' : 'applied'}`, entityType: body.targetType, entityId: body.targetId, ip, data: { reason, actionId: row.id } });
    if (!needsSecond) return this.toDto(await this.apply(row, info, admin.userId));
    return this.toDto(row);
  }

  async approve(admin: AuthUser, id: string, ip?: string) {
    const row = await this.prisma.enforcementAction.findUnique({ where: { id } });
    if (!row) throw AppError.notFound('Enforcement action');
    if (row.status !== 'pending_approval') throw AppError.conflict('NOT_PENDING', 'This action is not waiting for approval');
    if (row.createdById === admin.userId) throw AppError.conflict('SAME_ADMIN', 'A different admin must approve this action');
    const info = await this.target(row.targetType as EnforcementTarget, row.targetId);
    await this.prisma.enforcementAction.update({ where: { id }, data: { approvedById: admin.userId } });
    await this.audit.record({ actorId: admin.userId, action: 'enforcement.approve', entityType: row.targetType, entityId: row.targetId, ip, data: { actionId: id } });
    return this.toDto(await this.apply({ ...row, approvedById: admin.userId }, info, admin.userId));
  }

  async cancel(admin: AuthUser, id: string, reason: string, ip?: string) {
    const row = await this.prisma.enforcementAction.findUnique({ where: { id } });
    if (!row) throw AppError.notFound('Enforcement action');
    if (row.status !== 'pending_approval') throw AppError.conflict('NOT_PENDING', 'Only pending actions can be cancelled');
    const updated = await this.prisma.enforcementAction.update({ where: { id }, data: { status: 'cancelled' } });
    await this.audit.record({ actorId: admin.userId, action: 'enforcement.cancel', entityType: row.targetType, entityId: row.targetId, ip, data: { reason, actionId: id } });
    return this.toDto(updated);
  }

  async list(query: EnforcementQuery) {
    const { page, pageSize, skip } = parsePage(query);
    const where: Prisma.EnforcementActionWhereInput = { ...(query.status ? { status: query.status } : {}), ...(query.targetType ? { targetType: query.targetType } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.enforcementAction.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: pageSize }),
      this.prisma.enforcementAction.count({ where }),
    ]);
    return toPage(await Promise.all(rows.map((r) => this.toDto(r))), total, page, pageSize);
  }

  private async affectedTargets(user: AuthUser): Promise<{ targetType: string; targetId: string }[]> {
    const out: { targetType: string; targetId: string }[] = [{ targetType: 'user', targetId: user.userId }];
    if (user.creatorId) out.push({ targetType: 'creator', targetId: user.creatorId });
    const memberships = await this.prisma.brandMember.findMany({ where: { userId: user.userId, removedAt: null, role: 'owner' }, select: { brandId: true } });
    for (const m of memberships) out.push({ targetType: 'brand', targetId: m.brandId });
    const pages = await this.prisma.brandPageAccount.findMany({ where: { brandId: { in: memberships.map((m) => m.brandId) }, role: 'owner' }, select: { pageId: true } });
    for (const p of pages) out.push({ targetType: 'page', targetId: p.pageId });
    return out;
  }

  async mine(user: AuthUser) {
    const targets = await this.affectedTargets(user);
    const rows = await this.prisma.enforcementAction.findMany({ where: { OR: targets, status: { in: ['applied', 'overturned'] } }, orderBy: { createdAt: 'desc' }, take: 50 });
    return { data: await Promise.all(rows.map((r) => this.toDto(r))) };
  }

  async appeal(user: AuthUser, id: string, body: AppealBody, ip?: string) {
    const row = await this.prisma.enforcementAction.findUnique({ where: { id } });
    const targets = await this.affectedTargets(user);
    if (!row || !targets.some((t) => t.targetType === row.targetType && t.targetId === row.targetId) || row.status !== 'applied') throw AppError.notFound('Enforcement action');
    if (!row.appealable || row.action === 'reinstate') throw AppError.conflict('NOT_APPEALABLE', 'This action cannot be appealed');
    if (row.appealText) throw AppError.conflict('APPEAL_EXISTS', 'An appeal was already submitted');
    const updated = await this.prisma.enforcementAction.update({
      where: { id },
      data: { appealText: this.moderation.inspect(body.text).text, appealStatus: 'open', appealAt: new Date() },
    });
    await this.audit.record({ actorId: user.userId, action: 'enforcement.appeal', entityType: row.targetType, entityId: row.targetId, ip, data: { actionId: id } });
    return this.toDto(updated);
  }

  async decideAppeal(admin: AuthUser, id: string, overturn: boolean, reason: string, ip?: string) {
    const row = await this.prisma.enforcementAction.findUnique({ where: { id } });
    if (!row || row.appealStatus !== 'open') throw AppError.notFound('Open appeal');
    let updated = await this.prisma.enforcementAction.update({
      where: { id },
      data: { appealStatus: overturn ? 'overturned' : 'upheld', appealReason: reason, appealDecidedAt: new Date(), ...(overturn ? { status: 'overturned' } : {}) },
    });
    if (overturn) await this.setState(row.targetType as EnforcementTarget, row.targetId, 'reinstate');
    await this.audit.record({ actorId: admin.userId, action: overturn ? 'enforcement.appeal_overturn' : 'enforcement.appeal_uphold', entityType: row.targetType, entityId: row.targetId, ip, data: { actionId: id, reason } });
    const info = await this.target(row.targetType as EnforcementTarget, row.targetId).catch(() => null);
    for (const uid of info?.ownerUserIds ?? []) {
      await this.notifications.notify(uid, { type: 'system', title: overturn ? 'Appeal accepted' : 'Appeal rejected', body: reason, deepLink: '/account/enforcement' });
    }
    updated = await this.prisma.enforcementAction.findUniqueOrThrow({ where: { id } });
    return this.toDto(updated);
  }

  private async apply(row: ActionRow, info: TargetInfo, actorId: string): Promise<ActionRow> {
    const action = row.action as EnforcementActionKind;
    const type = row.targetType as EnforcementTarget;
    await this.setState(type, row.targetId, action);
    const cascade = action !== 'reinstate' && (type === 'page' || type === 'brand') ? await this.cascade(type, row.targetId, actorId, row.targetName) : null;
    const updated = await this.prisma.enforcementAction.update({
      where: { id: row.id },
      data: { status: 'applied', appliedAt: new Date(), ...(cascade ? { cascade: { ...cascade } } : {}) },
    });
    const verb = action === 'reinstate' ? 'reinstated' : action === 'suspend' ? 'suspended' : 'terminated';
    for (const uid of info.ownerUserIds) {
      await this.notifications.notify(uid, {
        type: 'system',
        title: `${info.name} was ${verb}`,
        body: action === 'reinstate' ? 'Your account is active again.' : `Reason: ${row.reason}${row.appealable ? ' You can appeal this decision.' : ''}`,
        deepLink: '/account/enforcement',
      });
    }
    return updated;
  }

  async setState(type: EnforcementTarget, id: string, action: EnforcementActionKind): Promise<void> {
    const now = new Date();
    if (type === 'page') {
      await this.prisma.brandPage.update({ where: { id }, data: { status: action === 'reinstate' ? 'active' : action === 'suspend' ? 'suspended' : 'terminated' } });
      return;
    }
    const accountStatus = action === 'reinstate' ? 'active' : 'suspended';
    const terminatedAt = action === 'terminate' ? now : null;
    if (type === 'brand') {
      await this.prisma.brand.update({ where: { id }, data: { status: accountStatus, terminatedAt } });
      return;
    }
    let userId = id;
    if (type === 'creator') {
      const c = await this.prisma.creator.update({ where: { id }, data: { status: accountStatus, terminatedAt }, select: { userId: true } });
      userId = c.userId;
    } else {
      const creator = await this.prisma.creator.findUnique({ where: { userId: id }, select: { id: true } });
      if (creator) await this.prisma.creator.update({ where: { id: creator.id }, data: { status: accountStatus, terminatedAt } });
    }
    await this.prisma.user.update({ where: { id: userId }, data: { status: action === 'reinstate' ? 'active' : 'suspended', terminatedAt } });
    if (action !== 'reinstate') await this.sessions.revokeAllForUser(userId, `enforcement_${action}`);
  }

  async cascade(type: 'page' | 'brand', id: string, actorId: string, name: string): Promise<CascadeResult> {
    const campaigns = await this.prisma.campaign.findMany({
      where: { ...(type === 'page' ? { pageId: id } : { brandId: id }), status: { in: ['live', 'pending_review', 'paused'] }, deletedAt: null },
      select: { id: true, title: true, status: true },
    });
    const live = campaigns.filter((c) => c.status === 'live');
    if (live.length) await this.prisma.campaign.updateMany({ where: { id: { in: live.map((c) => c.id) } }, data: { status: 'paused', pausedAt: new Date() } });
    const apps = await this.prisma.application.findMany({
      where: { campaignId: { in: campaigns.map((c) => c.id) }, status: { in: [...PENDING_APPLICATION_STATUSES] } },
      select: { id: true, creditCost: true, creatorId: true, campaignId: true, status: true, creator: { select: { userId: true } } },
    });
    let refunded = 0;
    for (const a of apps) {
      if (a.status === 'applied' || a.status === 'under_review') {
        const res = await this.prisma.$transaction((tx) => this.credits.refundApplication(tx, a.creatorId, a.id, a.creditCost, `Refund: ${name} is no longer available`, actorId));
        if (res) refunded += a.creditCost;
      }
      const title = campaigns.find((c) => c.id === a.campaignId)?.title ?? 'A campaign';
      await this.notifications.notify(a.creator.userId, {
        type: 'system',
        title: `${title} is on hold`,
        body: 'The brand behind this campaign has been suspended. Credits for undecided applications were refunded. Payouts already owed will still be paid.',
        deepLink: `/applications/${a.id}`,
      });
    }
    return { campaignsPaused: live.length, applicationsNotified: apps.length, creditsRefunded: refunded };
  }
}
