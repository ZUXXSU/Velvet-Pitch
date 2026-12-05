import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { QueueService } from '../../infra/queue/queue.service.js';
import { AuditService } from '../core/audit/audit.service.js';
import { NotificationService } from '../core/notifications/notification.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { PrivacyMailerService } from './privacy-mailer.service.js';
import { BOARD_DEADLINE_HOURS, CERT_IN_DEADLINE_HOURS, PRIVACY_JOBS, RETENTION_QUEUE } from './privacy.constants.js';
import type { IncidentCreate, IncidentPatch, IncidentQuery } from './privacy.schemas.js';

interface IncidentRow {
  id: string;
  title: string;
  summary: string;
  severity: string;
  status: string;
  scope: unknown;
  principalsAffected: number | null;
  detectedAt: Date;
  certin6hAt: Date | null;
  boardInitialAt: Date | null;
  board72hAt: Date | null;
  usersNotifiedAt: Date | null;
  dataCategories: string[];
  affectedUserIds: string[];
  consequences: string | null;
  mitigation: string | null;
  userActions: string | null;
  resolvedAt: Date | null;
  createdById: string | null;
  updatedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const NOTIFY_BATCH = 200;

function hours(d: Date, h: number) {
  return new Date(d.getTime() + h * 3_600_000);
}

function toJson(v: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(v ?? {})) as Prisma.InputJsonValue;
}

@Injectable()
export class IncidentsService {
  private readonly logger = new Logger(IncidentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly mailer: PrivacyMailerService,
  ) {}

  async list(q: IncidentQuery) {
    const where = { deletedAt: null, ...(q.status ? { status: q.status } : {}), ...(q.severity ? { severity: q.severity } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.securityIncident.findMany({
        where,
        orderBy: [{ detectedAt: q.sort === 'detectedAt' ? 'asc' : 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.securityIncident.count({ where }),
    ]);
    return { data: rows.map((r) => this.toDto(r as IncidentRow)), meta: { page: q.page, pageSize: q.pageSize, total } };
  }

  async get(id: string) {
    const r = await this.prisma.securityIncident.findFirst({ where: { id, deletedAt: null } });
    if (!r) throw new AppError('NOT_FOUND', 'Incident not found', 404);
    return this.toDto(r as IncidentRow);
  }

  async create(body: IncidentCreate, actor: AuthUser, ip?: string) {
    const detectedAt = new Date(body.detectedAt);
    if (detectedAt.getTime() > Date.now() + 60_000) throw new AppError('INVALID_DATE', 'detectedAt cannot be in the future', 422);
    const affected = [...new Set(body.affectedUserIds)];
    const r = await this.prisma.securityIncident.create({
      data: {
        title: body.title,
        summary: body.summary,
        severity: body.severity,
        detectedAt,
        scope: body.scope ? toJson(body.scope) : undefined,
        dataCategories: body.dataCategories,
        principalsAffected: body.principalsAffected ?? (affected.length || null),
        affectedUserIds: affected,
        consequences: body.consequences ?? null,
        mitigation: body.mitigation ?? null,
        userActions: body.userActions ?? null,
        createdById: actor.userId,
      },
    });
    await this.audit.record({
      actorId: actor.userId,
      action: 'incident.create',
      entityType: 'security_incident',
      entityId: r.id,
      after: { title: body.title, severity: body.severity, detectedAt: body.detectedAt, affected: affected.length },
      ip,
    });
    return this.toDto(r as IncidentRow);
  }

  async update(id: string, body: IncidentPatch, actor: AuthUser, ip?: string) {
    const before = await this.prisma.securityIncident.findFirst({ where: { id, deletedAt: null } });
    if (!before) throw new AppError('NOT_FOUND', 'Incident not found', 404);
    const ts = (v: string | null | undefined) => (v === undefined ? undefined : v === null ? null : new Date(v));
    const data = {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.summary !== undefined ? { summary: body.summary } : {}),
      ...(body.severity !== undefined ? { severity: body.severity } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.status === 'closed' && !before.resolvedAt ? { resolvedAt: new Date() } : {}),
      ...(body.scope !== undefined ? { scope: body.scope === null ? undefined : toJson(body.scope) } : {}),
      ...(body.dataCategories !== undefined ? { dataCategories: body.dataCategories } : {}),
      ...(body.principalsAffected !== undefined ? { principalsAffected: body.principalsAffected } : {}),
      ...(body.affectedUserIds !== undefined ? { affectedUserIds: [...new Set(body.affectedUserIds)] } : {}),
      ...(body.consequences !== undefined ? { consequences: body.consequences } : {}),
      ...(body.mitigation !== undefined ? { mitigation: body.mitigation } : {}),
      ...(body.userActions !== undefined ? { userActions: body.userActions } : {}),
      ...(body.certInReportedAt !== undefined ? { certin6hAt: ts(body.certInReportedAt) } : {}),
      ...(body.boardInitialAt !== undefined ? { boardInitialAt: ts(body.boardInitialAt) } : {}),
      ...(body.boardReportedAt !== undefined ? { board72hAt: ts(body.boardReportedAt) } : {}),
      updatedById: actor.userId,
    };
    const r = await this.prisma.securityIncident.update({ where: { id }, data });
    await this.audit.record({
      actorId: actor.userId,
      action: 'incident.update',
      entityType: 'security_incident',
      entityId: id,
      before: { status: before.status, severity: before.severity, certin6hAt: before.certin6hAt, board72hAt: before.board72hAt },
      after: body,
      ip,
    });
    return this.toDto(r as IncidentRow);
  }

  async remove(id: string, actor: AuthUser, ip?: string) {
    const r = await this.prisma.securityIncident.findFirst({ where: { id, deletedAt: null }, select: { id: true, status: true } });
    if (!r) throw new AppError('NOT_FOUND', 'Incident not found', 404);
    if (r.status !== 'closed') throw new AppError('INCIDENT_OPEN', 'Only closed incidents can be archived', 409);
    await this.prisma.securityIncident.update({ where: { id }, data: { deletedAt: new Date(), updatedById: actor.userId } });
    await this.audit.record({ actorId: actor.userId, action: 'incident.archive', entityType: 'security_incident', entityId: id, ip });
    return { ok: true };
  }

  async requestUserNotification(id: string, actor: AuthUser, ip?: string) {
    const r = await this.prisma.securityIncident.findFirst({ where: { id, deletedAt: null }, select: { id: true, affectedUserIds: true } });
    if (!r) throw new AppError('NOT_FOUND', 'Incident not found', 404);
    if (!r.affectedUserIds.length) throw new AppError('NO_AFFECTED_USERS', 'Add affectedUserIds before notifying users', 422);
    const jobId = await this.queue.enqueue(RETENTION_QUEUE, PRIVACY_JOBS.incidentNotify, { incidentId: id, actorId: actor.userId });
    await this.audit.record({
      actorId: actor.userId,
      action: 'incident.notify_users.requested',
      entityType: 'security_incident',
      entityId: id,
      after: { users: r.affectedUserIds.length },
      ip,
    });
    return { queued: true, jobId, users: r.affectedUserIds.length };
  }

  async notifyUsersJob(data: { incidentId: string; actorId?: string }) {
    const r = (await this.prisma.securityIncident.findUnique({ where: { id: data.incidentId } })) as IncidentRow | null;
    if (!r) return { skipped: 'not_found' };
    let notified = 0;
    let emailed = 0;
    for (let i = 0; i < r.affectedUserIds.length; i += NOTIFY_BATCH) {
      const batch = r.affectedUserIds.slice(i, i + NOTIFY_BATCH);
      for (const userId of batch) {
        try {
          await this.notifications.notify(userId, {
            type: 'system',
            title: 'Important: a security incident affecting your data',
            body: `We detected a security incident on ${r.detectedAt.toISOString().slice(0, 10)}. ${r.userActions ?? 'Please review the email we sent you for details.'}`,
            deepLink: '/settings/privacy/',
            channels: ['push'],
          });
          notified += 1;
          const sent = await this.mailer.sendToUser(userId, {
            subject: 'Important: a security incident affecting your data',
            heading: 'A security incident may affect your data',
            paragraphs: [
              `We are writing to tell you about a security incident detected on ${r.detectedAt.toISOString().slice(0, 10)} that may affect your personal data.`,
              `What happened: ${r.summary}`,
              `Data involved: ${r.dataCategories.length ? r.dataCategories.join(', ') : 'under investigation'}`,
              `Likely consequences: ${r.consequences ?? 'under assessment'}`,
              `What we have done: ${r.mitigation ?? 'We have contained the incident and are investigating.'}`,
              `What you can do: ${r.userActions ?? 'Stay alert to unexpected messages asking for codes or payments.'}`,
              `Questions: privacy@velvetpitch.in (reference ${r.id}).`,
            ],
          });
          if (sent) emailed += 1;
        } catch (err) {
          this.logger.warn({ err, userId, incidentId: r.id }, 'Incident notification failed for user');
        }
      }
    }
    await this.prisma.securityIncident.update({
      where: { id: r.id },
      data: { usersNotifiedAt: new Date(), ...(r.status === 'open' || r.status === 'contained' ? { status: 'notified' } : {}) },
    });
    await this.audit.record({
      actorId: data.actorId ?? null,
      actorType: data.actorId ? undefined : 'system',
      action: 'incident.notify_users.done',
      entityType: 'security_incident',
      entityId: r.id,
      after: { notified, emailed, total: r.affectedUserIds.length },
    });
    return { notified, emailed };
  }

  private toDto(r: IncidentRow) {
    const now = Date.now();
    const certInDueAt = hours(r.detectedAt, CERT_IN_DEADLINE_HOURS);
    const boardDueAt = hours(r.detectedAt, BOARD_DEADLINE_HOURS);
    return {
      id: r.id,
      title: r.title,
      summary: r.summary,
      severity: r.severity,
      status: r.status,
      scope: r.scope ?? undefined,
      dataCategories: r.dataCategories,
      principalsAffected: r.principalsAffected ?? undefined,
      affectedUsersCount: r.affectedUserIds.length,
      detectedAt: r.detectedAt.toISOString(),
      certInDueAt: certInDueAt.toISOString(),
      certInReportedAt: r.certin6hAt?.toISOString(),
      certInOverdue: !r.certin6hAt && now > certInDueAt.getTime(),
      boardInitialAt: r.boardInitialAt?.toISOString(),
      boardDueAt: boardDueAt.toISOString(),
      boardReportedAt: r.board72hAt?.toISOString(),
      boardOverdue: !r.board72hAt && now > boardDueAt.getTime(),
      usersNotifiedAt: r.usersNotifiedAt?.toISOString(),
      consequences: r.consequences ?? undefined,
      mitigation: r.mitigation ?? undefined,
      userActions: r.userActions ?? undefined,
      resolvedAt: r.resolvedAt?.toISOString(),
      createdById: r.createdById ?? undefined,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}
