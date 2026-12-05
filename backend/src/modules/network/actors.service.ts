import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ConfigService } from '../../config/config.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';

export interface NetworkActor {
  kind: 'creator' | 'page';
  id: string;
  handle?: string;
  slug?: string;
  name: string;
  avatarUrl: string | null;
  verified: boolean;
  category?: string;
  city?: string | null;
}

export interface ActorRef {
  creatorId?: string | null;
  pageId?: string | null;
}

export const CREATOR_ACTOR_SELECT = {
  id: true,
  handle: true,
  name: true,
  avatarUrl: true,
  categoryKey: true,
  city: true,
  flags: true,
  trustBand: true,
  followers: true,
} satisfies Prisma.CreatorSelect;

export const PAGE_ACTOR_SELECT = {
  id: true,
  slug: true,
  name: true,
  logoUrl: true,
  categoryKey: true,
  verified: true,
  followersCount: true,
} satisfies Prisma.BrandPageSelect;

export type CreatorActorRow = Prisma.CreatorGetPayload<{ select: typeof CREATOR_ACTOR_SELECT }>;
export type PageActorRow = Prisma.BrandPageGetPayload<{ select: typeof PAGE_ACTOR_SELECT }>;

export function cleanHandle(handle: string): string {
  return handle.trim().replace(/^@/, '').toLowerCase();
}

export function creatorActor(c: CreatorActorRow): NetworkActor {
  return {
    kind: 'creator',
    id: c.id,
    handle: cleanHandle(c.handle),
    name: c.name,
    avatarUrl: c.avatarUrl ?? null,
    verified: c.flags.includes('verified') || c.trustBand === 'excellent',
    category: c.categoryKey,
    city: c.city ?? null,
  };
}

export function pageActor(p: PageActorRow): NetworkActor {
  return { kind: 'page', id: p.id, slug: p.slug, name: p.name, avatarUrl: p.logoUrl ?? null, verified: p.verified, category: p.categoryKey };
}

export function encodeOffset(n: number): string {
  return Buffer.from(String(n)).toString('base64url');
}

export function decodeOffset(cursor: string | undefined): number {
  if (!cursor) return 0;
  const n = Number(Buffer.from(cursor, 'base64url').toString());
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

@Injectable()
export class ActorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  get hideTest(): boolean {
    return this.config.get('HIDE_TEST_DATA');
  }

  creatorVisibleWhere(): Prisma.CreatorWhereInput {
    return {
      status: 'active',
      deletedAt: null,
      terminatedAt: null,
      NOT: { flags: { hasSome: ['hidden', 'private', 'suspended'] } },
      user: { deletedAt: null },
      ...(this.hideTest ? { isTest: false } : {}),
    };
  }

  pageVisibleWhere(): Prisma.BrandPageWhereInput {
    return { status: 'active', deletedAt: null, ...(this.hideTest ? { isTest: false } : {}) };
  }

  async creatorByHandle(handle: string): Promise<CreatorActorRow & { userId: string }> {
    const h = cleanHandle(handle);
    if (!h || h.length > 60) throw AppError.notFound('Creator');
    const c = await this.prisma.creator.findFirst({
      where: { AND: [this.creatorVisibleWhere(), { OR: [{ handle: { equals: h, mode: 'insensitive' } }, { handle: { equals: `@${h}`, mode: 'insensitive' } }] }] },
      select: { ...CREATOR_ACTOR_SELECT, userId: true },
    });
    if (!c) throw AppError.notFound('Creator');
    return c;
  }

  async pageBySlug(slug: string): Promise<PageActorRow> {
    const s = slug.trim().toLowerCase();
    if (!s || s.length > 60) throw AppError.notFound('Page');
    const p = await this.prisma.brandPage.findFirst({ where: { slug: s, ...this.pageVisibleWhere() }, select: PAGE_ACTOR_SELECT });
    if (!p) throw AppError.notFound('Page');
    return p;
  }

  async brandPages(brandId: string): Promise<string[]> {
    const rows = await this.prisma.brandPageAccount.findMany({
      where: { brandId, page: { deletedAt: null } },
      orderBy: [{ addedAt: 'asc' }],
      select: { pageId: true, role: true },
    });
    return [...rows.filter((r) => r.role === 'owner'), ...rows.filter((r) => r.role !== 'owner')].map((r) => r.pageId);
  }

  async viewerRef(user: AuthUser | undefined): Promise<ActorRef | null> {
    if (!user) return null;
    if (user.kind === 'creator' && user.creatorId) return { creatorId: user.creatorId };
    if (user.kind === 'brand_member' && user.brandId) {
      const pages = await this.brandPages(user.brandId);
      return pages[0] ? { pageId: pages[0] } : null;
    }
    return null;
  }

  async requireActor(user: AuthUser, pageId?: string): Promise<ActorRef> {
    if (user.kind === 'creator' && user.creatorId) {
      if (pageId) throw AppError.forbidden('Creators cannot act as a page');
      return { creatorId: user.creatorId };
    }
    if (user.kind === 'brand_member' && user.brandId) {
      const pages = await this.brandPages(user.brandId);
      if (pageId) {
        if (!pages.includes(pageId)) throw AppError.forbidden('Your brand does not manage this page');
        return { pageId };
      }
      if (!pages[0]) throw new AppError('NO_PAGE', 'Create a brand page first', 409);
      return { pageId: pages[0] };
    }
    throw AppError.forbidden('Only creators and brands can do this');
  }

  async resolve(refs: ActorRef[]): Promise<Map<string, NetworkActor>> {
    const cIds = [...new Set(refs.map((r) => r.creatorId).filter((x): x is string => Boolean(x)))];
    const pIds = [...new Set(refs.map((r) => r.pageId).filter((x): x is string => Boolean(x)))];
    const [cs, ps] = await Promise.all([
      cIds.length ? this.prisma.creator.findMany({ where: { id: { in: cIds }, ...this.creatorVisibleWhere() }, select: CREATOR_ACTOR_SELECT }) : [],
      pIds.length ? this.prisma.brandPage.findMany({ where: { id: { in: pIds }, ...this.pageVisibleWhere() }, select: PAGE_ACTOR_SELECT }) : [],
    ]);
    const map = new Map<string, NetworkActor>();
    for (const c of cs) map.set(`c:${c.id}`, creatorActor(c));
    for (const p of ps) map.set(`p:${p.id}`, pageActor(p));
    return map;
  }

  static key(ref: ActorRef): string {
    return ref.creatorId ? `c:${ref.creatorId}` : `p:${ref.pageId ?? ''}`;
  }

  async userActors(userIds: string[]): Promise<Map<string, NetworkActor>> {
    const out = new Map<string, NetworkActor>();
    if (!userIds.length) return out;
    const creators = await this.prisma.creator.findMany({ where: { userId: { in: userIds }, ...this.creatorVisibleWhere() }, select: { ...CREATOR_ACTOR_SELECT, userId: true } });
    for (const c of creators) out.set(c.userId, creatorActor(c));
    const rest = userIds.filter((u) => !out.has(u));
    if (rest.length) {
      const members = await this.prisma.brandMember.findMany({ where: { userId: { in: rest }, removedAt: null }, select: { userId: true, brandId: true } });
      for (const m of members) {
        if (out.has(m.userId)) continue;
        const pages = await this.brandPages(m.brandId);
        if (!pages[0]) continue;
        const p = await this.prisma.brandPage.findFirst({ where: { id: pages[0], ...this.pageVisibleWhere() }, select: PAGE_ACTOR_SELECT });
        if (p) out.set(m.userId, pageActor(p));
      }
    }
    return out;
  }
}
