import { randomUUID } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { BoostsService } from '../../money/commerce/boosts.service.js';
import {
  canTransitionApplication,
  type Application,
  type ApplicationAction,
  type ApplicationsBulkBody,
  type ApplicationsBulkResult,
  type ApplicationStatus,
  type ApplyBody,
  type ApplyResult,
  type BrandApplicationsQuery,
  type CreatorApplicationsQuery,
  type Paginated,
  type PostMetrics,
  type SubmissionBody,
} from '@velvet/shared';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { BrandPrismaService } from '../../../infra/prisma/brand-prisma.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { MetricsService } from '../../intel/metrics/metrics.service.js';
import { parsePostUrl } from '../../intel/lib/post-url.js';
import { requireBrand, requireCreator, type BrandActor } from '../access.js';
import { CampaignsService } from '../campaigns/campaigns.service.js';
import { CreditsService } from '../credits/credits.service.js';
import {
  BRAND_DECIDER_ROLES,
  BRAND_READ_ROLES,
  EXECUTION_PERMISSION,
  MODERATION_ENTITY,
  SUBMITTABLE_STATUSES,
  WITHDRAW_REFUNDABLE_STATUSES,
} from '../marketplace.constants.js';
import { isPrismaUniqueViolation, istToday, parseSort } from '../marketplace.util.js';
import {
  BRAND_APPLICATION_SELECT,
  CAMPAIGN_INCLUDE,
  CREATOR_APPLICATION_INCLUDE,
  toBrandApplication,
  toCreatorApplication,
} from '../mappers.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { MarketplaceNotifier } from '../notifier.service.js';

const BRAND_SORT_FIELDS = ['appliedAt', 'status', 'decidedAt'] as const;

type DecisionTarget = 'shortlisted' | 'rejected';
type ActorKind = 'brand' | 'velvet' | 'creator' | 'system';

export interface DecisionActor {
  userId: string;
  kind: ActorKind;
  brandId?: string;
}

interface DecisionResult {
  id: string;
  from: ApplicationStatus;
  to: DecisionTarget;
  creatorId: string;
  campaignId: string;
  campaignTitle: string;
  brandId: string;
}

@Injectable()
export class ApplicationsService {
  private readonly logger = new Logger(ApplicationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly brandPrisma: BrandPrismaService,
    private readonly campaigns: CampaignsService,
    private readonly credits: CreditsService,
    private readonly moderation: ModerationService,
    private readonly metrics: MetricsService,
    private readonly queue: QueueService,
    private readonly notifier: MarketplaceNotifier,
    private readonly audit: AuditService,
    @Optional() private readonly boosts?: BoostsService,
  ) {}

  async apply(user: AuthUser, campaignId: string, body: ApplyBody, ip?: string): Promise<ApplyResult> {
    const result = await this.applyOnce(user, campaignId, body, ip);
    await this.boosts?.autoConversion(user.userId, 'campaign', campaignId).catch(() => undefined);
    return result;
  }

  private async applyOnce(user: AuthUser, campaignId: string, body: ApplyBody, ip?: string): Promise<ApplyResult> {
    const creatorId = requireCreator(user);
    const ctx = await this.campaigns.creatorContext(creatorId);
    const campaign = await this.prisma.campaign.findFirst({
      where: {
        id: campaignId,
        deletedAt: null,
        brand: {
          deletedAt: null,
          status: { not: 'suspended' },
          blockedCreators: { none: { creatorId } },
          blockedByCreators: { none: { creatorId } },
        },
      },
      include: { ...CAMPAIGN_INCLUDE, delegation: true },
    });
    if (!campaign) throw AppError.notFound('Campaign');
    if (campaign.status !== 'live' || campaign.deadline.getTime() < istToday().getTime()) {
      throw new AppError('CAMPAIGN_CLOSED', 'This campaign is not accepting applications', 409);
    }
    if (campaign.slotsFilled >= campaign.slots) {
      throw new AppError('CAMPAIGN_CLOSED', 'All slots for this campaign are filled', 409, { slots: campaign.slots });
    }
    const failures = this.campaigns.checkEligibility(campaign, ctx);
    if (failures.length) {
      throw new AppError('NOT_ELIGIBLE', 'You do not meet this campaign’s criteria', 422, { failures });
    }
    const existing = await this.prisma.application.findUnique({
      where: { campaignId_creatorId: { campaignId, creatorId } },
      select: { id: true, status: true },
    });
    if (existing) throw new AppError('ALREADY_APPLIED', 'You already applied to this campaign', 409, { applicationId: existing.id, status: existing.status });

    const applicationId = randomUUID();
    const note = body.note ? this.moderation.inspect(body.note) : null;
    const rule = campaign.delegation;
    const autoApprove = Boolean(
      rule?.autoApprove &&
        (rule.minEngagement === null || ctx.engagementRate >= rule.minEngagement) &&
        (rule.minFollowers === null || ctx.followers >= rule.minFollowers) &&
        (rule.minTrustScore === null || (ctx.trustScore !== null && ctx.trustScore >= rule.minTrustScore)),
    );

    let outcome: { balanceAfter: number; charged: number; shortlisted: boolean };
    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        const wallet = await this.credits.lockWallet(tx, creatorId);
        const fresh = await tx.campaign.findUniqueOrThrow({ where: { id: campaignId }, select: { status: true, slots: true, slotsFilled: true, creditCost: true } });
        if (fresh.status !== 'live' || fresh.slotsFilled >= fresh.slots) {
          throw new AppError('CAMPAIGN_CLOSED', 'This campaign is not accepting applications', 409);
        }
        const cost = fresh.creditCost;
        const ledger = await this.credits.debit(tx, wallet, cost, {
          label: `Applied: ${campaign.title}`.slice(0, 200),
          idempotencyKey: `apply:${campaignId}:${creatorId}`,
          applicationId,
          actorId: user.userId,
        });
        if (ledger.duplicate) throw new AppError('ALREADY_APPLIED', 'You already applied to this campaign', 409);
        await tx.application.create({
          data: {
            id: applicationId,
            campaignId,
            creatorId,
            status: 'applied',
            note: note?.text ?? null,
            noteMasked: note?.flagged ?? false,
            creditCost: cost,
          },
        });
        await tx.applicationEvent.create({
          data: { applicationId, event: 'Applied', status: 'applied', actorId: user.userId, actorType: 'creator' },
        });
        let shortlisted = false;
        if (autoApprove) {
          const claimed = await tx.campaign.updateMany({
            where: { id: campaignId, slotsFilled: { lt: fresh.slots } },
            data: { slotsFilled: { increment: 1 }, applicantsCount: { increment: 1 } },
          });
          if (claimed.count === 1) {
            shortlisted = true;
            await tx.application.update({
              where: { id: applicationId },
              data: { status: 'shortlisted', autoApproved: true, decidedAt: new Date() },
            });
            await tx.applicationEvent.create({
              data: { applicationId, event: 'Shortlisted (auto-approved)', status: 'shortlisted', actorType: 'system', note: 'Delegation rules matched' },
            });
            await tx.applicationEvent.create({
              data: { applicationId, event: 'Handed to execution', status: 'shortlisted', actorType: 'system' },
            });
          }
        }
        if (!shortlisted) await tx.campaign.update({ where: { id: campaignId }, data: { applicantsCount: { increment: 1 } } });
        if (note) await this.moderation.record(note, MODERATION_ENTITY.application, applicationId, 'note', user.userId, tx);
        return { balanceAfter: ledger.balanceAfter, charged: cost, shortlisted };
      });
    } catch (error) {
      if (isPrismaUniqueViolation(error)) throw new AppError('ALREADY_APPLIED', 'You already applied to this campaign', 409);
      throw error;
    }

    await this.audit.record({
      actorId: user.userId,
      action: 'application.create',
      entityType: 'application',
      entityId: applicationId,
      orgId: campaign.brandId,
      after: { campaignId, creditCost: outcome.charged, autoApproved: outcome.shortlisted },
      ip: ip ?? null,
    });
    await this.notifier.toBrand(campaign.brandId, {
      type: 'applicant',
      title: outcome.shortlisted ? 'New creator auto-shortlisted' : 'New applicant',
      body: `A creator applied to "${campaign.title}".`,
      deepLink: `/applicants/view/?id=${applicationId}`,
    });
    if (outcome.shortlisted) {
      await this.afterShortlist({
        id: applicationId,
        from: 'applied',
        to: 'shortlisted',
        creatorId,
        campaignId,
        campaignTitle: campaign.title,
        brandId: campaign.brandId,
      });
    }
    const application = await this.creatorApplication(creatorId, applicationId);
    return { application, creditsCharged: outcome.charged, balanceAfter: outcome.balanceAfter };
  }

  async listForCreator(user: AuthUser, query: CreatorApplicationsQuery): Promise<Paginated<Application>> {
    const creatorId = requireCreator(user);
    const { page, pageSize, skip, take } = parsePage(query);
    const where: Prisma.ApplicationWhereInput = { creatorId, ...(query.status ? { status: query.status } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.application.findMany({ where, include: CREATOR_APPLICATION_INCLUDE, orderBy: [{ appliedAt: 'desc' }, { id: 'asc' }], skip, take }),
      this.prisma.application.count({ where }),
    ]);
    return toPage(rows.map((r) => toCreatorApplication(r)), total, page, pageSize);
  }

  async getForCreator(user: AuthUser, id: string): Promise<Application> {
    const creatorId = requireCreator(user);
    return this.creatorApplication(creatorId, id, true);
  }

  private async creatorApplication(creatorId: string, id: string, withMetrics = false): Promise<Application> {
    const row = await this.prisma.application.findFirst({ where: { id, creatorId }, include: CREATOR_APPLICATION_INCLUDE });
    if (!row) throw AppError.notFound('Application');
    const metrics = withMetrics ? await this.safeMetrics(id) : null;
    return toCreatorApplication(row, metrics);
  }

  async withdraw(user: AuthUser, id: string, ip?: string): Promise<Application> {
    const creatorId = requireCreator(user);
    const app = await this.prisma.application.findFirst({
      where: { id, creatorId },
      select: { id: true, status: true, creditCost: true, campaignId: true, campaign: { select: { title: true, brandId: true } } },
    });
    if (!app) throw AppError.notFound('Application');
    if (!canTransitionApplication(app.status, 'withdrawn')) {
      throw new AppError('INVALID_TRANSITION', `Cannot withdraw an application that is ${app.status}`, 409);
    }
    const refundable = (WITHDRAW_REFUNDABLE_STATUSES as readonly string[]).includes(app.status);
    const refunded = await this.prisma.$transaction(async (tx) => {
      const res = await tx.application.updateMany({
        where: { id, creatorId, status: app.status },
        data: { status: 'withdrawn', withdrawnAt: new Date() },
      });
      if (res.count === 0) throw AppError.conflict('CONCURRENT_UPDATE', 'Application changed; refresh and try again');
      await tx.applicationEvent.create({ data: { applicationId: id, event: 'Withdrawn', status: 'withdrawn', actorId: user.userId, actorType: 'creator' } });
      if (app.status === 'shortlisted') {
        await tx.campaign.updateMany({ where: { id: app.campaignId, slotsFilled: { gt: 0 } }, data: { slotsFilled: { decrement: 1 } } });
      }
      if (!refundable) return 0;
      const r = await this.credits.refundApplication(tx, creatorId, id, app.creditCost, `Refund: ${app.campaign.title}`.slice(0, 200), user.userId);
      return r && !r.duplicate ? r.delta : 0;
    });
    await this.audit.record({
      actorId: user.userId,
      action: 'application.withdraw',
      entityType: 'application',
      entityId: id,
      orgId: app.campaign.brandId,
      before: { status: app.status },
      after: { status: 'withdrawn', refundedCredits: refunded },
      ip: ip ?? null,
    });
    if (app.status === 'shortlisted') {
      await this.notifier.toBrand(app.campaign.brandId, {
        type: 'applicant',
        title: 'Creator withdrew',
        body: `A shortlisted creator withdrew from "${app.campaign.title}".`,
        deepLink: `/applicants/view/?id=${id}`,
      });
    }
    return this.creatorApplication(creatorId, id);
  }

  async submit(user: AuthUser, id: string, body: SubmissionBody, ip?: string) {
    const creatorId = requireCreator(user);
    const parsed = parsePostUrl(body.url);
    if (!parsed) {
      throw new AppError('INVALID_POST_URL', 'Submit a public Instagram post/reel or YouTube video link', 422);
    }
    const app = await this.prisma.application.findFirst({
      where: { id, creatorId },
      select: { id: true, status: true, campaignId: true, campaign: { select: { title: true, brandId: true, status: true } } },
    });
    if (!app) throw AppError.notFound('Application');
    if (!(SUBMITTABLE_STATUSES as readonly string[]).includes(app.status)) {
      throw new AppError('INVALID_TRANSITION', 'Content can be submitted only after you are shortlisted', 409, { status: app.status });
    }
    if (app.campaign.status === 'cancelled') throw new AppError('CAMPAIGN_CLOSED', 'This campaign was cancelled', 409);
    const account = await this.prisma.socialAccount.findUnique({
      where: { creatorId_platform: { creatorId, platform: parsed.platform } },
      select: { id: true, status: true },
    });
    const caption = body.caption ? this.moderation.inspect(body.caption) : null;
    const submissionId = randomUUID();
    const result = await this.prisma.$transaction(async (tx) => {
      const submission = await tx.applicationSubmission.create({
        data: {
          id: submissionId,
          applicationId: id,
          url: parsed.canonicalUrl,
          caption: caption?.text ?? null,
          captionMasked: caption?.flagged ?? false,
          proofKey: body.proofKey ?? null,
        },
      });
      const existingPost = await tx.trackedPost.findFirst({ where: { applicationId: id, url: parsed.canonicalUrl }, select: { id: true } });
      const trackedPost =
        existingPost ??
        (await tx.trackedPost.create({
          data: {
            applicationId: id,
            creatorId,
            campaignId: app.campaignId,
            brandId: app.campaign.brandId,
            socialAccountId: account?.id ?? null,
            platform: parsed.platform,
            url: parsed.canonicalUrl,
            shortcode: parsed.platform === 'instagram' ? parsed.shortcode : null,
            videoId: parsed.platform === 'youtube' ? parsed.videoId : null,
            externalMediaId: parsed.platform === 'youtube' ? parsed.videoId : null,
            status: 'pending',
            source: account?.status === 'active' ? 'oauth' : 'public',
            nextPollAt: new Date(),
          },
          select: { id: true },
        }));
      if (app.status !== 'content_submitted') {
        await tx.application.update({ where: { id }, data: { status: 'content_submitted' } });
      }
      await tx.applicationEvent.create({
        data: { applicationId: id, event: 'Content submitted', status: 'content_submitted', actorId: user.userId, actorType: 'creator' },
      });
      if (caption) await this.moderation.record(caption, MODERATION_ENTITY.submission, submissionId, 'caption', user.userId, tx);
      return { submission, trackedPostId: trackedPost.id };
    });
    await this.queue.enqueue(
      'metrics',
      'track-post',
      { applicationId: id, url: parsed.canonicalUrl, submissionId },
      { jobId: `track-post-${submissionId}` },
    );
    await this.audit.record({
      actorId: user.userId,
      action: 'application.submit',
      entityType: 'application',
      entityId: id,
      orgId: app.campaign.brandId,
      after: { url: parsed.canonicalUrl, trackedPostId: result.trackedPostId },
      ip: ip ?? null,
    });
    await this.notifier.toStaffWithPermission(EXECUTION_PERMISSION, {
      type: 'system',
      title: 'Content submitted',
      body: `A creator submitted content for "${app.campaign.title}".`,
      deepLink: `/admin/execution/?applicationId=${id}`,
    });
    await this.notifier.toBrand(app.campaign.brandId, {
      type: 'applicant',
      title: 'Content submitted',
      body: `A creator submitted content for "${app.campaign.title}".`,
      deepLink: `/applicants/view/?id=${id}`,
    });
    return {
      id: result.submission.id,
      url: result.submission.url,
      caption: result.submission.caption ?? null,
      status: result.submission.status,
      createdAt: result.submission.createdAt.toISOString(),
      reviewNote: result.submission.reviewNote ?? null,
    };
  }

  async metricsForCreator(user: AuthUser, id: string): Promise<PostMetrics | null> {
    const creatorId = requireCreator(user);
    const app = await this.prisma.application.findFirst({ where: { id, creatorId }, select: { id: true } });
    if (!app) throw AppError.notFound('Application');
    return this.safeMetrics(id);
  }

  private async safeMetrics(applicationId: string): Promise<PostMetrics | null> {
    try {
      return ((await this.metrics.getApplicationMetrics(applicationId)) ?? null) as PostMetrics | null;
    } catch (error) {
      this.logger.warn(`metrics lookup failed for ${applicationId}: ${String(error)}`);
      return null;
    }
  }

  async listForBrand(user: AuthUser, query: BrandApplicationsQuery): Promise<Paginated<Application>> {
    const actor = requireBrand(user, BRAND_READ_ROLES);
    const { page, pageSize, skip, take } = parsePage(query);
    const sort = parseSort(query.sort, BRAND_SORT_FIELDS, { field: 'appliedAt', dir: 'desc' });
    const where: Prisma.ApplicationWhereInput = {
      campaign: { brandId: actor.brandId, deletedAt: null },
      creator: { deletedAt: null },
      status: query.status ? query.status : { not: 'withdrawn' },
      ...(query.campaignId ? { campaignId: query.campaignId } : {}),
      ...(query.q
        ? {
            OR: [
              { creator: { name: { contains: query.q, mode: 'insensitive' } } },
              { creator: { handle: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.brandPrisma.application.findMany({
        where,
        select: BRAND_APPLICATION_SELECT,
        orderBy: [{ [sort.field]: sort.dir } as Prisma.ApplicationOrderByWithRelationInput, { id: 'asc' }],
        skip,
        take,
      }),
      this.brandPrisma.application.count({ where }),
    ]);
    return toPage(rows.map((r) => toBrandApplication(r)), total, page, pageSize);
  }

  async getForBrand(user: AuthUser, id: string): Promise<Application> {
    const actor = requireBrand(user, BRAND_READ_ROLES);
    return this.brandApplication(actor, id, true);
  }

  private async brandApplication(actor: BrandActor, id: string, withMetrics = false): Promise<Application> {
    const row = await this.brandPrisma.application.findFirst({
      where: { id, campaign: { brandId: actor.brandId, deletedAt: null } },
      select: BRAND_APPLICATION_SELECT,
    });
    if (!row) throw AppError.notFound('Application');
    const metrics = withMetrics ? await this.safeMetrics(id) : null;
    return toBrandApplication(row, metrics);
  }

  async decideForBrand(user: AuthUser, id: string, action: ApplicationAction, reason?: string, ip?: string): Promise<Application> {
    const actor = requireBrand(user, BRAND_DECIDER_ROLES);
    const result = await this.decide(id, action, reason, { userId: user.userId, kind: 'brand', brandId: actor.brandId });
    await this.finishDecision(result, reason, user.userId, ip);
    return this.brandApplication(actor, id);
  }

  async bulkForBrand(user: AuthUser, body: ApplicationsBulkBody, ip?: string): Promise<ApplicationsBulkResult> {
    const actor = requireBrand(user, BRAND_DECIDER_ROLES);
    const ids = [...new Set(body.ids)];
    const updated: string[] = [];
    const failed: ApplicationsBulkResult['failed'] = [];
    for (const id of ids) {
      try {
        const result = await this.decide(id, body.action, body.reason, { userId: user.userId, kind: 'brand', brandId: actor.brandId });
        await this.finishDecision(result, body.reason, user.userId, ip);
        updated.push(id);
      } catch (error) {
        if (error instanceof AppError) failed.push({ id, code: error.code, message: error.message });
        else {
          this.logger.error(`bulk decision failed for ${id}: ${String(error)}`);
          failed.push({ id, code: 'INTERNAL', message: 'Could not update this application' });
        }
      }
    }
    return { updated, failed };
  }

  async decide(id: string, action: ApplicationAction, reason: string | undefined, actor: DecisionActor): Promise<DecisionResult> {
    const to: DecisionTarget = action === 'reject' ? 'rejected' : 'shortlisted';
    return this.prisma.$transaction(async (tx) => {
      const app = await tx.application.findFirst({
        where: { id, ...(actor.brandId ? { campaign: { brandId: actor.brandId } } : {}) },
        select: {
          id: true,
          status: true,
          creatorId: true,
          campaignId: true,
          campaign: { select: { id: true, title: true, brandId: true, status: true, slots: true, deletedAt: true } },
        },
      });
      if (!app || app.campaign.deletedAt) throw AppError.notFound('Application');
      if (app.status === to) throw AppError.conflict('ALREADY_DECIDED', `Application is already ${to}`);
      if (!canTransitionApplication(app.status, to)) {
        throw new AppError('INVALID_TRANSITION', `Cannot move application from ${app.status} to ${to}`, 409);
      }
      if (to === 'shortlisted') {
        if (app.campaign.status === 'completed' || app.campaign.status === 'cancelled') {
          throw new AppError('CAMPAIGN_CLOSED', 'This campaign is closed', 409);
        }
        const claimed = await tx.campaign.updateMany({
          where: { id: app.campaignId, slotsFilled: { lt: app.campaign.slots } },
          data: { slotsFilled: { increment: 1 } },
        });
        if (claimed.count === 0) throw new AppError('SLOTS_FULL', 'All slots for this campaign are filled', 409);
      }
      if (to === 'rejected' && app.status === 'shortlisted') {
        await tx.campaign.updateMany({ where: { id: app.campaignId, slotsFilled: { gt: 0 } }, data: { slotsFilled: { decrement: 1 } } });
      }
      const res = await tx.application.updateMany({
        where: { id, status: app.status },
        data: {
          status: to,
          decidedAt: new Date(),
          decidedById: actor.userId,
          ...(to === 'rejected' ? { reason: reason ?? null } : {}),
        },
      });
      if (res.count === 0) throw AppError.conflict('CONCURRENT_UPDATE', 'Application changed; refresh and try again');
      await tx.applicationEvent.create({
        data: {
          applicationId: id,
          event: to === 'shortlisted' ? 'Shortlisted' : 'Rejected',
          status: to,
          note: reason ?? null,
          actorId: actor.userId,
          actorType: actor.kind,
        },
      });
      if (to === 'shortlisted') {
        await tx.applicationEvent.create({
          data: { applicationId: id, event: 'Handed to execution', status: 'shortlisted', actorType: 'system' },
        });
      }
      return {
        id,
        from: app.status,
        to,
        creatorId: app.creatorId,
        campaignId: app.campaignId,
        campaignTitle: app.campaign.title,
        brandId: app.campaign.brandId,
      };
    });
  }

  async finishDecision(result: DecisionResult, reason: string | undefined, actorUserId: string, ip?: string): Promise<void> {
    await this.audit.record({
      actorId: actorUserId,
      action: `application.${result.to === 'shortlisted' ? 'shortlist' : 'reject'}`,
      entityType: 'application',
      entityId: result.id,
      orgId: result.brandId,
      before: { status: result.from },
      after: { status: result.to, reason: reason ?? null },
      ip: ip ?? null,
    });
    if (result.to === 'shortlisted') await this.afterShortlist(result);
    else {
      await this.notifier.toCreator(result.creatorId, {
        type: 'rejected',
        title: 'Application update',
        body: `Your application for "${result.campaignTitle}" was not selected this time.`,
        deepLink: `velvet://creator/applications/${result.id}`,
      });
    }
  }

  private async afterShortlist(result: DecisionResult): Promise<void> {
    await this.notifier.toCreator(result.creatorId, {
      type: 'shortlisted',
      title: 'You are shortlisted!',
      body: `You were shortlisted for "${result.campaignTitle}". Our team will reach out with next steps.`,
      deepLink: `velvet://creator/applications/${result.id}`,
      channels: ['push', 'email'],
    });
    await this.notifier.toStaffWithPermission(EXECUTION_PERMISSION, {
      type: 'system',
      title: 'New shortlisted creator',
      body: `A creator was shortlisted for "${result.campaignTitle}" and is ready for execution.`,
      deepLink: `/admin/execution/?applicationId=${result.id}`,
    });
  }
}
