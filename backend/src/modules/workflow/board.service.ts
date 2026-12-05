import { Injectable } from '@nestjs/common';
import type { ApplicationStatus, CreatorTier } from '@velvet/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { ApplicationsService } from '../marketplace/applications/applications.service.js';
import { BRAND_DECIDER_ROLES, BRAND_READ_ROLES } from '../marketplace/marketplace.constants.js';
import { requireBrand } from '../marketplace/access.js';
import { ConversationsService } from './conversations.service.js';
import type { BoardColumn, BoardMoveBody, BoardQuery } from './workflow.schemas.js';

const UNDECIDED: readonly ApplicationStatus[] = ['applied', 'under_review'];

export function columnFor(status: ApplicationStatus, hiredAt: Date | null | undefined): BoardColumn | null {
  if (UNDECIDED.includes(status)) return 'applied';
  if (status === 'shortlisted') return hiredAt ? 'hired' : 'shortlisted';
  if (status === 'content_submitted') return 'content';
  if (status === 'live' || status === 'completed') return 'done';
  return null;
}

@Injectable()
export class BoardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly applications: ApplicationsService,
    private readonly conversations: ConversationsService,
  ) {}

  async board(user: AuthUser, campaignId: string, query: BoardQuery) {
    const actor = requireBrand(user, BRAND_READ_ROLES);
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, brandId: actor.brandId, deletedAt: null },
      select: { id: true, title: true, slots: true, slotsFilled: true },
    });
    if (!campaign) throw AppError.notFound('Campaign');
    const creator: Prisma.CreatorWhereInput = {
      ...(query.q ? { OR: [{ name: { contains: query.q, mode: 'insensitive' } }, { handle: { contains: query.q, mode: 'insensitive' } }] } : {}),
      ...(query.tier ? { tier: query.tier as CreatorTier } : {}),
      ...(query.city ? { city: { equals: query.city, mode: 'insensitive' } } : {}),
    };
    const rows = await this.prisma.application.findMany({
      where: { campaignId, status: { notIn: ['rejected', 'withdrawn'] }, creator },
      orderBy: [{ boardCard: { position: 'asc' } }, { appliedAt: 'asc' }],
      take: 500,
      select: {
        id: true,
        status: true,
        appliedAt: true,
        creatorId: true,
        boardCard: { select: { hiredAt: true } },
        creator: { select: { name: true, handle: true, avatarUrl: true, tier: true, city: true, followers: true } },
        drafts: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true, version: true } },
        conversation: { select: { id: true } },
      },
    });
    const columns: Record<BoardColumn, unknown[]> = { applied: [], shortlisted: [], hired: [], content: [], done: [] };
    for (const r of rows) {
      const col = columnFor(r.status, r.boardCard?.hiredAt);
      if (!col) continue;
      columns[col].push({
        applicationId: r.id,
        creatorId: r.creatorId,
        name: r.creator.name,
        handle: r.creator.handle,
        avatarUrl: r.creator.avatarUrl ?? null,
        tier: r.creator.tier,
        city: r.creator.city ?? null,
        followers: r.creator.followers,
        status: r.status,
        column: col,
        hiredAt: r.boardCard?.hiredAt?.toISOString() ?? null,
        draftStatus: r.drafts[0]?.status ?? null,
        draftVersion: r.drafts[0]?.version ?? null,
        conversationId: r.conversation?.id ?? null,
        appliedAt: r.appliedAt.toISOString(),
      });
    }
    return { campaign, columns };
  }

  async move(user: AuthUser, body: BoardMoveBody, ip?: string) {
    const actor = requireBrand(user, BRAND_DECIDER_ROLES);
    const ok: string[] = [];
    const failed: { id: string; code: string; message: string }[] = [];
    for (const id of body.applicationIds) {
      try {
        const app = await this.prisma.application.findFirst({
          where: { id, campaign: { brandId: actor.brandId, deletedAt: null } },
          select: { id: true, status: true },
        });
        if (!app) throw AppError.notFound('Application');
        if (body.to === 'rejected') {
          const result = await this.applications.decide(id, 'reject', body.reason, { userId: user.userId, kind: 'brand', brandId: actor.brandId });
          await this.applications.finishDecision(result, body.reason, user.userId, ip);
        } else {
          if (UNDECIDED.includes(app.status)) {
            const result = await this.applications.decide(id, 'shortlist', body.reason, { userId: user.userId, kind: 'brand', brandId: actor.brandId });
            await this.applications.finishDecision(result, body.reason, user.userId, ip);
          } else if (app.status !== 'shortlisted') {
            throw new AppError('INVALID_TRANSITION', `Cannot move a ${app.status} application to ${body.to}`, 409);
          }
          const hiredAt = body.to === 'hired' ? new Date() : null;
          await this.prisma.boardCard.upsert({ where: { applicationId: id }, create: { applicationId: id, hiredAt }, update: { hiredAt } });
          if (body.to === 'hired') {
            await this.prisma.applicationEvent.create({ data: { applicationId: id, event: 'Hired', status: 'shortlisted', actorId: user.userId, actorType: 'brand' } });
          }
          await this.conversations.ensureFor(id);
        }
        ok.push(id);
      } catch (error) {
        const e = error as { code?: string; message?: string };
        failed.push({ id, code: e.code ?? 'ERROR', message: e.message ?? 'Failed' });
      }
    }
    return { ok, failed };
  }
}
