import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { ActorsService, decodeOffset, encodeOffset, type ActorRef, type NetworkActor } from './actors.service.js';
import type { AuthorKind, HighlightCreateBody, HighlightUpdateBody, NetworkCursor, StoryCreateBody } from './network.schemas.js';

export const STORY_TTL_MS = 24 * 3600 * 1000;
const STRIP_RINGS = 30;

export interface StoryLink {
  type: 'campaign' | 'page';
  id: string;
  label: string;
  slug?: string;
}

export interface StoryDto {
  id: string;
  author: NetworkActor;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  durationMs: number;
  caption: string | null;
  link: StoryLink | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
  seen: boolean;
  viewsCount?: number;
}

export interface StoryRing {
  author: NetworkActor;
  stories: StoryDto[];
  hasUnseen: boolean;
  latestAt: string;
}

export interface HighlightDto {
  id: string;
  title: string;
  coverUrl: string | null;
  stories: StoryDto[];
}

type StoryRow = Prisma.StoryGetPayload<object>;

@Injectable()
export class StoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly actors: ActorsService,
  ) {}

  activeWhere(now = new Date()): Prisma.StoryWhereInput {
    return { deletedAt: null, expiredAt: null, expiresAt: { gt: now }, ...(this.actors.hideTest ? { isTest: false } : {}) };
  }

  private assertWrite(user: AuthUser): void {
    if (user.kind === 'brand_member' && !user.permissions.includes('brand.update')) throw AppError.forbidden('Your brand role cannot publish stories');
  }

  private isAuthor(row: StoryRow, me: ActorRef | null): boolean {
    if (!me) return false;
    return Boolean((me.creatorId && row.creatorId === me.creatorId) || (me.pageId && row.pageId === me.pageId));
  }

  private async ownsStory(user: AuthUser, row: StoryRow): Promise<boolean> {
    if (row.authorUserId === user.userId) return true;
    if (user.kind === 'creator') return Boolean(user.creatorId && row.creatorId === user.creatorId);
    if (user.kind === 'brand_member' && user.brandId && row.pageId) return (await this.actors.brandPages(user.brandId)).includes(row.pageId);
    return false;
  }

  async toDtos(rows: StoryRow[], user: AuthUser | undefined, me: ActorRef | null, ownerView = false): Promise<StoryDto[]> {
    if (!rows.length) return [];
    const authors = await this.actors.resolve(rows.map((r) => ({ creatorId: r.creatorId, pageId: r.pageId })));
    const seen = user
      ? new Set((await this.prisma.storyView.findMany({ where: { viewerUserId: user.userId, storyId: { in: rows.map((r) => r.id) } }, select: { storyId: true } })).map((v) => v.storyId))
      : new Set<string>();
    const campaignIds = rows.filter((r) => r.linkType === 'campaign' && r.linkId).map((r) => r.linkId as string);
    const pageIds = rows.filter((r) => r.linkType === 'page' && r.linkId).map((r) => r.linkId as string);
    const [campaigns, pages] = await Promise.all([
      campaignIds.length ? this.prisma.campaign.findMany({ where: { id: { in: campaignIds }, deletedAt: null }, select: { id: true, title: true } }) : [],
      pageIds.length ? this.prisma.brandPage.findMany({ where: { id: { in: pageIds }, ...this.actors.pageVisibleWhere() }, select: { id: true, name: true, slug: true } }) : [],
    ]);
    const cMap = new Map(campaigns.map((c) => [c.id, c]));
    const pMap = new Map(pages.map((p) => [p.id, p]));
    const now = Date.now();
    const out: StoryDto[] = [];
    for (const r of rows) {
      const author = authors.get(ActorsService.key({ creatorId: r.creatorId, pageId: r.pageId }));
      if (!author) continue;
      let link: StoryLink | null = null;
      if (r.linkType === 'campaign' && r.linkId && cMap.has(r.linkId)) link = { type: 'campaign', id: r.linkId, label: cMap.get(r.linkId)?.title ?? '' };
      if (r.linkType === 'page' && r.linkId && pMap.has(r.linkId)) {
        const p = pMap.get(r.linkId);
        link = { type: 'page', id: r.linkId, label: p?.name ?? '', slug: p?.slug };
      }
      const dto: StoryDto = {
        id: r.id,
        author,
        mediaUrl: r.mediaUrl,
        mediaType: r.mediaType === 'video' ? 'video' : 'image',
        durationMs: r.durationMs,
        caption: r.caption ?? null,
        link,
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        expired: Boolean(r.expiredAt) || r.expiresAt.getTime() <= now,
        seen: seen.has(r.id),
      };
      if (ownerView || this.isAuthor(r, me)) dto.viewsCount = r.viewsCount;
      out.push(dto);
    }
    return out;
  }

  async strip(user: AuthUser | undefined): Promise<{ data: StoryRing[] }> {
    const me = await this.actors.viewerRef(user);
    const rows = await this.prisma.story.findMany({ where: this.activeWhere(), orderBy: { createdAt: 'asc' }, take: 600 });
    const followedCreators = new Set<string>();
    const followedPages = new Set<string>();
    if (me) {
      const fc = await this.prisma.creatorFollow.findMany({ where: me.creatorId ? { followerCreatorId: me.creatorId } : { followerPageId: me.pageId ?? '' }, select: { creatorId: true } });
      fc.forEach((f) => followedCreators.add(f.creatorId));
    }
    if (user) (await this.prisma.pageFollow.findMany({ where: { userId: user.userId }, select: { pageId: true } })).forEach((p) => followedPages.add(p.pageId));
    const dtos = await this.toDtos(rows, user, me);
    const groups = new Map<string, { ring: StoryRing; views: number; rank: number }>();
    const viewsById = new Map(rows.map((r) => [r.id, r.viewsCount]));
    for (const d of dtos) {
      const k = `${d.author.kind}:${d.author.id}`;
      let g = groups.get(k);
      if (!g) {
        const own = (d.author.kind === 'creator' && me?.creatorId === d.author.id) || (d.author.kind === 'page' && me?.pageId === d.author.id);
        const followed = d.author.kind === 'creator' ? followedCreators.has(d.author.id) : followedPages.has(d.author.id);
        g = { ring: { author: d.author, stories: [], hasUnseen: false, latestAt: d.createdAt }, views: 0, rank: own ? 0 : followed ? 1 : 2 };
        groups.set(k, g);
      }
      g.ring.stories.push(d);
      g.views += viewsById.get(d.id) ?? 0;
      if (!d.seen) g.ring.hasUnseen = true;
      if (d.createdAt > g.ring.latestAt) g.ring.latestAt = d.createdAt;
    }
    const sorted = [...groups.values()].sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.ring.hasUnseen !== b.ring.hasUnseen) return a.ring.hasUnseen ? -1 : 1;
      if (a.rank === 2 && a.views !== b.views) return b.views - a.views;
      return b.ring.latestAt.localeCompare(a.ring.latestAt);
    });
    return { data: sorted.slice(0, STRIP_RINGS).map((g) => g.ring) };
  }

  private async authorRef(kind: AuthorKind, key: string): Promise<ActorRef> {
    if (kind === 'creator') return { creatorId: (await this.actors.creatorByHandle(key)).id };
    return { pageId: (await this.actors.pageBySlug(key)).id };
  }

  async byAuthor(user: AuthUser | undefined, kind: AuthorKind, key: string): Promise<{ data: StoryDto[] }> {
    const ref = await this.authorRef(kind, key);
    const rows = await this.prisma.story.findMany({ where: { ...this.activeWhere(), ...(ref.creatorId ? { creatorId: ref.creatorId } : { pageId: ref.pageId }) }, orderBy: { createdAt: 'asc' } });
    return { data: await this.toDtos(rows, user, await this.actors.viewerRef(user)) };
  }

  async mine(user: AuthUser, pageId?: string): Promise<{ data: StoryDto[] }> {
    const ref = await this.actors.requireActor(user, pageId);
    const rows = await this.prisma.story.findMany({
      where: { deletedAt: null, createdAt: { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) }, ...(ref.creatorId ? { creatorId: ref.creatorId } : { pageId: ref.pageId }) },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { data: await this.toDtos(rows, user, ref, true) };
  }

  async create(user: AuthUser, body: StoryCreateBody): Promise<StoryDto> {
    this.assertWrite(user);
    const ref = await this.actors.requireActor(user, body.pageId);
    const upload = await this.prisma.upload.findUnique({ where: { key: body.mediaKey } });
    if (!upload || upload.userId !== user.userId || upload.purpose !== 'story' || upload.bucket !== 'public') {
      throw new AppError('INVALID_UPLOAD', 'Upload key is invalid for this purpose', 422, { purpose: 'story' });
    }
    if (upload.status === 'rejected' || upload.status === 'deleted') throw new AppError('INVALID_UPLOAD', 'Upload is no longer available', 422);
    const isVideo = upload.contentType.startsWith('video/');
    if (isVideo !== (body.mediaType === 'video')) throw new AppError('INVALID_UPLOAD', 'Media type does not match the upload', 422);
    if (body.link?.type === 'campaign') {
      const c = await this.prisma.campaign.findFirst({ where: { id: body.link.id, deletedAt: null, status: 'live' }, select: { id: true } });
      if (!c) throw AppError.notFound('Campaign');
    }
    if (body.link?.type === 'page') {
      const p = await this.prisma.brandPage.findFirst({ where: { id: body.link.id, ...this.actors.pageVisibleWhere() }, select: { id: true } });
      if (!p) throw AppError.notFound('Page');
    }
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const story = await tx.story.create({
        data: {
          creatorId: ref.creatorId ?? null,
          pageId: ref.pageId ?? null,
          authorUserId: user.userId,
          mediaUrl: this.storage.publicUrl(body.mediaKey),
          mediaKey: body.mediaKey,
          mediaType: body.mediaType,
          durationMs: body.durationMs ?? (isVideo ? 15000 : 5000),
          caption: body.caption || null,
          linkType: body.link?.type ?? null,
          linkId: body.link?.id ?? null,
          expiresAt: new Date(now.getTime() + STORY_TTL_MS),
        },
      });
      await tx.upload.update({ where: { id: upload.id }, data: { status: 'attached', entityType: 'story', entityId: story.id, attachedAt: now } });
      return story;
    });
    const [dto] = await this.toDtos([row], user, ref, true);
    if (!dto) throw AppError.notFound('Story');
    return dto;
  }

  private async ownedStory(user: AuthUser, id: string): Promise<StoryRow> {
    const row = await this.prisma.story.findFirst({ where: { id, deletedAt: null } });
    if (!row || !(await this.ownsStory(user, row))) throw AppError.notFound('Story');
    return row;
  }

  async remove(user: AuthUser, id: string): Promise<{ deleted: true }> {
    await this.ownedStory(user, id);
    await this.prisma.story.update({ where: { id }, data: { deletedAt: new Date() } });
    return { deleted: true };
  }

  async view(user: AuthUser, id: string): Promise<{ seen: true }> {
    const row = await this.prisma.story.findFirst({ where: { id, deletedAt: null }, select: { id: true, authorUserId: true } });
    if (!row) throw AppError.notFound('Story');
    if (row.authorUserId === user.userId) return { seen: true };
    const created = await this.prisma.storyView.createMany({ data: [{ storyId: id, viewerUserId: user.userId }], skipDuplicates: true });
    if (created.count) await this.prisma.story.update({ where: { id }, data: { viewsCount: { increment: 1 } } });
    return { seen: true };
  }

  async viewers(user: AuthUser, id: string, q: NetworkCursor) {
    const row = await this.ownedStory(user, id);
    const skip = decodeOffset(q.cursor);
    const views = await this.prisma.storyView.findMany({ where: { storyId: id }, orderBy: { viewedAt: 'desc' }, skip, take: q.limit + 1, select: { viewerUserId: true } });
    const more = views.length > q.limit;
    const ids = views.slice(0, q.limit).map((v) => v.viewerUserId);
    const map = await this.actors.userActors(ids);
    const data = ids.map((u) => map.get(u)).filter((a): a is NetworkActor => Boolean(a));
    return { count: row.viewsCount, data, meta: { nextCursor: more ? encodeOffset(skip + q.limit) : null, limit: q.limit } };
  }

  async highlights(user: AuthUser | undefined, kind: AuthorKind, key: string): Promise<{ data: HighlightDto[] }> {
    const ref = await this.authorRef(kind, key);
    const rows = await this.prisma.storyHighlight.findMany({
      where: ref.creatorId ? { creatorId: ref.creatorId } : { pageId: ref.pageId },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      include: { items: { orderBy: { position: 'asc' }, include: { story: true } } },
    });
    return { data: await this.toHighlights(rows, user) };
  }

  private async toHighlights(
    rows: Array<Prisma.StoryHighlightGetPayload<{ include: { items: { include: { story: true } } } }>>,
    user: AuthUser | undefined,
  ): Promise<HighlightDto[]> {
    const me = await this.actors.viewerRef(user);
    const stories = rows.flatMap((h) => h.items.map((i) => i.story)).filter((s) => !s.deletedAt);
    const dtos = new Map((await this.toDtos(stories, user, me)).map((d) => [d.id, d]));
    return rows
      .map((h) => {
        const list = h.items.map((i) => dtos.get(i.storyId)).filter((d): d is StoryDto => Boolean(d));
        return { id: h.id, title: h.title, coverUrl: h.coverUrl ?? list[0]?.mediaUrl ?? null, stories: list };
      })
      .filter((h) => h.stories.length > 0);
  }

  private async ownStoryIds(ref: ActorRef, ids: string[]): Promise<StoryRow[]> {
    const rows = await this.prisma.story.findMany({ where: { id: { in: ids }, deletedAt: null, ...(ref.creatorId ? { creatorId: ref.creatorId } : { pageId: ref.pageId }) } });
    if (rows.length !== new Set(ids).size) throw new AppError('INVALID_STORIES', 'Some stories are not yours', 422);
    const byId = new Map(rows.map((r) => [r.id, r]));
    return [...new Set(ids)].map((i) => byId.get(i) as StoryRow);
  }

  private async highlightOne(id: string, user: AuthUser): Promise<HighlightDto> {
    const row = await this.prisma.storyHighlight.findUniqueOrThrow({ where: { id }, include: { items: { orderBy: { position: 'asc' }, include: { story: true } } } });
    const [dto] = await this.toHighlights([row], user);
    return dto ?? { id: row.id, title: row.title, coverUrl: row.coverUrl ?? null, stories: [] };
  }

  async createHighlight(user: AuthUser, body: HighlightCreateBody): Promise<HighlightDto> {
    this.assertWrite(user);
    const ref = await this.actors.requireActor(user, body.pageId);
    const stories = await this.ownStoryIds(ref, body.storyIds);
    const count = await this.prisma.storyHighlight.count({ where: ref.creatorId ? { creatorId: ref.creatorId } : { pageId: ref.pageId } });
    if (count >= 30) throw new AppError('HIGHLIGHT_LIMIT', 'You can have up to 30 highlights', 409);
    const h = await this.prisma.storyHighlight.create({
      data: {
        creatorId: ref.creatorId ?? null,
        pageId: ref.pageId ?? null,
        title: body.title,
        coverUrl: stories.find((s) => s.mediaType === 'image')?.mediaUrl ?? null,
        position: count,
        items: { create: stories.map((s, i) => ({ storyId: s.id, position: i })) },
      },
    });
    return this.highlightOne(h.id, user);
  }

  private async ownedHighlight(user: AuthUser, id: string): Promise<ActorRef> {
    this.assertWrite(user);
    const h = await this.prisma.storyHighlight.findUnique({ where: { id }, select: { creatorId: true, pageId: true } });
    if (!h) throw AppError.notFound('Highlight');
    if (h.creatorId && user.creatorId === h.creatorId) return { creatorId: h.creatorId };
    if (h.pageId && user.brandId && (await this.actors.brandPages(user.brandId)).includes(h.pageId)) return { pageId: h.pageId };
    throw AppError.notFound('Highlight');
  }

  async updateHighlight(user: AuthUser, id: string, body: HighlightUpdateBody): Promise<HighlightDto> {
    const ref = await this.ownedHighlight(user, id);
    const stories = body.storyIds ? await this.ownStoryIds(ref, body.storyIds) : null;
    await this.prisma.$transaction(async (tx) => {
      if (body.title) await tx.storyHighlight.update({ where: { id }, data: { title: body.title } });
      if (stories) {
        await tx.storyHighlightItem.deleteMany({ where: { highlightId: id } });
        await tx.storyHighlightItem.createMany({ data: stories.map((s, i) => ({ highlightId: id, storyId: s.id, position: i })) });
        await tx.storyHighlight.update({ where: { id }, data: { coverUrl: stories.find((s) => s.mediaType === 'image')?.mediaUrl ?? null } });
      }
    });
    return this.highlightOne(id, user);
  }

  async deleteHighlight(user: AuthUser, id: string): Promise<{ deleted: true }> {
    await this.ownedHighlight(user, id);
    await this.prisma.storyHighlight.delete({ where: { id } });
    return { deleted: true };
  }

  async expire(now = new Date()): Promise<{ expired: number }> {
    const r = await this.prisma.story.updateMany({ where: { expiredAt: null, expiresAt: { lte: now } }, data: { expiredAt: now } });
    return { expired: r.count };
  }
}
