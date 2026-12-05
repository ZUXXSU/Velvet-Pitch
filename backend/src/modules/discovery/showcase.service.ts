import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ConfigService } from '../../config/config.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { TrustSummaryService } from './trust-summary.service.js';

export interface ShowcaseItem {
  applicationId: string;
  campaignId: string;
  campaignTitle: string;
  coverUrl: string | null;
  brandName: string;
  brandLogoUrl: string | null;
  pageSlug: string | null;
  creatorName: string;
  creatorHandle: string;
  creatorAvatarUrl: string | null;
  completedAt: string | null;
  reach: number;
  engagement: number;
  views: number;
  posts: number;
  hidden?: boolean;
}

const SELECT = {
  id: true,
  completedAt: true,
  updatedAt: true,
  campaign: { select: { id: true, title: true, coverUrl: true, isTest: true, page: { select: { slug: true } }, brand: { select: { name: true, logoUrl: true, isTest: true } } } },
  creator: { select: { name: true, handle: true, avatarUrl: true, isTest: true } },
  trackedPosts: { select: { id: true, snapshots: { orderBy: { capturedAt: 'desc' }, take: 1, select: { views: true, likes: true, comments: true, shares: true, saves: true, reach: true } } } },
} as const satisfies Prisma.ApplicationSelect;

type Row = Prisma.ApplicationGetPayload<{ select: typeof SELECT }>;

@Injectable()
export class ShowcaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly trust: TrustSummaryService,
  ) {}

  private toItem(r: Row): ShowcaseItem {
    let reach = 0;
    let engagement = 0;
    let views = 0;
    for (const p of r.trackedPosts) {
      const s = p.snapshots[0];
      if (!s) continue;
      views += s.views;
      reach += s.reach ?? s.views;
      engagement += s.likes + s.comments + (s.shares ?? 0) + (s.saves ?? 0);
    }
    return {
      applicationId: r.id,
      campaignId: r.campaign.id,
      campaignTitle: r.campaign.title,
      coverUrl: r.campaign.coverUrl ?? null,
      brandName: r.campaign.brand.name,
      brandLogoUrl: r.campaign.brand.logoUrl ?? null,
      pageSlug: r.campaign.page?.slug ?? null,
      creatorName: r.creator.name,
      creatorHandle: r.creator.handle.replace(/^@+/, '').toLowerCase(),
      creatorAvatarUrl: r.creator.avatarUrl ?? null,
      completedAt: (r.completedAt ?? r.updatedAt)?.toISOString() ?? null,
      reach,
      engagement,
      views,
      posts: r.trackedPosts.length,
    };
  }

  private async list(where: Prisma.ApplicationWhereInput, includeHidden: boolean, side?: 'creator' | 'brand'): Promise<ShowcaseItem[]> {
    const hideTest = this.config.get('HIDE_TEST_DATA');
    const rows = await this.prisma.application.findMany({
      where: { AND: [where, { status: 'completed' }, hideTest ? { campaign: { isTest: false, brand: { isTest: false } }, creator: { isTest: false } } : {}] },
      orderBy: [{ completedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
      take: 30,
      select: SELECT,
    });
    const opts = rows.length ? await this.prisma.showcaseOptOut.findMany({ where: { applicationId: { in: rows.map((r) => r.id) } } }) : [];
    const hiddenAny = new Set(opts.map((o) => o.applicationId));
    const hiddenMine = new Set(opts.filter((o) => o.side === side).map((o) => o.applicationId));
    return rows
      .filter((r) => includeHidden || !hiddenAny.has(r.id))
      .map((r) => ({ ...this.toItem(r), ...(includeHidden ? { hidden: hiddenMine.has(r.id), hiddenByOther: hiddenAny.has(r.id) && !hiddenMine.has(r.id) } : {}) }));
  }

  async forCreator(idOrHandle: string) {
    const isUuid = /^[0-9a-f-]{36}$/i.test(idOrHandle);
    const c = await this.prisma.creator.findFirst({ where: { ...(isUuid ? { id: idOrHandle } : { handle: { equals: idOrHandle.replace(/^@+/, ''), mode: 'insensitive' } }), deletedAt: null }, select: { id: true } });
    if (!c) throw AppError.notFound('Creator');
    return { data: await this.list({ creatorId: c.id }, false) };
  }

  async forPage(slug: string) {
    const brandIds = await this.trust.pageBrandIds(slug);
    return { data: await this.list({ campaign: { OR: [{ page: { slug: slug.toLowerCase() } }, { brandId: { in: brandIds }, pageId: null }] } }, false) };
  }

  async mine(user: AuthUser) {
    if (user.kind === 'creator' && user.creatorId) return { data: await this.list({ creatorId: user.creatorId }, true, 'creator') };
    if (user.kind === 'brand_member' && user.brandId) return { data: await this.list({ campaign: { brandId: user.brandId } }, true, 'brand') };
    throw AppError.forbidden();
  }

  async toggle(user: AuthUser, applicationId: string, hidden: boolean) {
    const side = user.kind === 'creator' ? 'creator' : user.kind === 'brand_member' ? 'brand' : null;
    if (!side) throw AppError.forbidden();
    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, status: 'completed', ...(side === 'creator' ? { creatorId: user.creatorId } : { campaign: { brandId: user.brandId } }) },
      select: { id: true },
    });
    if (!app) throw AppError.notFound('Collab');
    if (hidden) await this.prisma.showcaseOptOut.upsert({ where: { applicationId_side: { applicationId, side } }, create: { applicationId, side }, update: {} });
    else await this.prisma.showcaseOptOut.deleteMany({ where: { applicationId, side } });
    return { applicationId, hidden };
  }
}
