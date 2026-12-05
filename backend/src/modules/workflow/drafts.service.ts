import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { UploadsService, type ConsumedUpload } from '../core/uploads/uploads.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { ModerationService } from '../marketplace/moderation/moderation.service.js';
import { MarketplaceNotifier } from '../marketplace/notifier.service.js';
import { BRAND_DECIDER_ROLES } from '../marketplace/marketplace.constants.js';
import { requireBrand, requireCreator } from '../marketplace/access.js';
import { ATTACHMENT_URL_TTL_SEC, applicationScope, sideOf, type SideActor } from './workflow.access.js';
import type { CreateDraftBody, DraftCommentBody, RequestChangesBody } from './workflow.schemas.js';

const OPEN_DRAFT_STATUSES = ['in_review', 'changes_requested'] as const;

@Injectable()
export class DraftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly uploads: UploadsService,
    private readonly moderation: ModerationService,
    private readonly notifier: MarketplaceNotifier,
  ) {}

  private async application(actor: SideActor, id: string) {
    const app = await this.prisma.application.findFirst({
      where: { id, ...applicationScope(actor) },
      select: {
        id: true,
        status: true,
        creatorId: true,
        campaign: { select: { id: true, title: true, brandId: true, deliverables: { orderBy: { position: 'asc' }, select: { id: true, label: true } } } },
      },
    });
    if (!app) throw AppError.notFound('Application');
    return app;
  }

  private async draft(actor: SideActor, draftId: string) {
    const draft = await this.prisma.contentDraft.findFirst({
      where: { id: draftId, application: applicationScope(actor) },
      include: { application: { select: { id: true, creatorId: true, campaign: { select: { title: true, brandId: true } } } } },
    });
    if (!draft) throw AppError.notFound('Draft');
    return draft;
  }

  async list(user: AuthUser, applicationId: string) {
    const actor = sideOf(user);
    const app = await this.application(actor, applicationId);
    const drafts = await this.prisma.contentDraft.findMany({
      where: { applicationId },
      orderBy: [{ createdAt: 'desc' }],
      include: { comments: { orderBy: { createdAt: 'asc' } } },
    });
    const data = await Promise.all(
      drafts.map(async (d) => ({
        id: d.id,
        deliverableId: d.deliverableId,
        version: d.version,
        caption: d.caption,
        captionMasked: d.captionMasked,
        status: d.status,
        createdAt: d.createdAt.toISOString(),
        decidedAt: d.decidedAt?.toISOString() ?? null,
        media: await Promise.all(
          d.mediaKeys.map(async (key, i) => ({
            url: /^https?:\/\//.test(key) ? key : await this.storage.presignGet({ bucket: 'private', key, ttlSec: ATTACHMENT_URL_TTL_SEC }),
            type: d.mediaTypes[i] ?? 'image/jpeg',
          })),
        ),
        comments: d.comments.map((c) => ({
          id: c.id,
          side: c.side,
          mine: c.side === actor.side,
          body: c.body,
          timestampSec: c.timestampSec,
          createdAt: c.createdAt.toISOString(),
        })),
      })),
    );
    return {
      applicationId: app.id,
      applicationStatus: app.status,
      campaignTitle: app.campaign.title,
      deliverables: app.campaign.deliverables,
      canUpload: actor.side === 'creator' && app.status === 'shortlisted',
      data,
    };
  }

  async create(user: AuthUser, applicationId: string, body: CreateDraftBody) {
    requireCreator(user);
    const actor = sideOf(user);
    const app = await this.application(actor, applicationId);
    if (app.status !== 'shortlisted') {
      throw new AppError('INVALID_TRANSITION', 'Drafts can be shared only while you are hired and before going live', 409, { status: app.status });
    }
    const deliverableId = body.deliverableId ?? null;
    if (deliverableId && !app.campaign.deliverables.some((d) => d.id === deliverableId)) {
      throw AppError.badRequest('VALIDATION_FAILED', 'Unknown deliverable for this campaign');
    }
    const media: ConsumedUpload[] = [];
    for (const key of body.mediaKeys) {
      media.push(await this.uploads.consume(user.userId, key, 'content_proof', { type: 'content_draft', id: applicationId }));
    }
    const caption = this.moderation.inspect(body.caption);
    const created = await this.prisma.$transaction(async (tx) => {
      const last = await tx.contentDraft.findFirst({ where: { applicationId, deliverableId }, orderBy: { version: 'desc' }, select: { version: true } });
      await tx.contentDraft.updateMany({
        where: { applicationId, deliverableId, status: { in: [...OPEN_DRAFT_STATUSES] } },
        data: { status: 'superseded' },
      });
      const draft = await tx.contentDraft.create({
        data: {
          applicationId,
          deliverableId,
          version: (last?.version ?? 0) + 1,
          caption: caption.text,
          captionMasked: caption.flagged,
          mediaKeys: media.map((m) => m.key),
          mediaTypes: media.map((m) => m.contentType),
        },
      });
      await tx.applicationEvent.create({
        data: { applicationId, event: `Draft v${draft.version} shared for review`, status: 'shortlisted', actorId: user.userId, actorType: 'creator' },
      });
      return draft;
    });
    await this.notifier.toBrand(app.campaign.brandId, {
      type: 'applicant',
      title: 'Draft ready for review',
      body: `A creator shared draft v${created.version} for "${app.campaign.title}".`,
      deepLink: `/applicants/drafts/?id=${applicationId}`,
    });
    return { id: created.id, version: created.version, status: created.status };
  }

  async comment(user: AuthUser, draftId: string, body: DraftCommentBody) {
    const actor = sideOf(user);
    const draft = await this.draft(actor, draftId);
    const text = this.moderation.inspect(body.body).text;
    const row = await this.prisma.draftComment.create({
      data: { draftId, authorId: user.userId, side: actor.side, body: text, timestampSec: body.timestampSec ?? null },
    });
    return { id: row.id, side: row.side, mine: true, body: row.body, timestampSec: row.timestampSec, createdAt: row.createdAt.toISOString(), draftId: draft.id };
  }

  async requestChanges(user: AuthUser, draftId: string, body: RequestChangesBody) {
    requireBrand(user, BRAND_DECIDER_ROLES);
    const actor = sideOf(user);
    const draft = await this.draft(actor, draftId);
    if (draft.status !== 'in_review') throw new AppError('INVALID_TRANSITION', `Draft is ${draft.status}`, 409);
    await this.prisma.$transaction([
      this.prisma.contentDraft.update({ where: { id: draftId }, data: { status: 'changes_requested', decidedAt: new Date(), decidedById: user.userId } }),
      this.prisma.draftComment.create({ data: { draftId, authorId: user.userId, side: 'brand', body: this.moderation.inspect(body.note).text } }),
      this.prisma.applicationEvent.create({
        data: { applicationId: draft.applicationId, event: `Changes requested on draft v${draft.version}`, status: 'shortlisted', actorId: user.userId, actorType: 'brand' },
      }),
    ]);
    await this.notifier.toCreator(draft.application.creatorId, {
      type: 'applicant',
      title: 'Changes requested',
      body: `The brand asked for changes on your draft for "${draft.application.campaign.title}".`,
      deepLink: `/applications/${draft.applicationId}/drafts`,
    });
    return { id: draftId, status: 'changes_requested' };
  }

  async approve(user: AuthUser, draftId: string) {
    requireBrand(user, BRAND_DECIDER_ROLES);
    const actor = sideOf(user);
    const draft = await this.draft(actor, draftId);
    if (!(OPEN_DRAFT_STATUSES as readonly string[]).includes(draft.status)) throw new AppError('INVALID_TRANSITION', `Draft is ${draft.status}`, 409);
    await this.prisma.$transaction([
      this.prisma.contentDraft.update({ where: { id: draftId }, data: { status: 'approved', decidedAt: new Date(), decidedById: user.userId } }),
      this.prisma.applicationEvent.create({
        data: { applicationId: draft.applicationId, event: `Draft v${draft.version} approved`, status: 'shortlisted', actorId: user.userId, actorType: 'brand' },
      }),
    ]);
    await this.notifier.toCreator(draft.application.creatorId, {
      type: 'applicant',
      title: 'Draft approved',
      body: `Your draft for "${draft.application.campaign.title}" is approved. Post it and submit the live link.`,
      deepLink: `/applications/${draft.applicationId}`,
    });
    return { id: draftId, status: 'approved' };
  }
}
