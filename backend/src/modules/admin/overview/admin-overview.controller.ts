import { Controller, Get, Injectable } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';

@Injectable()
export class AdminOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const now = new Date();
    const in7d = new Date(now.getTime() + 7 * 86_400_000);
    const [
      creators,
      brands,
      liveCampaigns,
      pendingApprovals,
      pendingKyc,
      payoutsDue,
      payoutsDueSum,
      moderationQueue,
      openDsr,
      overdueDsr,
      openCampaignRequests,
      pendingCampaignReview,
      inExecution,
      openIncidents,
    ] = await Promise.all([
      this.prisma.creator.count({ where: { deletedAt: null, status: { not: 'deleted' } } }),
      this.prisma.brand.count({ where: { deletedAt: null, status: { not: 'deleted' } } }),
      this.prisma.campaign.count({ where: { deletedAt: null, status: 'live' } }),
      this.prisma.application.count({
        where: {
          status: { in: ['applied', 'under_review'] },
          campaign: { deletedAt: null },
          OR: [{ status: 'under_review' }, { campaign: { delegation: { is: { delegateToVelvet: true } } } }],
        },
      }),
      this.prisma.creator.count({ where: { deletedAt: null, kycStatus: 'pending' } }),
      this.prisma.payout.count({ where: { status: { in: ['queued', 'on_hold'] }, OR: [{ expectedAt: null }, { expectedAt: { lte: in7d } }] } }),
      this.prisma.payout.aggregate({
        where: { status: { in: ['queued', 'on_hold'] }, OR: [{ expectedAt: null }, { expectedAt: { lte: in7d } }] },
        _sum: { netPaise: true },
      }),
      this.prisma.moderationItem.count({ where: { status: 'pending' } }),
      this.prisma.dsrRequest.count({ where: { status: { in: ['open', 'in_progress'] } } }),
      this.prisma.dsrRequest.count({ where: { status: { in: ['open', 'in_progress'] }, slaDueAt: { lt: now } } }),
      this.prisma.campaignRequest.count({ where: { status: { in: ['new', 'in_progress'] } } }),
      this.prisma.campaign.count({ where: { deletedAt: null, status: 'pending_review' } }),
      this.prisma.application.count({ where: { status: { in: ['shortlisted', 'content_submitted', 'live'] } } }),
      this.prisma.securityIncident.count({ where: { deletedAt: null, status: { not: 'closed' } } }),
    ]);
    const since = new Date(now.getTime() - 13 * 86_400_000);
    since.setUTCHours(0, 0, 0, 0);
    const recent = await this.prisma.application.findMany({ where: { appliedAt: { gte: since } }, select: { appliedAt: true } });
    const perDay = new Map<string, number>();
    for (let i = 0; i < 14; i += 1) perDay.set(new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10), 0);
    for (const a of recent) {
      const day = a.appliedAt.toISOString().slice(0, 10);
      if (perDay.has(day)) perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }
    const payoutsDuePaise = Number(payoutsDueSum._sum.netPaise ?? 0n);
    return {
      kpis: { creators, brands, liveCampaigns, inExecution, payoutsDue, payoutsDuePaise },
      queues: [
        { key: 'pendingApprovals', label: 'Approvals', count: pendingApprovals },
        { key: 'pendingKyc', label: 'KYC reviews', count: pendingKyc },
        { key: 'moderationQueue', label: 'Moderation', count: moderationQueue },
        { key: 'openCampaignRequests', label: 'Campaign requests', count: openCampaignRequests },
        { key: 'pendingCampaignReview', label: 'Campaigns to review', count: pendingCampaignReview },
        { key: 'openDsr', label: 'Privacy requests', count: openDsr },
        { key: 'overdueDsr', label: 'Overdue privacy requests', count: overdueDsr },
        { key: 'openIncidents', label: 'Open incidents', count: openIncidents },
      ],
      series: [...perDay].map(([date, value]) => ({ date, value })),
      counts: {
        creators,
        brands,
        liveCampaigns,
        pendingApprovals,
        pendingKyc,
        payoutsDue,
        moderationQueue,
        openDsr,
        overdueDsr,
        openCampaignRequests,
        pendingCampaignReview,
        inExecution,
        openIncidents,
      },
      payoutsDuePaise,
      generatedAt: now.toISOString(),
    };
  }
}

@ApiTags('admin')
@Kinds('admin')
@Controller('admin/overview')
export class AdminOverviewController {
  constructor(private readonly overview: AdminOverviewService) {}

  @Get()
  @RequirePermissions('report.read')
  get() {
    return this.overview.overview();
  }
}
