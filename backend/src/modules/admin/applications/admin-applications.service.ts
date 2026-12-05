import type { Prisma } from '../../../generated/prisma/client.js';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { PrivacyService } from '../../privacy/privacy.service.js';
import {
  EXECUTION_STAGES,
  type ApprovalsQuery,
  type DecideInput,
  type ExecutionQuery,
  type ExecutionStage,
  type StagePatch,
} from '../admin.schemas.js';
import { APPLICATION_INCLUDE, pageMeta, toApplication, toIsoDate, type ApplicationRow } from '../admin.mappers.js';
import { PayoutTriggerService } from './payout-trigger.service.js';

type ApplicationWhere = Prisma.ApplicationWhereInput;
type DecideAction = 'approve' | 'shortlist' | 'reject';
type AppStatus = 'applied' | 'under_review' | 'shortlisted' | 'rejected' | 'content_submitted' | 'live' | 'completed' | 'withdrawn';

const STAGE_TRANSITIONS: Partial<Record<AppStatus, AppStatus[]>> = {
  shortlisted: ['content_submitted'],
  content_submitted: ['live', 'shortlisted'],
  live: ['completed'],
};

const STAGE_LABEL: Record<string, string> = {
  shortlisted: 'Shortlisted',
  content_submitted: 'Content submitted',
  live: 'Content live',
  completed: 'Completed',
  rejected: 'Rejected',
};

@Injectable()
export class AdminApplicationsService {
  private readonly logger = new Logger(AdminApplicationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly privacy: PrivacyService,
    private readonly payouts: PayoutTriggerService,
  ) {}

  async approvals(q: ApprovalsQuery) {
    const where: ApplicationWhere = {
      AND: [
        { campaign: { deletedAt: null } },
        q.status ? { status: q.status } : { status: { in: ['applied', 'under_review'] } },
        { OR: [{ status: 'under_review' }, { campaign: { delegation: { is: { delegateToVelvet: true } } } }] },
        ...(q.campaignId ? [{ campaignId: q.campaignId }] : []),
        ...(q.brandId ? [{ campaign: { brandId: q.brandId } }] : []),
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.application.findMany({
        where,
        orderBy: [{ appliedAt: q.sort === '-appliedAt' ? 'desc' : 'asc' }, { id: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: APPLICATION_INCLUDE,
      }),
      this.prisma.application.count({ where }),
    ]);
    return { data: rows.map((r) => toApplication(r as unknown as ApplicationRow)), meta: pageMeta(q.page, q.pageSize, total) };
  }

  async get(id: string) {
    const a = await this.prisma.application.findUnique({ where: { id }, include: APPLICATION_INCLUDE });
    if (!a) throw new AppError('NOT_FOUND', 'Application not found', 404);
    return toApplication(a as unknown as ApplicationRow);
  }

  async decide(id: string, action: DecideAction, body: DecideInput, actor: AuthUser, ip?: string) {
    const app = await this.prisma.application.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        campaignId: true,
        creator: { select: { userId: true, status: true } },
        campaign: { select: { title: true, status: true, slots: true, slotsFilled: true } },
      },
    });
    if (!app) throw new AppError('NOT_FOUND', 'Application not found', 404);
    const from = app.status as AppStatus;
    const allowedFrom: AppStatus[] = action === 'reject' ? ['applied', 'under_review', 'shortlisted'] : ['applied', 'under_review'];
    if (!allowedFrom.includes(from)) {
      throw new AppError('INVALID_TRANSITION', `Cannot ${action} an application in status ${from}`, 409);
    }
    if (action === 'reject' && !body.reason) {
      throw new AppError('REASON_REQUIRED', 'A reason is required to reject an application', 422);
    }

    const to: AppStatus = action === 'reject' ? 'rejected' : 'shortlisted';
    if (to === 'shortlisted') {
      if (app.creator.status !== 'active') throw new AppError('CREATOR_INACTIVE', 'Creator account is not active', 422);
      if (await this.privacy.isMinorBlocked(app.creator.userId)) {
        throw new AppError('MINOR_GUARDIAN_REQUIRED', 'Creator is under 18 and has no verified guardian consent', 422);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (to === 'shortlisted') {
        const reserved = await tx.$executeRaw`UPDATE campaigns SET slots_filled = slots_filled + 1, updated_at = now() WHERE id = ${app.campaignId}::uuid AND slots_filled < slots`;
        if (reserved !== 1) throw new AppError('SLOTS_FULL', 'All slots for this campaign are filled', 409);
      } else if (from === 'shortlisted') {
        await tx.$executeRaw`UPDATE campaigns SET slots_filled = GREATEST(slots_filled - 1, 0), updated_at = now() WHERE id = ${app.campaignId}::uuid`;
      }
      const res = await tx.application.updateMany({
        where: { id, status: from },
        data: { status: to, reason: body.reason ?? null, decidedAt: new Date(), decidedById: actor.userId },
      });
      if (res.count !== 1) throw new AppError('CONFLICT', 'Application changed concurrently; retry', 409);
      await tx.applicationEvent.create({
        data: {
          applicationId: id,
          event: action === 'approve' ? 'Approved by Velvet Pitch' : STAGE_LABEL[to] ?? to,
          status: to,
          note: body.reason ?? null,
          actorId: actor.userId,
          actorType: 'velvet',
        },
      });
    });

    await this.audit.record({
      actorId: actor.userId,
      action: `application.${action}`,
      entityType: 'application',
      entityId: id,
      before: { status: from },
      after: { status: to, reason: body.reason },
      ip,
    });
    await this.notifications.notify(app.creator.userId, {
      type: to === 'rejected' ? 'rejected' : 'shortlisted',
      title: to === 'rejected' ? 'Application update' : "You've been shortlisted!",
      body:
        to === 'rejected'
          ? `Your application for "${app.campaign.title}" was not selected.${body.reason ? ` Reason: ${body.reason}` : ''}`
          : `You're in for "${app.campaign.title}". Our execution team will reach out with next steps.`,
      deepLink: `/applications/view/?id=${id}`,
      channels: ['push', 'email'],
    });
    return this.get(id);
  }

  async execution(q: ExecutionQuery) {
    const stages: readonly ExecutionStage[] = q.stage ? [q.stage] : EXECUTION_STAGES;
    const base: ApplicationWhere[] = [{ campaign: { deletedAt: null } }];
    if (q.campaignId) base.push({ campaignId: q.campaignId });
    if (q.brandId) base.push({ campaign: { brandId: q.brandId } });
    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z');
    const pageSize = q.pageSize ?? q.limit;
    const page = q.page;
    const skip = (page - 1) * pageSize;

    const columns = await Promise.all(
      stages.map(async (stage) => {
        const where: ApplicationWhere = { AND: [...base, { status: stage }] };
        const [rows, total] = await Promise.all([
          this.prisma.application.findMany({
            where,
            orderBy: stage === 'completed' ? [{ completedAt: 'desc' }] : [{ campaign: { deadline: 'asc' } }, { updatedAt: 'asc' }],
            skip,
            take: pageSize,
            include: APPLICATION_INCLUDE,
          }),
          this.prisma.application.count({ where }),
        ]);
        return {
          stage,
          total,
          page,
          pageSize,
          hasMore: skip + rows.length < total,
          meta: { page, pageSize, total },
          items: rows.map((r) => {
            const dto = toApplication(r as unknown as ApplicationRow);
            const deadline = (r as unknown as ApplicationRow).campaign.deadline;
            const daysLeft = Math.round((deadline.getTime() - today.getTime()) / 86_400_000);
            return { ...dto, deadline: toIsoDate(deadline), daysLeft, overdue: stage !== 'completed' && daysLeft < 0 };
          }),
        };
      }),
    );
    return { stages: columns };
  }

  async setStage(id: string, body: StagePatch, actor: AuthUser, ip?: string) {
    const app = await this.prisma.application.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        liveLink: true,
        creatorId: true,
        creator: { select: { userId: true } },
        campaign: { select: { id: true, title: true } },
      },
    });
    if (!app) throw new AppError('NOT_FOUND', 'Application not found', 404);
    const from = app.status as AppStatus;
    const to = body.status as AppStatus;
    if (from === to) {
      if (!body.note && !body.liveLink) return this.get(id);
      await this.prisma.$transaction(async (tx) => {
        if (body.liveLink) await tx.application.update({ where: { id }, data: { liveLink: body.liveLink } });
        await tx.applicationEvent.create({
          data: { applicationId: id, event: body.note ? 'Note added' : 'Live link updated', status: to, note: body.note ?? null, actorId: actor.userId, actorType: 'velvet' },
        });
      });
      await this.audit.record({
        actorId: actor.userId,
        action: 'application.stage.note',
        entityType: 'application',
        entityId: id,
        before: { status: from },
        after: { status: to, note: body.note, liveLink: body.liveLink },
        ip,
      });
      return this.get(id);
    }
    if (!(STAGE_TRANSITIONS[from] ?? []).includes(to)) {
      throw new AppError('INVALID_TRANSITION', `Cannot move application from ${from} to ${to}`, 409);
    }
    const liveLink = body.liveLink ?? app.liveLink;
    if (to === 'live' && !liveLink) throw new AppError('LIVE_LINK_REQUIRED', 'liveLink is required to mark content live', 422);
    if (to === 'completed' && (await this.privacy.isMinorBlocked(app.creator.userId))) {
      throw new AppError('MINOR_GUARDIAN_REQUIRED', 'Creator is under 18 and has no verified guardian consent; payout blocked', 422);
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.application.updateMany({
        where: { id, status: from },
        data: {
          status: to,
          ...(body.liveLink ? { liveLink: body.liveLink } : {}),
          ...(to === 'completed' ? { completedAt: now } : {}),
        },
      });
      if (res.count !== 1) throw new AppError('CONFLICT', 'Application changed concurrently; retry', 409);
      await tx.applicationEvent.create({
        data: { applicationId: id, event: STAGE_LABEL[to] ?? to, status: to, note: body.note ?? null, actorId: actor.userId, actorType: 'velvet' },
      });
      if (to === 'completed') {
        await tx.creator.update({ where: { id: app.creatorId }, data: { collabs: { increment: 1 } } });
      }
    });

    let payoutVia: 'service' | 'queued' | undefined;
    if (to === 'completed') {
      payoutVia = await this.payouts.trigger(id, actor.userId);
    }

    await this.audit.record({
      actorId: actor.userId,
      action: `application.stage.${to}`,
      entityType: 'application',
      entityId: id,
      before: { status: from },
      after: { status: to, note: body.note, liveLink: body.liveLink, payoutVia },
      ip,
    });

    const messages: Record<string, { title: string; body: string; type: 'reminder' | 'payout' | 'system' }> = {
      content_submitted: { type: 'system', title: 'Content received', body: `We've received your content for "${app.campaign.title}".` },
      shortlisted: {
        type: 'reminder',
        title: 'Changes requested',
        body: `Please revise your content for "${app.campaign.title}".${body.note ? ` Note: ${body.note}` : ''}`,
      },
      live: { type: 'system', title: 'Your post is live', body: `"${app.campaign.title}" is live. We're now tracking performance.` },
      completed: { type: 'payout', title: 'Campaign completed', body: `"${app.campaign.title}" is complete. Your payout is being processed.` },
    };
    const m = messages[to];
    if (m) {
      await this.notifications.notify(app.creator.userId, {
        type: m.type,
        title: m.title,
        body: m.body,
        deepLink: `/applications/view/?id=${id}`,
        channels: ['push', 'email'],
      });
    }
    return this.get(id);
  }
}
