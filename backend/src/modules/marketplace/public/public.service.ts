import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { ConfigService } from '../../../config/config.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { PORTFOLIO_SELECT, toPortfolioItem } from '../mappers.js';
import { ReviewsService } from '../trust/reviews.service.js';

const PROFILE_SELECT = {
  id: true,
  userId: true,
  handle: true,
  name: true,
  avatarUrl: true,
  coverUrl: true,
  bio: true,
  categoryKey: true,
  city: true,
  tier: true,
  trustBand: true,
  premium: true,
  badgeTier: true,
  flags: true,
  followers: true,
  engagementRate: true,
  avgViews: true,
} satisfies Prisma.CreatorSelect;

export type ShareKind = 'page' | 'creator' | 'campaign' | 'post';

@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewsService,
    private readonly config: ConfigService,
  ) {}

  private get hideTest(): boolean {
    return this.config.get('HIDE_TEST_DATA');
  }

  private webBase(): string {
    return (process.env.WEB_BASE_URL?.trim() || this.config.get('PUBLIC_WEB_URL')).replace(/\/+$/, '');
  }

  private creatorVisibleWhere(): Prisma.CreatorWhereInput {
    return {
      status: 'active',
      deletedAt: null,
      terminatedAt: null,
      NOT: { flags: { hasSome: ['hidden', 'private', 'suspended'] } },
      user: { deletedAt: null },
      ...(this.hideTest ? { isTest: false } : {}),
    };
  }

  private normalizeHandle(raw: string): string {
    const h = decodeURIComponent(raw).trim().replace(/^@+/, '').toLowerCase();
    if (!h || h.length > 100) throw AppError.notFound('Creator');
    return h;
  }

  private async findCreator<S extends Prisma.CreatorSelect>(raw: string, select: S) {
    const h = this.normalizeHandle(raw);
    const row = await this.prisma.creator.findFirst({
      where: { AND: [this.creatorVisibleWhere(), { OR: [{ handle: { equals: h, mode: 'insensitive' } }, { handle: { equals: `@${h}`, mode: 'insensitive' } }] }] },
      select,
    });
    if (!row) throw AppError.notFound('Creator');
    return row;
  }

  async profile(user: AuthUser | undefined, handle: string) {
    const c = await this.findCreator(handle, PROFILE_SELECT);
    const [socials, portfolio, rating, collabs] = await Promise.all([
      this.prisma.socialAccount.findMany({
        where: { creatorId: c.id, status: { not: 'disconnected' } },
        orderBy: { followers: 'desc' },
        select: { platform: true, username: true, profileUrl: true, followers: true },
      }),
      this.prisma.portfolioItem.findMany({ where: { creatorId: c.id, hiddenAt: null }, orderBy: { position: 'asc' }, take: 50, select: PORTFOLIO_SELECT }),
      this.reviews.aggregateForCreator(c.id),
      this.prisma.application.findMany({
        where: { creatorId: c.id, status: 'completed', campaign: { deletedAt: null, brand: { deletedAt: null } } },
        orderBy: { completedAt: 'desc' },
        take: 10,
        select: {
          completedAt: true,
          updatedAt: true,
          campaign: { select: { title: true, brand: { select: { name: true } }, page: { select: { slug: true, status: true, deletedAt: true } } } },
        },
      }),
    ]);
    const badges = [c.badgeTier, c.premium ? 'premium' : null, c.trustBand === 'excellent' ? 'trusted' : null].filter((b): b is string => Boolean(b));
    return {
      id: c.id,
      handle: c.handle.replace(/^@+/, '').toLowerCase(),
      name: c.name,
      avatarUrl: c.avatarUrl ?? null,
      coverUrl: c.coverUrl ?? null,
      bio: c.bio ?? null,
      category: c.categoryKey,
      city: c.city ?? null,
      tier: c.tier,
      verified: c.flags.includes('verified') || c.trustBand === 'excellent',
      badges,
      stats: { followers: Math.max(0, c.followers), engagementRate: Math.max(0, Number(c.engagementRate.toFixed(2))), avgViews: Math.max(0, c.avgViews) },
      socials: socials.map((s) => ({ platform: s.platform, handle: s.username, url: s.profileUrl ?? null, followers: s.followers ?? null })),
      rating: { avg: rating.average, count: rating.count },
      portfolio: portfolio.map(toPortfolioItem),
      recentCollabs: collabs.map((a) => ({
        campaignTitle: a.campaign.title,
        brandName: a.campaign.brand.name,
        brandPageSlug: a.campaign.page && a.campaign.page.status === 'active' && !a.campaign.page.deletedAt ? a.campaign.page.slug : null,
        completedAt: (a.completedAt ?? a.updatedAt).toISOString(),
      })),
      ...(user ? { viewer: { isSelf: user.userId === c.userId } } : {}),
    };
  }

  async reviewsFor(handle: string, query: { cursor?: string; limit: number }) {
    const c = await this.findCreator(handle, { id: true });
    return this.reviews.publicCreatorReviews(c.id, query);
  }

  async share(kind: string, id: string): Promise<{ url: string; title: string; image: string | null }> {
    const base = this.webBase();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (kind === 'creator') {
      const c = isUuid
        ? await this.prisma.creator.findFirst({ where: { AND: [this.creatorVisibleWhere(), { id }] }, select: { handle: true, name: true, avatarUrl: true } })
        : await this.findCreator(id, { handle: true, name: true, avatarUrl: true });
      if (!c) throw AppError.notFound('Creator');
      const h = c.handle.replace(/^@+/, '').toLowerCase();
      return { url: `${base}/c/?handle=${encodeURIComponent(h)}`, title: `${c.name} (@${h}) on Velvet Pitch`, image: c.avatarUrl ?? null };
    }
    if (kind === 'page') {
      const p = await this.prisma.brandPage.findFirst({
        where: { status: 'active', deletedAt: null, ...(this.hideTest ? { isTest: false } : {}), ...(isUuid ? { id } : { slug: id.toLowerCase() }) },
        select: { slug: true, name: true, logoUrl: true },
      });
      if (!p) throw AppError.notFound('Page');
      return { url: `${base}/p/?slug=${encodeURIComponent(p.slug)}`, title: `${p.name} on Velvet Pitch`, image: p.logoUrl ?? null };
    }
    if (kind === 'campaign') {
      if (!isUuid) throw AppError.notFound('Campaign');
      const c = await this.prisma.campaign.findFirst({
        where: { id, status: 'live', deletedAt: null, ...(this.hideTest ? { isTest: false } : {}), brand: { deletedAt: null, terminatedAt: null, status: { not: 'suspended' } } },
        select: { id: true, title: true, coverUrl: true, brand: { select: { name: true } } },
      });
      if (!c) throw AppError.notFound('Campaign');
      return { url: `${base}/campaigns/?id=${c.id}`, title: `${c.title} by ${c.brand.name}`, image: c.coverUrl ?? null };
    }
    if (kind === 'post') {
      if (!isUuid) throw AppError.notFound('Post');
      const p = await this.prisma.socialPost.findFirst({ where: { id, deletedAt: null, hiddenAt: null }, select: { id: true, text: true, media: true, authorType: true, pageId: true, creatorId: true } });
      if (!p) throw AppError.notFound('Post');
      await this.prisma.socialPost.update({ where: { id }, data: { sharesCount: { increment: 1 } } });
      const author = p.authorType === 'page' && p.pageId
        ? await this.prisma.brandPage.findUnique({ where: { id: p.pageId }, select: { name: true, logoUrl: true } }).then((r) => (r ? { name: r.name, image: r.logoUrl } : null))
        : p.creatorId ? await this.prisma.creator.findUnique({ where: { id: p.creatorId }, select: { name: true, avatarUrl: true } }).then((r) => (r ? { name: r.name, image: r.avatarUrl } : null)) : null;
      const media = (p.media as { type: string; url: string }[] | null) ?? [];
      const snippet = p.text.replace(/\s+/g, ' ').trim().slice(0, 80);
      return { url: `${base}/posts/?id=${p.id}`, title: `${author?.name ?? 'Post'} on Velvet Pitch${snippet ? `: ${snippet}` : ''}`, image: media.find((m) => m.type === 'image')?.url ?? author?.image ?? null };
    }
    throw AppError.notFound('Share target');
  }
}
