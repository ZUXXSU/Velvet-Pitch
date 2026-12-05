import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { NotificationService } from '../core/notifications/notification.service.js';
import {
  ActorsService,
  CREATOR_ACTOR_SELECT,
  PAGE_ACTOR_SELECT,
  creatorActor,
  decodeOffset,
  encodeOffset,
  pageActor,
  type ActorRef,
  type NetworkActor,
} from './actors.service.js';
import type { NetworkCursor } from './network.schemas.js';

export interface CreatorNetwork {
  followersCount: number;
  followingCount: number;
  following: boolean;
  isSelf: boolean;
  canFollow: boolean;
}

@Injectable()
export class NetworkService {
  private readonly logger = new Logger(NetworkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorsService,
    private readonly notifications: NotificationService,
  ) {}

  private followerWhere(ref: ActorRef) {
    return ref.creatorId ? { followerCreatorId: ref.creatorId } : { followerPageId: ref.pageId ?? '' };
  }

  private followersCount(creatorId: string): Promise<number> {
    return this.prisma.creatorFollow.count({ where: { creatorId } });
  }

  async follow(user: AuthUser, handle: string): Promise<{ following: true; followersCount: number }> {
    const target = await this.actors.creatorByHandle(handle);
    const me = await this.actors.requireActor(user);
    if (me.creatorId === target.id) throw new AppError('CANNOT_FOLLOW_SELF', 'You cannot follow yourself', 409);
    const created = await this.prisma.creatorFollow.createMany({
      data: [{ creatorId: target.id, followerUserId: user.userId, followerCreatorId: me.creatorId ?? null, followerPageId: me.pageId ?? null }],
      skipDuplicates: true,
    });
    if (created.count) await this.notifyFollow(target.userId, me);
    return { following: true, followersCount: await this.followersCount(target.id) };
  }

  private async notifyFollow(userId: string, me: ActorRef): Promise<void> {
    try {
      const actor = (await this.actors.resolve([me])).get(ActorsService.key(me));
      if (!actor) return;
      const link = actor.kind === 'creator' ? `/c/?handle=${actor.handle ?? ''}` : `/p/?slug=${actor.slug ?? ''}`;
      await this.notifications.notify(userId, {
        type: 'system',
        title: 'New follower',
        body: `${actor.name} started following you`,
        deepLink: link,
        data: { kind: 'new_follower', actorKind: actor.kind, actorId: actor.id },
      });
    } catch (error) {
      this.logger.warn(`follow notify failed: ${String(error)}`);
    }
  }

  async unfollow(user: AuthUser, handle: string): Promise<{ following: false; followersCount: number }> {
    const target = await this.actors.creatorByHandle(handle);
    const me = await this.actors.requireActor(user);
    await this.prisma.creatorFollow.deleteMany({ where: { creatorId: target.id, ...this.followerWhere(me) } });
    return { following: false, followersCount: await this.followersCount(target.id) };
  }

  async network(user: AuthUser | undefined, handle: string): Promise<CreatorNetwork> {
    const target = await this.actors.creatorByHandle(handle);
    const me = await this.actors.viewerRef(user);
    const [followersCount, creatorsFollowed, pagesFollowed, mine] = await Promise.all([
      this.followersCount(target.id),
      this.prisma.creatorFollow.count({ where: { followerCreatorId: target.id } }),
      this.prisma.pageFollow.count({ where: { userId: target.userId } }),
      me ? this.prisma.creatorFollow.findFirst({ where: { creatorId: target.id, ...this.followerWhere(me) }, select: { id: true } }) : null,
    ]);
    const isSelf = me?.creatorId === target.id;
    return { followersCount, followingCount: creatorsFollowed + pagesFollowed, following: Boolean(mine), isSelf, canFollow: Boolean(me) && !isSelf };
  }

  async followers(handle: string, q: NetworkCursor) {
    const target = await this.actors.creatorByHandle(handle);
    const skip = decodeOffset(q.cursor);
    const rows = await this.prisma.creatorFollow.findMany({
      where: { creatorId: target.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take: q.limit + 1,
      select: { followerCreatorId: true, followerPageId: true },
    });
    const more = rows.length > q.limit;
    const page = rows.slice(0, q.limit).map((r) => ({ creatorId: r.followerCreatorId, pageId: r.followerPageId }));
    const map = await this.actors.resolve(page);
    const data = page.map((r) => map.get(ActorsService.key(r))).filter((a): a is NetworkActor => Boolean(a));
    return { data, meta: { nextCursor: more ? encodeOffset(skip + q.limit) : null, limit: q.limit } };
  }

  async following(handle: string, q: NetworkCursor) {
    const target = await this.actors.creatorByHandle(handle);
    const skip = decodeOffset(q.cursor);
    const [cs, ps] = await Promise.all([
      this.prisma.creatorFollow.findMany({ where: { followerCreatorId: target.id }, select: { creatorId: true, createdAt: true } }),
      this.prisma.pageFollow.findMany({ where: { userId: target.userId }, select: { pageId: true, createdAt: true } }),
    ]);
    const all: Array<ActorRef & { at: number }> = [
      ...cs.map((c) => ({ creatorId: c.creatorId, at: c.createdAt.getTime() })),
      ...ps.map((p) => ({ pageId: p.pageId, at: p.createdAt.getTime() })),
    ].sort((a, b) => b.at - a.at);
    const slice = all.slice(skip, skip + q.limit);
    const map = await this.actors.resolve(slice);
    const data = slice.map((r) => map.get(ActorsService.key(r))).filter((a): a is NetworkActor => Boolean(a));
    return { data, meta: { nextCursor: all.length > skip + q.limit ? encodeOffset(skip + q.limit) : null, limit: q.limit } };
  }

  private async excludedFor(user: AuthUser | undefined): Promise<{ creators: Set<string>; pages: Set<string> }> {
    const creators = new Set<string>();
    const pages = new Set<string>();
    const me = await this.actors.viewerRef(user);
    if (me?.creatorId) creators.add(me.creatorId);
    if (me) {
      const fs = await this.prisma.creatorFollow.findMany({ where: this.followerWhere(me), select: { creatorId: true } });
      fs.forEach((f) => creators.add(f.creatorId));
    }
    if (user) {
      const pf = await this.prisma.pageFollow.findMany({ where: { userId: user.userId }, select: { pageId: true } });
      pf.forEach((p) => pages.add(p.pageId));
    }
    if (user?.kind === 'brand_member' && user.brandId) (await this.actors.brandPages(user.brandId)).forEach((p) => pages.add(p));
    return { creators, pages };
  }

  async similarCreators(user: AuthUser | undefined, handle: string, limit: number): Promise<{ data: NetworkActor[] }> {
    const target = await this.actors.creatorByHandle(handle);
    const ex = await this.excludedFor(user);
    ex.creators.add(target.id);
    const followers = await this.prisma.creatorFollow.findMany({ where: { creatorId: target.id }, select: { followerUserId: true }, take: 500 });
    const overlap = followers.length
      ? await this.prisma.creatorFollow.groupBy({
          by: ['creatorId'],
          where: { followerUserId: { in: followers.map((f) => f.followerUserId) }, creatorId: { notIn: [...ex.creators] } },
          _count: { _all: true },
          orderBy: { _count: { creatorId: 'desc' } },
          take: 50,
        })
      : [];
    const candidates = await this.prisma.creator.findMany({
      where: {
        AND: [
          this.actors.creatorVisibleWhere(),
          { id: { notIn: [...ex.creators] } },
          { OR: [{ categoryKey: target.categoryKey }, ...(target.city ? [{ city: { equals: target.city, mode: 'insensitive' as const } }] : []), { id: { in: overlap.map((o) => o.creatorId) } }] },
        ],
      },
      select: CREATOR_ACTOR_SELECT,
      orderBy: { followers: 'desc' },
      take: 120,
    });
    const shared = new Map(overlap.map((o) => [o.creatorId, o._count._all]));
    const city = target.city?.toLowerCase();
    const scored = candidates
      .map((c) => ({ c, s: (c.categoryKey === target.categoryKey ? 3 : 0) + (city && c.city?.toLowerCase() === city ? 2 : 0) + (shared.get(c.id) ?? 0) * 1.5 + Math.log10(c.followers + 10) * 0.2 }))
      .sort((a, b) => b.s - a.s)
      .slice(0, limit);
    return { data: scored.map((x) => creatorActor(x.c)) };
  }

  async similarPages(user: AuthUser | undefined, slug: string, limit: number): Promise<{ data: NetworkActor[] }> {
    const target = await this.actors.pageBySlug(slug);
    const ex = await this.excludedFor(user);
    ex.pages.add(target.id);
    const fans = await this.prisma.pageFollow.findMany({ where: { pageId: target.id }, select: { userId: true }, take: 500 });
    const overlap = fans.length
      ? await this.prisma.pageFollow.groupBy({
          by: ['pageId'],
          where: { userId: { in: fans.map((f) => f.userId) }, pageId: { notIn: [...ex.pages] } },
          _count: { _all: true },
          orderBy: { _count: { pageId: 'desc' } },
          take: 50,
        })
      : [];
    const candidates = await this.prisma.brandPage.findMany({
      where: { ...this.actors.pageVisibleWhere(), id: { notIn: [...ex.pages] }, OR: [{ categoryKey: target.categoryKey }, { id: { in: overlap.map((o) => o.pageId) } }] },
      select: PAGE_ACTOR_SELECT,
      orderBy: { followersCount: 'desc' },
      take: 100,
    });
    const shared = new Map(overlap.map((o) => [o.pageId, o._count._all]));
    const scored = candidates
      .map((p) => ({ p, s: (p.categoryKey === target.categoryKey ? 3 : 0) + (shared.get(p.id) ?? 0) * 1.5 + Math.log10(p.followersCount + 10) * 0.2 + (p.verified ? 0.3 : 0) }))
      .sort((a, b) => b.s - a.s)
      .slice(0, limit);
    return { data: scored.map((x) => pageActor(x.p)) };
  }

  async suggestions(user: AuthUser, limit: number): Promise<{ creators: NetworkActor[]; pages: NetworkActor[] }> {
    const ex = await this.excludedFor(user);
    let categoryKey: string | null = null;
    let city: string | null = null;
    if (user.creatorId) {
      const me = await this.prisma.creator.findUnique({ where: { id: user.creatorId }, select: { categoryKey: true, city: true } });
      categoryKey = me?.categoryKey ?? null;
      city = me?.city ?? null;
    } else if (user.brandId) {
      const pages = await this.actors.brandPages(user.brandId);
      const p = pages[0] ? await this.prisma.brandPage.findUnique({ where: { id: pages[0] }, select: { categoryKey: true } }) : null;
      categoryKey = p?.categoryKey ?? null;
    }
    const [creators, pages] = await Promise.all([
      this.prisma.creator.findMany({ where: { AND: [this.actors.creatorVisibleWhere(), { id: { notIn: [...ex.creators] } }] }, select: CREATOR_ACTOR_SELECT, orderBy: { followers: 'desc' }, take: 150 }),
      this.prisma.brandPage.findMany({ where: { ...this.actors.pageVisibleWhere(), id: { notIn: [...ex.pages] } }, select: PAGE_ACTOR_SELECT, orderBy: { followersCount: 'desc' }, take: 100 }),
    ]);
    const c2 = creators
      .map((c) => ({ c, s: (c.categoryKey === categoryKey ? 3 : 0) + (city && c.city?.toLowerCase() === city.toLowerCase() ? 2 : 0) + Math.log10(c.followers + 10) * 0.3 }))
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map((x) => creatorActor(x.c));
    const p2 = pages
      .map((p) => ({ p, s: (p.categoryKey === categoryKey ? 3 : 0) + Math.log10(p.followersCount + 10) * 0.3 + (p.verified ? 0.5 : 0) }))
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map((x) => pageActor(x.p));
    return { creators: c2, pages: p2 };
  }
}
