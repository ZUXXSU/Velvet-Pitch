import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ActorsService, CREATOR_ACTOR_SELECT, PAGE_ACTOR_SELECT, creatorActor, pageActor, type NetworkActor } from './actors.service.js';
import type { TrendingQuery } from './network.schemas.js';

const WEEK_MS = 7 * 24 * 3600 * 1000;

export type TrendingCreator = NetworkActor & { rank: number; score: number; followers: number; newFollowers: number };
export type TrendingBrand = NetworkActor & { rank: number; score: number; followersCount: number; newFollowers: number };
export interface TrendingHashtag {
  tag: string;
  rank: number;
  posts: number;
}

export function weekStartIst(now = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  const day = (ist.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - day));
}

const round = (n: number) => Math.round(n * 100) / 100;

@Injectable()
export class TrendingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorsService,
  ) {}

  async creators(limit: number, extra: Prisma.CreatorWhereInput = {}): Promise<TrendingCreator[]> {
    const since = new Date(Date.now() - WEEK_MS);
    const recent = await this.prisma.creatorFollow.groupBy({ by: ['creatorId'], where: { createdAt: { gte: since } }, _count: { _all: true }, orderBy: { _count: { creatorId: 'desc' } }, take: 200 });
    const views = await this.prisma.story.groupBy({ by: ['creatorId'], where: { createdAt: { gte: since }, creatorId: { not: null } }, _sum: { viewsCount: true } });
    const nf = new Map(recent.map((r) => [r.creatorId, r._count._all]));
    const sv = new Map(views.map((v) => [v.creatorId as string, v._sum.viewsCount ?? 0]));
    const rows = await this.prisma.creator.findMany({
      where: { AND: [this.actors.creatorVisibleWhere(), extra, { OR: [{ id: { in: [...nf.keys(), ...sv.keys()] } }, { followers: { gt: 0 } }] }] },
      select: { ...CREATOR_ACTOR_SELECT, engagementRate: true },
      orderBy: { followers: 'desc' },
      take: 300,
    });
    return rows
      .map((c) => {
        const n = nf.get(c.id) ?? 0;
        return { c, n, s: n * 5 + (sv.get(c.id) ?? 0) * 0.5 + Math.log10(c.followers + 10) + Math.min(c.engagementRate, 20) * 0.1 };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map((x, i) => ({ ...creatorActor(x.c), rank: i + 1, score: round(x.s), followers: x.c.followers, newFollowers: x.n }));
  }

  async brands(limit: number): Promise<TrendingBrand[]> {
    const since = new Date(Date.now() - WEEK_MS);
    const [follows, views, launches] = await Promise.all([
      this.prisma.pageFollow.groupBy({ by: ['pageId'], where: { createdAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.brandPageViewDaily.groupBy({ by: ['pageId'], where: { date: { gte: since } }, _sum: { views: true } }),
      this.prisma.campaign.groupBy({ by: ['pageId'], where: { publishedAt: { gte: since }, pageId: { not: null }, deletedAt: null }, _count: { _all: true } }),
    ]);
    const nf = new Map(follows.map((r) => [r.pageId, r._count._all]));
    const pv = new Map(views.map((r) => [r.pageId, r._sum.views ?? 0]));
    const cl = new Map(launches.map((r) => [r.pageId as string, r._count._all]));
    const rows = await this.prisma.brandPage.findMany({ where: this.actors.pageVisibleWhere(), select: PAGE_ACTOR_SELECT, orderBy: { followersCount: 'desc' }, take: 300 });
    return rows
      .map((p) => {
        const n = nf.get(p.id) ?? 0;
        return { p, n, s: n * 5 + (pv.get(p.id) ?? 0) * 0.2 + (cl.get(p.id) ?? 0) * 8 + Math.log10(p.followersCount + 10) + (p.verified ? 0.5 : 0) };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map((x, i) => ({ ...pageActor(x.p), rank: i + 1, score: round(x.s), followersCount: x.p.followersCount, newFollowers: x.n }));
  }

  async hashtags(limit: number): Promise<TrendingHashtag[]> {
    for (const days of [7, 30, 3650]) {
      const since = new Date(Date.now() - days * 24 * 3600 * 1000);
      const rows = await this.prisma.mediaHashtag.groupBy({
        by: ['tag'],
        where: { mediaPost: { postedAt: { gte: since } } },
        _count: { _all: true },
        orderBy: { _count: { tag: 'desc' } },
        take: limit,
      });
      if (rows.length) return rows.map((r, i) => ({ tag: r.tag.replace(/^#/, ''), rank: i + 1, posts: r._count._all }));
    }
    return [];
  }

  private async snapshot<T>(kind: string, limit: number): Promise<T[] | null> {
    const rows = await this.prisma.trendingSnapshot.findMany({ where: { weekStart: weekStartIst(), kind }, orderBy: { rank: 'asc' }, take: limit });
    return rows.length ? rows.map((r) => r.meta as unknown as T) : null;
  }

  async trending(q: TrendingQuery) {
    const want = (k: string) => q.kind === 'all' || q.kind === k;
    const [creators, brands, hashtags] = await Promise.all([
      want('creators') ? this.snapshot<TrendingCreator>('creator', q.limit).then((s) => s ?? this.creators(q.limit)) : [],
      want('brands') ? this.snapshot<TrendingBrand>('brand', q.limit).then((s) => s ?? this.brands(q.limit)) : [],
      want('hashtags') ? this.snapshot<TrendingHashtag>('hashtag', q.limit).then((s) => s ?? this.hashtags(q.limit)) : [],
    ]);
    return { weekStart: weekStartIst().toISOString().slice(0, 10), creators, brands, hashtags };
  }

  async cities(): Promise<{ data: Array<{ city: string; creators: number }> }> {
    const rows = await this.prisma.creator.groupBy({
      by: ['city'],
      where: { AND: [this.actors.creatorVisibleWhere(), { city: { not: null } }] },
      _count: { _all: true },
      orderBy: { _count: { city: 'desc' } },
      take: 20,
    });
    return { data: rows.filter((r) => r.city).map((r) => ({ city: r.city as string, creators: r._count._all })) };
  }

  async city(city: string, limit: number): Promise<{ city: string; data: TrendingCreator[] }> {
    const c = city.trim().slice(0, 80);
    return { city: c, data: c ? await this.creators(limit, { city: { equals: c, mode: 'insensitive' } }) : [] };
  }

  async snapshotWeek(): Promise<{ weekStart: string; rows: number }> {
    const weekStart = weekStartIst();
    const [creators, brands, hashtags] = await Promise.all([this.creators(50), this.brands(50), this.hashtags(50)]);
    const data = [
      ...creators.map((c) => ({ kind: 'creator', refKey: c.id, rank: c.rank, score: c.score, meta: c })),
      ...brands.map((b) => ({ kind: 'brand', refKey: b.id, rank: b.rank, score: b.score, meta: b })),
      ...hashtags.map((h) => ({ kind: 'hashtag', refKey: h.tag, rank: h.rank, score: h.posts, meta: h })),
    ];
    await this.prisma.$transaction([
      this.prisma.trendingSnapshot.deleteMany({ where: { weekStart } }),
      this.prisma.trendingSnapshot.createMany({ data: data.map((d) => ({ ...d, weekStart, meta: d.meta as unknown as Prisma.InputJsonValue })) }),
    ]);
    return { weekStart: weekStart.toISOString().slice(0, 10), rows: data.length };
  }
}
