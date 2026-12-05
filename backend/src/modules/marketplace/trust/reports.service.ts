import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { EnforcementService } from './enforcement.service.js';
import { URGENT_REASONS, type AdminReportsQuery, type ReportBody, type ReportReason, type ReportTarget, type ResolveReportBody } from './trust.schemas.js';

export const REPORT_DAILY_LIMIT = 10;
export const CREDIBLE_MIN = 0.4;
const HOUR = 3_600_000;

export function reportDueAt(reason: ReportReason, from: Date): Date {
  return new Date(from.getTime() + (URGENT_REASONS.includes(reason) ? 24 : 72) * HOUR);
}

export function nextCredibility(current: number, upheld: boolean): number {
  const next = current + (upheld ? 0.1 : -0.05);
  return Math.round(Math.min(1, Math.max(0.1, next)) * 100) / 100;
}

type ReportRow = Prisma.ReportGetPayload<object>;

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly moderation: ModerationService,
    private readonly enforcement: EnforcementService,
  ) {}

  private async threshold(): Promise<number> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: 'reports.autoHideThreshold' }, select: { value: true } });
    return typeof row?.value === 'number' ? row.value : 3;
  }

  async targetInfo(type: ReportTarget, id: string): Promise<{ name: string; ownerUserIds: string[] } | null> {
    if (type === 'page') {
      const p = await this.prisma.brandPage.findFirst({ where: { id, deletedAt: null }, select: { name: true, accounts: { where: { role: 'owner' }, select: { brand: { select: { members: { where: { role: 'owner', removedAt: null }, select: { userId: true } } } } } } } });
      return p ? { name: p.name, ownerUserIds: p.accounts.flatMap((a) => a.brand.members.map((m) => m.userId)) } : null;
    }
    if (type === 'brand') {
      const b = await this.prisma.brand.findFirst({ where: { id, deletedAt: null }, select: { name: true, members: { where: { role: 'owner', removedAt: null }, select: { userId: true } } } });
      return b ? { name: b.name, ownerUserIds: b.members.map((m) => m.userId) } : null;
    }
    if (type === 'campaign') {
      const c = await this.prisma.campaign.findFirst({ where: { id, deletedAt: null }, select: { title: true, brand: { select: { members: { where: { role: 'owner', removedAt: null }, select: { userId: true } } } } } });
      return c ? { name: c.title, ownerUserIds: c.brand.members.map((m) => m.userId) } : null;
    }
    if (type === 'creator') {
      const c = await this.prisma.creator.findUnique({ where: { id }, select: { name: true, userId: true } });
      return c ? { name: c.name, ownerUserIds: [c.userId] } : null;
    }
    if (type === 'review') {
      const r = await this.prisma.review.findFirst({ where: { id, removedAt: null }, select: { reviewerUserId: true, direction: true } });
      return r ? { name: `Review (${r.direction.replace(/_/g, ' ')})`, ownerUserIds: [r.reviewerUserId] } : null;
    }
    if (type === 'post') {
      const sp = await this.prisma.socialPost.findFirst({ where: { id, deletedAt: null }, select: { text: true, authorUserId: true } });
      return sp ? { name: `Post: ${sp.text.slice(0, 60) || '(media)'}`, ownerUserIds: [sp.authorUserId] } : null;
    }
    if (type === 'comment') {
      const sc = await this.prisma.socialComment.findFirst({ where: { id, deletedAt: null }, select: { text: true, authorUserId: true } });
      return sc ? { name: `Comment: ${sc.text.slice(0, 60)}`, ownerUserIds: [sc.authorUserId] } : null;
    }
    const item = await this.prisma.portfolioItem.findUnique({ where: { id }, select: { title: true, creator: { select: { userId: true } } } });
    return item ? { name: item.title, ownerUserIds: [item.creator.userId] } : null;
  }

  async create(user: AuthUser, body: ReportBody, ip?: string) {
    const since = new Date(Date.now() - 24 * HOUR);
    const recent = await this.prisma.report.count({ where: { reporterId: user.userId, createdAt: { gte: since } } });
    if (recent >= REPORT_DAILY_LIMIT) throw new AppError('RATE_LIMITED', 'You have reached the daily report limit', 429);
    const info = await this.targetInfo(body.targetType, body.targetId);
    if (!info) throw AppError.notFound('Report target');
    if (info.ownerUserIds.includes(user.userId)) throw AppError.badRequest('VALIDATION_FAILED', 'You cannot report your own content');
    const dup = await this.prisma.report.count({ where: { reporterId: user.userId, targetType: body.targetType, targetId: body.targetId, status: 'open' } });
    if (dup) throw AppError.conflict('ALREADY_REPORTED', 'You already reported this');
    const reporter = await this.prisma.user.findUniqueOrThrow({ where: { id: user.userId }, select: { reportCredibility: true } });
    const now = new Date();
    const row = await this.prisma.report.create({
      data: {
        id: randomUUID(),
        reporterId: user.userId,
        targetType: body.targetType,
        targetId: body.targetId,
        reason: body.reason,
        details: body.details ? this.moderation.inspect(body.details).text : null,
        evidenceUrls: body.evidenceUrls,
        credible: reporter.reportCredibility >= CREDIBLE_MIN,
        priority: URGENT_REASONS.includes(body.reason) ? 'high' : 'normal',
        dueAt: reportDueAt(body.reason, now),
      },
    });
    await this.audit.record({ actorId: user.userId, action: 'report.create', entityType: body.targetType, entityId: body.targetId, ip, data: { reportId: row.id, reason: body.reason } });
    await this.maybeAutoHide(body.targetType, body.targetId);
    return { id: row.id, status: row.status, dueAt: row.dueAt.toISOString() };
  }

  private async maybeAutoHide(type: ReportTarget, id: string): Promise<void> {
    const credible = await this.prisma.report.findMany({ where: { targetType: type, targetId: id, status: 'open', credible: true }, distinct: ['reporterId'], select: { reporterId: true } });
    if (credible.length < (await this.threshold())) return;
    if (type === 'campaign') await this.prisma.campaign.updateMany({ where: { id, status: 'live' }, data: { status: 'paused', pausedAt: new Date() } });
    else if (type === 'review') await this.prisma.review.updateMany({ where: { id, hiddenAt: null }, data: { hiddenAt: new Date() } });
    else if (type === 'content') await this.prisma.portfolioItem.updateMany({ where: { id, hiddenAt: null }, data: { hiddenAt: new Date() } });
    else if (type === 'post') await this.prisma.socialPost.updateMany({ where: { id, hiddenAt: null }, data: { hiddenAt: new Date() } });
    else if (type === 'comment') await this.prisma.socialComment.updateMany({ where: { id, hiddenAt: null }, data: { hiddenAt: new Date() } });
    await this.prisma.report.updateMany({ where: { targetType: type, targetId: id, status: 'open' }, data: { priority: 'high' } });
    await this.audit.record({ action: 'report.auto_hide', entityType: type, entityId: id, data: { reports: credible.length } });
  }

  async mine(user: AuthUser) {
    const rows = await this.prisma.report.findMany({ where: { reporterId: user.userId }, orderBy: { createdAt: 'desc' }, take: 100 });
    return {
      data: rows.map((r) => ({ id: r.id, targetType: r.targetType, targetId: r.targetId, reason: r.reason, status: r.status, outcome: r.outcome ?? null, createdAt: r.createdAt.toISOString(), resolvedAt: r.resolvedAt?.toISOString() ?? null })),
    };
  }

  private async toAdmin(rows: ReportRow[]) {
    const userIds = [...new Set(rows.flatMap((r) => [r.reporterId, r.assigneeId].filter((x): x is string => Boolean(x))))];
    const users = new Map((await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, reportCredibility: true } })).map((u) => [u.id, u]));
    const now = Date.now();
    return Promise.all(
      rows.map(async (r) => {
        const [info, sameTargetOpen] = await Promise.all([
          this.targetInfo(r.targetType as ReportTarget, r.targetId),
          this.prisma.report.count({ where: { targetType: r.targetType, targetId: r.targetId, status: 'open' } }),
        ]);
        const reporter = users.get(r.reporterId);
        const assignee = r.assigneeId ? users.get(r.assigneeId) : null;
        return {
          id: r.id,
          targetType: r.targetType,
          targetId: r.targetId,
          targetName: info?.name ?? '(removed)',
          reason: r.reason,
          details: r.details ?? null,
          evidenceUrls: r.evidenceUrls,
          reporter: { id: r.reporterId, name: reporter?.name ?? 'User', credibility: reporter?.reportCredibility ?? 0.5 },
          credible: r.credible,
          priority: r.priority,
          status: r.status,
          outcome: r.outcome ?? null,
          assignee: assignee ? { id: assignee.id, name: assignee.name } : null,
          dueAt: r.dueAt.toISOString(),
          overdue: r.status === 'open' && r.dueAt.getTime() < now,
          sameTargetOpen,
          createdAt: r.createdAt.toISOString(),
          resolvedAt: r.resolvedAt?.toISOString() ?? null,
        };
      }),
    );
  }

  async adminList(admin: AuthUser, query: AdminReportsQuery) {
    const { page, pageSize, skip } = parsePage(query);
    const assignee = query.assignee === 'me' ? admin.userId : query.assignee === 'unassigned' ? null : query.assignee;
    const where: Prisma.ReportWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.targetType ? { targetType: query.targetType } : {}),
      ...(query.reason ? { reason: query.reason } : {}),
      ...(query.assignee !== undefined ? { assigneeId: assignee } : {}),
      ...(query.overdue === 'true' ? { status: 'open', dueAt: { lt: new Date() } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.report.findMany({ where, orderBy: [{ priority: 'asc' }, { dueAt: 'asc' }], skip, take: pageSize }),
      this.prisma.report.count({ where }),
    ]);
    return toPage(await this.toAdmin(rows), total, page, pageSize);
  }

  async assign(admin: AuthUser, id: string, adminId?: string) {
    const target = adminId ?? admin.userId;
    const staff = await this.prisma.user.findFirst({ where: { id: target, kind: 'admin' }, select: { id: true } });
    if (!staff) throw AppError.badRequest('VALIDATION_FAILED', 'Assignee must be an admin');
    const row = await this.prisma.report.update({ where: { id }, data: { assigneeId: target } }).catch(() => null);
    if (!row) throw AppError.notFound('Report');
    await this.audit.record({ actorId: admin.userId, action: 'report.assign', entityType: 'report', entityId: id, data: { assigneeId: target } });
    return (await this.toAdmin([row]))[0];
  }

  async resolve(admin: AuthUser, id: string, body: ResolveReportBody, ip?: string) {
    const report = await this.prisma.report.findUnique({ where: { id } });
    if (!report) throw AppError.notFound('Report');
    if (report.status !== 'open') throw AppError.conflict('ALREADY_RESOLVED', 'This report is already resolved');
    const type = report.targetType as ReportTarget;
    const info = await this.targetInfo(type, report.targetId);
    if (body.action === 'suspend' || body.action === 'terminate') {
      const enforceTarget = type === 'page' || type === 'brand' || type === 'creator' ? type : null;
      if (enforceTarget) {
        await this.enforcement.create(admin, { targetType: enforceTarget, targetId: report.targetId, action: body.action, reason: `Report ${report.reason}: ${body.note}`.padEnd(10, '.'), appealable: true }, ip);
      } else if (type === 'campaign') {
        await this.prisma.campaign.updateMany({ where: { id: report.targetId, status: 'live' }, data: { status: body.action === 'terminate' ? 'cancelled' : 'paused' } });
      } else if (type === 'review') {
        await this.prisma.review.updateMany({ where: { id: report.targetId }, data: { removedAt: new Date(), removedReason: body.note } });
      } else if (type === 'post') {
        await this.prisma.socialPost.updateMany({ where: { id: report.targetId }, data: { hiddenAt: new Date() } });
      } else if (type === 'comment') {
        await this.prisma.socialComment.updateMany({ where: { id: report.targetId }, data: { hiddenAt: new Date() } });
      } else {
        await this.prisma.portfolioItem.updateMany({ where: { id: report.targetId }, data: { hiddenAt: new Date() } });
      }
    }
    if (body.action === 'dismiss') {
      if (type === 'review') await this.prisma.review.updateMany({ where: { id: report.targetId }, data: { hiddenAt: null } });
      if (type === 'content') await this.prisma.portfolioItem.updateMany({ where: { id: report.targetId }, data: { hiddenAt: null } });
      if (type === 'post') await this.prisma.socialPost.updateMany({ where: { id: report.targetId }, data: { hiddenAt: null } });
      if (type === 'comment') await this.prisma.socialComment.updateMany({ where: { id: report.targetId }, data: { hiddenAt: null } });
    }
    if (body.action === 'warn') {
      for (const uid of info?.ownerUserIds ?? []) {
        await this.notifications.notify(uid, { type: 'system', title: 'Warning from Velvet Pitch', body: `We reviewed a report about ${info?.name}: ${body.note}`, deepLink: '/account/enforcement' });
      }
    }
    const open = await this.prisma.report.findMany({ where: { targetType: report.targetType, targetId: report.targetId, status: 'open' }, select: { id: true, reporterId: true } });
    const upheld = body.action !== 'dismiss';
    const now = new Date();
    await this.prisma.report.updateMany({ where: { id: { in: open.map((o) => o.id) } }, data: { status: 'resolved', outcome: body.action, note: body.note, resolvedById: admin.userId, resolvedAt: now } });
    for (const reporterId of new Set(open.map((o) => o.reporterId))) {
      const u = await this.prisma.user.findUnique({ where: { id: reporterId }, select: { reportCredibility: true } });
      if (u) await this.prisma.user.update({ where: { id: reporterId }, data: { reportCredibility: nextCredibility(u.reportCredibility, upheld) } });
      await this.notifications.notify(reporterId, {
        type: 'report',
        title: 'Your report was reviewed',
        body: upheld ? 'Thanks. We took action on the account or content you reported.' : 'Thanks. We reviewed your report and found no violation.',
        deepLink: '/reports',
      });
    }
    await this.audit.record({ actorId: admin.userId, action: `report.resolve.${body.action}`, entityType: report.targetType, entityId: report.targetId, ip, data: { reportId: id, resolved: open.length } });
    const row = await this.prisma.report.findUniqueOrThrow({ where: { id } });
    return (await this.toAdmin([row]))[0];
  }

  async upheldCount(type: 'brand' | 'creator', id: string, since: Date): Promise<number> {
    return this.prisma.report.count({ where: { targetType: type, targetId: id, status: 'resolved', outcome: { in: ['warn', 'suspend', 'terminate'] }, resolvedAt: { gte: since } } });
  }
}
