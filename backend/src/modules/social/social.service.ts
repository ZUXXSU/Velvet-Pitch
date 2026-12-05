import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, type PrismaTx } from '../../infra/prisma/prisma.service.js';
import { ConfigService } from '../../config/config.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { NotificationService } from '../core/notifications/notification.service.js';
import { MediaService } from '../marketplace/media.service.js';
import { ModerationService } from '../marketplace/moderation/moderation.service.js';
import { avatarFallback } from '../marketplace/mappers.js';
import {
  REACTION_TYPES,
  type CommentCreateBody,
  type MentionQuery,
  type PostCreateBody,
  type PostListQuery,
  type PostUpdateBody,
  type ReactionType,
  type SocialCursor,
} from './social.schemas.js';

export interface PostAuthor {
  type: 'page' | 'creator' | 'user';
  id: string;
  key: string;
  name: string;
  avatarUrl: string | null;
  avatarFallback: { initials: string; hue: number };
  verified: boolean;
}
export interface PostMedia {
  type: 'image' | 'video';
  url: string;
  key: string;
}
export interface Mention {
  type: 'page' | 'creator';
  id: string;
  key: string;
  name: string;
}
type Counts = { reactions: number; comments: number; shares: number; byType: Record<ReactionType, number> };
export interface PostDto {
  id: string;
  author: PostAuthor;
  text: string;
  media: PostMedia[];
  campaign: { id: string; title: string; coverUrl: string | null } | null;
  mentions: Mention[];
  counts: Counts;
  viewer: { reaction: ReactionType | null; canEdit: boolean };
  createdAt: string;
  editedAt: string | null;
}
export interface CommentDto {
  id: string;
  postId: string;
  parentId: string | null;
  author: PostAuthor;
  text: string;
  mentions: Mention[];
  repliesCount: number;
  replies?: CommentDto[];
  viewer: { canDelete: boolean };
  createdAt: string;
}
interface CursorList<T> {
  data: T[];
  meta: { nextCursor: string | null; limit: number };
}

type PostRow = Prisma.SocialPostGetPayload<object>;
type CommentRow = Prisma.SocialCommentGetPayload<object>;

const EDITOR_ROLES = ['owner', 'editor'] as const;
const MENTION_RE = /(^|[^a-z0-9_@])@([a-z0-9][a-z0-9._-]{1,59})/gi;
const DAY = 24 * 3600 * 1000;
const REACTION_LABEL = 'reacted to your post';

function emptyByType(): Record<ReactionType, number> {
  return Object.fromEntries(REACTION_TYPES.map((t) => [t, 0])) as Record<ReactionType, number>;
}

@Injectable()
export class SocialService {
  private readonly logger = new Logger(SocialService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly media: MediaService,
    private readonly moderation: ModerationService,
    private readonly notifications: NotificationService,
  ) {}

  private get hideTest(): boolean {
    return this.config.get('HIDE_TEST_DATA');
  }

  private async hiddenAuthors(): Promise<{ pages: string[]; creators: string[] }> {
    const [pages, creators] = await Promise.all([
      this.prisma.brandPage.findMany({ where: { OR: [{ status: { not: 'active' } }, { deletedAt: { not: null } }] }, select: { id: true } }),
      this.prisma.creator.findMany({
        where: { OR: [{ status: { not: 'active' } }, { deletedAt: { not: null } }, { terminatedAt: { not: null } }, { flags: { hasSome: ['hidden', 'suspended'] } }] },
        select: { id: true },
      }),
    ]);
    return { pages: pages.map((p) => p.id), creators: creators.map((c) => c.id) };
  }

  private async visibleWhere(): Promise<Prisma.SocialPostWhereInput> {
    const hidden = await this.hiddenAuthors();
    const and: Prisma.SocialPostWhereInput[] = [];
    if (hidden.pages.length) and.push({ OR: [{ pageId: null }, { pageId: { notIn: hidden.pages } }] });
    if (hidden.creators.length) and.push({ OR: [{ creatorId: null }, { creatorId: { notIn: hidden.creators } }] });
    return { deletedAt: null, hiddenAt: null, ...(this.hideTest ? { isTest: false } : {}), ...(and.length ? { AND: and } : {}) };
  }

  private async managedPageRole(user: AuthUser, pageId: string, roles?: readonly string[]): Promise<boolean> {
    if (user.kind !== 'brand_member' || !user.brandId) return false;
    const link = await this.prisma.brandPageAccount.findUnique({ where: { pageId_brandId: { pageId, brandId: user.brandId } }, select: { role: true } });
    return !!link && (!roles || roles.includes(link.role));
  }

  private async canEdit(user: AuthUser | undefined, post: { authorType: string; pageId: string | null; creatorId: string | null }): Promise<boolean> {
    if (!user) return false;
    if (post.authorType === 'creator') return !!user.creatorId && user.creatorId === post.creatorId;
    return !!post.pageId && (await this.managedPageRole(user, post.pageId, EDITOR_ROLES));
  }

  private async authors(refs: { type: string; id: string | null }[], userIds: string[] = []): Promise<Map<string, PostAuthor>> {
    const pageIds = [...new Set(refs.filter((r) => r.type === 'page' && r.id).map((r) => r.id!))];
    const creatorIds = [...new Set(refs.filter((r) => r.type === 'creator' && r.id).map((r) => r.id!))];
    const [pages, creators, users] = await Promise.all([
      pageIds.length ? this.prisma.brandPage.findMany({ where: { id: { in: pageIds } }, select: { id: true, slug: true, name: true, logoUrl: true, verified: true } }) : [],
      creatorIds.length
        ? this.prisma.creator.findMany({ where: { id: { in: creatorIds } }, select: { id: true, handle: true, name: true, avatarUrl: true, flags: true, trustBand: true } })
        : [],
      userIds.length ? this.prisma.user.findMany({ where: { id: { in: [...new Set(userIds)] } }, select: { id: true, name: true } }) : [],
    ]);
    const out = new Map<string, PostAuthor>();
    for (const p of pages) out.set(`page:${p.id}`, { type: 'page', id: p.id, key: p.slug, name: p.name, avatarUrl: p.logoUrl ?? null, avatarFallback: avatarFallback(p.id, p.name), verified: p.verified });
    for (const c of creators) {
      out.set(`creator:${c.id}`, {
        type: 'creator',
        id: c.id,
        key: c.handle.replace(/^@+/, '').toLowerCase(),
        name: c.name,
        avatarUrl: c.avatarUrl ?? null,
        avatarFallback: avatarFallback(c.id, c.name),
        verified: c.flags.includes('verified') || c.trustBand === 'excellent',
      });
    }
    for (const u of users) out.set(`user:${u.id}`, { type: 'user', id: u.id, key: '', name: u.name, avatarUrl: null, avatarFallback: avatarFallback(u.id, u.name), verified: false });
    return out;
  }

  private unknownAuthor(id: string): PostAuthor {
    return { type: 'user', id, key: '', name: 'Velvet member', avatarUrl: null, avatarFallback: avatarFallback(id, 'Velvet member'), verified: false };
  }

  private counts(row: PostRow): Counts {
    const byType = { ...emptyByType(), ...((row.reactionCounts as Record<string, number>) ?? {}) };
    return { reactions: row.reactionsCount, comments: row.commentsCount, shares: row.sharesCount, byType };
  }

  private async toPosts(user: AuthUser | undefined, rows: PostRow[]): Promise<PostDto[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const campaignIds = [...new Set(rows.map((r) => r.campaignId).filter((x): x is string => !!x))];
    const [authors, campaigns, reactions, managed] = await Promise.all([
      this.authors(rows.map((r) => ({ type: r.authorType, id: r.authorType === 'page' ? r.pageId : r.creatorId }))),
      campaignIds.length
        ? this.prisma.campaign.findMany({ where: { id: { in: campaignIds }, deletedAt: null }, select: { id: true, title: true, coverUrl: true } })
        : [],
      user ? this.prisma.socialPostReaction.findMany({ where: { userId: user.userId, postId: { in: ids } }, select: { postId: true, type: true } }) : [],
      user?.kind === 'brand_member' && user.brandId
        ? this.prisma.brandPageAccount.findMany({ where: { brandId: user.brandId, role: { in: [...EDITOR_ROLES] } }, select: { pageId: true } })
        : [],
    ]);
    const campaignMap = new Map(campaigns.map((c) => [c.id, c]));
    const reactionMap = new Map(reactions.map((r) => [r.postId, r.type as ReactionType]));
    const managedSet = new Set(managed.map((m) => m.pageId));
    return rows.map((r) => {
      const authorKey = r.authorType === 'page' ? `page:${r.pageId}` : `creator:${r.creatorId}`;
      const c = r.campaignId ? campaignMap.get(r.campaignId) : undefined;
      const canEdit = !!user && (r.authorType === 'creator' ? user.creatorId === r.creatorId : !!r.pageId && managedSet.has(r.pageId));
      return {
        id: r.id,
        author: authors.get(authorKey) ?? this.unknownAuthor(r.authorUserId),
        text: r.text,
        media: (r.media as unknown as PostMedia[]) ?? [],
        campaign: c ? { id: c.id, title: c.title, coverUrl: c.coverUrl ?? null } : null,
        mentions: (r.mentions as unknown as Mention[]) ?? [],
        counts: this.counts(r),
        viewer: { reaction: reactionMap.get(r.id) ?? null, canEdit },
        createdAt: r.createdAt.toISOString(),
        editedAt: r.editedAt?.toISOString() ?? null,
      };
    });
  }

  private async page(user: AuthUser | undefined, where: Prisma.SocialPostWhereInput, query: SocialCursor): Promise<CursorList<PostDto>> {
    const base = await this.visibleWhere();
    const rows = await this.prisma.socialPost.findMany({
      where: { AND: [base, where, ...(query.cursor ? [{ id: { lt: query.cursor } }] : [])] },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
    });
    const more = rows.length > query.limit;
    const slice = rows.slice(0, query.limit);
    return { data: await this.toPosts(user, slice), meta: { nextCursor: more ? slice[slice.length - 1]!.id : null, limit: query.limit } };
  }

  feed(user: AuthUser | undefined, query: SocialCursor): Promise<CursorList<PostDto>> {
    return this.page(user, {}, query);
  }

  async list(user: AuthUser | undefined, query: PostListQuery): Promise<CursorList<PostDto>> {
    if (query.page) {
      const p = await this.prisma.brandPage.findFirst({ where: { slug: query.page, status: 'active', deletedAt: null }, select: { id: true } });
      if (!p) throw AppError.notFound('Page');
      return this.page(user, { pageId: p.id, authorType: 'page' }, query);
    }
    if (query.creator) {
      const h = decodeURIComponent(query.creator).trim().replace(/^@+/, '').toLowerCase();
      const c = await this.prisma.creator.findFirst({ where: { OR: [{ handle: { equals: `@${h}`, mode: 'insensitive' } }, { handle: { equals: h, mode: 'insensitive' } }] }, select: { id: true } });
      if (!c) throw AppError.notFound('Creator');
      return this.page(user, { creatorId: c.id, authorType: 'creator' }, query);
    }
    return this.page(user, {}, query);
  }

  private async visiblePost(id: string): Promise<PostRow> {
    const base = await this.visibleWhere();
    const row = await this.prisma.socialPost.findFirst({ where: { AND: [base, { id }] } });
    if (!row) throw AppError.notFound('Post');
    return row;
  }

  async get(user: AuthUser | undefined, id: string): Promise<PostDto> {
    const row = await this.visiblePost(id);
    return (await this.toPosts(user, [row]))[0]!;
  }

  private async resolveMentions(text: string): Promise<Mention[]> {
    const tokens = new Set<string>();
    for (const m of text.matchAll(MENTION_RE)) {
      const t = m[2]!.toLowerCase().replace(/[._-]+$/, '');
      if (t.length >= 2) tokens.add(t);
      if (tokens.size >= 20) break;
    }
    if (!tokens.size) return [];
    const list = [...tokens];
    const creators = await this.prisma.creator.findMany({
      where: { status: 'active', deletedAt: null, OR: list.flatMap((t) => [{ handle: { equals: `@${t}`, mode: 'insensitive' as const } }, { handle: { equals: t, mode: 'insensitive' as const } }]) },
      select: { id: true, handle: true, name: true },
    });
    const found = new Map<string, Mention>();
    for (const c of creators) {
      const key = c.handle.replace(/^@+/, '').toLowerCase();
      found.set(key, { type: 'creator', id: c.id, key, name: c.name });
    }
    const rest = list.filter((t) => !found.has(t));
    if (rest.length) {
      const pages = await this.prisma.brandPage.findMany({ where: { slug: { in: rest }, status: 'active', deletedAt: null }, select: { id: true, slug: true, name: true } });
      for (const p of pages) found.set(p.slug, { type: 'page', id: p.id, key: p.slug, name: p.name });
    }
    return list.map((t) => found.get(t)).filter((m): m is Mention => !!m);
  }

  private async attachMedia(user: AuthUser, keys: string[], postId: string, previous: PostMedia[] = []): Promise<PostMedia[]> {
    const prevMap = new Map(previous.map((m) => [m.key, m]));
    const out: PostMedia[] = [];
    for (const key of keys) {
      const prev = prevMap.get(key);
      if (prev) {
        out.push(prev);
        continue;
      }
      const upload = await this.prisma.upload.findUnique({ where: { key }, select: { contentType: true } });
      const attached = await this.media.attachPublic(user.userId, key, 'post_media', 'social_post', postId);
      out.push({ type: upload?.contentType.startsWith('video/') ? 'video' : 'image', url: attached.url, key });
    }
    const videos = out.filter((m) => m.type === 'video').length;
    if (videos > 1 || (videos === 1 && out.length > 1)) throw new AppError('INVALID_MEDIA', 'A post can have up to 10 images or one video', 422);
    for (const m of previous) if (!keys.includes(m.key)) await this.media.release(m.key);
    return out;
  }

  private async validateMediaShape(keys: string[]): Promise<void> {
    if (!keys.length) return;
    const uploads = await this.prisma.upload.findMany({ where: { key: { in: keys } }, select: { contentType: true } });
    const videos = uploads.filter((u) => u.contentType.startsWith('video/')).length;
    if (videos > 1 || (videos === 1 && keys.length > 1)) throw new AppError('INVALID_MEDIA', 'A post can have up to 10 images or one video', 422);
  }

  private async assertCampaign(user: AuthUser, campaignId: string, pageId: string | null): Promise<void> {
    const c = await this.prisma.campaign.findFirst({ where: { id: campaignId, deletedAt: null, status: 'live' }, select: { brandId: true, pageId: true } });
    if (!c) throw AppError.notFound('Campaign');
    if (user.kind === 'brand_member') {
      const ok = c.brandId === user.brandId || (!!pageId && c.pageId === pageId);
      if (!ok) throw AppError.forbidden('You can only link campaigns of your brand');
    }
  }

  private async maskWithMentions(raw: string): Promise<{ text: string; mentions: Mention[] }> {
    if (!raw) return { text: '', mentions: [] };
    const mentions = await this.resolveMentions(raw);
    const keys = new Set(mentions.map((m) => m.key));
    const saved: string[] = [];
    const guarded = raw.replace(MENTION_RE, (all, pre: string, tok: string) => {
      const t = tok.toLowerCase().replace(/[._-]+$/, '');
      if (!keys.has(t)) return all;
      saved.push(tok);
      return `${pre}\u0000${saved.length - 1}\u0000`;
    });
    const masked = this.moderation.inspect(guarded).text;
    const text = masked.replace(/\u0000(\d+)\u0000/g, (_, i: string) => `@${saved[Number(i)] ?? ''}`);
    return { text, mentions };
  }

  async create(user: AuthUser, body: PostCreateBody): Promise<PostDto> {
    let authorType: 'page' | 'creator';
    let pageId: string | null = null;
    let creatorId: string | null = null;
    if (user.kind === 'creator' && user.creatorId) {
      authorType = 'creator';
      creatorId = user.creatorId;
    } else if (user.kind === 'brand_member') {
      if (!body.asPageId) throw AppError.badRequest('VALIDATION_FAILED', 'asPageId is required');
      if (!(await this.managedPageRole(user, body.asPageId, EDITOR_ROLES))) throw AppError.forbidden('You need owner or editor access to post as this page');
      authorType = 'page';
      pageId = body.asPageId;
    } else {
      throw AppError.forbidden('Only creators and brand pages can post');
    }
    if (body.campaignId) await this.assertCampaign(user, body.campaignId, pageId);
    await this.validateMediaShape(body.mediaKeys);
    const { text, mentions } = await this.maskWithMentions(body.text);
    const post = await this.prisma.socialPost.create({
      data: { authorType, pageId, creatorId, authorUserId: user.userId, text, campaignId: body.campaignId ?? null, mentions: mentions as unknown as Prisma.InputJsonValue },
    });
    const media = await this.attachMedia(user, body.mediaKeys, post.id).catch(async (e) => {
      await this.prisma.socialPost.delete({ where: { id: post.id } });
      throw e;
    });
    const row = media.length ? await this.prisma.socialPost.update({ where: { id: post.id }, data: { media: media as unknown as Prisma.InputJsonValue } }) : post;
    const author = (await this.authors([{ type: authorType, id: pageId ?? creatorId }])).get(`${authorType}:${pageId ?? creatorId}`);
    await this.notifyMentions(mentions, [], user.userId, author?.name ?? 'Someone', row.id, 'post');
    return (await this.toPosts(user, [row]))[0]!;
  }

  private async ownPost(user: AuthUser, id: string): Promise<PostRow> {
    const row = await this.prisma.socialPost.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw AppError.notFound('Post');
    if (!(await this.canEdit(user, row))) throw AppError.forbidden('You cannot change this post');
    return row;
  }

  async update(user: AuthUser, id: string, body: PostUpdateBody): Promise<PostDto> {
    const row = await this.ownPost(user, id);
    const data: Prisma.SocialPostUpdateInput = { editedAt: new Date() };
    let newMentions: Mention[] = [];
    if (body.text !== undefined) {
      const { text, mentions } = await this.maskWithMentions(body.text);
      const before = new Set(((row.mentions as unknown as Mention[]) ?? []).map((m) => `${m.type}:${m.id}`));
      newMentions = mentions.filter((m) => !before.has(`${m.type}:${m.id}`));
      data.text = text;
      data.mentions = mentions as unknown as Prisma.InputJsonValue;
    }
    if (body.mediaKeys !== undefined) {
      await this.validateMediaShape(body.mediaKeys);
      data.media = (await this.attachMedia(user, body.mediaKeys, id, (row.media as unknown as PostMedia[]) ?? [])) as unknown as Prisma.InputJsonValue;
    }
    if (body.campaignId !== undefined) {
      if (body.campaignId) await this.assertCampaign(user, body.campaignId, row.pageId);
      data.campaignId = body.campaignId;
    }
    const nextText = body.text !== undefined ? (data.text as string) : row.text;
    const nextMedia = body.mediaKeys !== undefined ? (data.media as unknown as PostMedia[]) : ((row.media as unknown as PostMedia[]) ?? []);
    if (!nextText && !nextMedia.length) throw AppError.badRequest('VALIDATION_FAILED', 'Add text or media');
    const updated = await this.prisma.socialPost.update({ where: { id }, data });
    if (newMentions.length) {
      const author = (await this.authors([{ type: row.authorType, id: row.pageId ?? row.creatorId }])).get(`${row.authorType}:${row.pageId ?? row.creatorId}`);
      await this.notifyMentions(newMentions, [], user.userId, author?.name ?? 'Someone', id, 'post');
    }
    return (await this.toPosts(user, [updated]))[0]!;
  }

  async remove(user: AuthUser, id: string): Promise<{ deleted: true }> {
    const row = await this.ownPost(user, id);
    await this.prisma.socialPost.update({ where: { id }, data: { deletedAt: new Date() } });
    for (const m of (row.media as unknown as PostMedia[]) ?? []) await this.media.release(m.key);
    return { deleted: true };
  }

  private async recountReactions(tx: PrismaTx, postId: string): Promise<PostRow> {
    const groups = await tx.socialPostReaction.groupBy({ by: ['type'], where: { postId }, _count: { _all: true } });
    const byType = emptyByType();
    let total = 0;
    for (const g of groups) {
      if ((REACTION_TYPES as readonly string[]).includes(g.type)) byType[g.type as ReactionType] = g._count._all;
      total += g._count._all;
    }
    return tx.socialPost.update({ where: { id: postId }, data: { reactionsCount: total, reactionCounts: byType } });
  }

  async react(user: AuthUser, id: string, type: ReactionType): Promise<{ reaction: ReactionType; counts: Counts }> {
    const post = await this.visiblePost(id);
    const { row, isNew } = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.socialPostReaction.findUnique({ where: { postId_userId: { postId: id, userId: user.userId } }, select: { type: true } });
      await tx.socialPostReaction.upsert({ where: { postId_userId: { postId: id, userId: user.userId } }, create: { postId: id, userId: user.userId, type }, update: { type } });
      return { row: await this.recountReactions(tx, id), isNew: !existing };
    });
    if (isNew) {
      const actor = await this.actorName(user);
      await this.bump(await this.postRecipients(post), user.userId, actor, 'reaction', post.id, post.id, 'New reactions', REACTION_LABEL);
    }
    return { reaction: type, counts: this.counts(row) };
  }

  async unreact(user: AuthUser, id: string): Promise<{ reaction: null; counts: Counts }> {
    await this.visiblePost(id);
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.socialPostReaction.deleteMany({ where: { postId: id, userId: user.userId } });
      return this.recountReactions(tx, id);
    });
    return { reaction: null, counts: this.counts(row) };
  }

  private commentVisible(): Prisma.SocialCommentWhereInput {
    return { deletedAt: null, hiddenAt: null };
  }

  private async toComments(user: AuthUser | undefined, rows: CommentRow[], post?: PostRow): Promise<CommentDto[]> {
    if (!rows.length) return [];
    const authors = await this.authors(
      rows.map((r) => ({ type: r.authorType, id: r.authorType === 'page' ? r.pageId : r.creatorId })),
      rows.filter((r) => r.authorType === 'user').map((r) => r.authorUserId),
    );
    const postIds = [...new Set(rows.map((r) => r.postId))];
    const posts = post ? [post] : await this.prisma.socialPost.findMany({ where: { id: { in: postIds } } });
    const ownsPost = new Map<string, boolean>();
    for (const p of posts) ownsPost.set(p.id, await this.canEdit(user, p));
    return rows.map((r) => {
      const key = r.authorType === 'page' ? `page:${r.pageId}` : r.authorType === 'creator' ? `creator:${r.creatorId}` : `user:${r.authorUserId}`;
      return {
        id: r.id,
        postId: r.postId,
        parentId: r.parentId,
        author: authors.get(key) ?? this.unknownAuthor(r.authorUserId),
        text: r.text,
        mentions: (r.mentions as unknown as Mention[]) ?? [],
        repliesCount: r.repliesCount,
        viewer: { canDelete: !!user && (user.userId === r.authorUserId || !!ownsPost.get(r.postId)) },
        createdAt: r.createdAt.toISOString(),
      };
    });
  }

  async comments(user: AuthUser | undefined, postId: string, query: SocialCursor): Promise<CursorList<CommentDto>> {
    const post = await this.visiblePost(postId);
    const rows = await this.prisma.socialComment.findMany({
      where: { postId, parentId: null, ...this.commentVisible(), ...(query.cursor ? { id: { gt: query.cursor } } : {}) },
      orderBy: { id: 'asc' },
      take: query.limit + 1,
    });
    const more = rows.length > query.limit;
    const slice = rows.slice(0, query.limit);
    const replies = slice.length
      ? await this.prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM (
            SELECT id, row_number() OVER (PARTITION BY parent_id ORDER BY id) AS rn
            FROM social_comments
            WHERE parent_id = ANY(${slice.map((s) => s.id)}::uuid[]) AND deleted_at IS NULL AND hidden_at IS NULL
          ) t WHERE rn <= 3`
      : [];
    const replyRows = replies.length ? await this.prisma.socialComment.findMany({ where: { id: { in: replies.map((r) => r.id) } }, orderBy: { id: 'asc' } }) : [];
    const dtos = await this.toComments(user, [...slice, ...replyRows], post);
    const byId = new Map(dtos.map((d) => [d.id, d]));
    const data = slice.map((s) => ({ ...byId.get(s.id)!, replies: replyRows.filter((r) => r.parentId === s.id).map((r) => byId.get(r.id)!) }));
    return { data, meta: { nextCursor: more ? slice[slice.length - 1]!.id : null, limit: query.limit } };
  }

  async replies(user: AuthUser | undefined, commentId: string, query: SocialCursor): Promise<CursorList<CommentDto>> {
    const parent = await this.prisma.socialComment.findFirst({ where: { id: commentId, ...this.commentVisible() } });
    if (!parent) throw AppError.notFound('Comment');
    const post = await this.visiblePost(parent.postId);
    const rows = await this.prisma.socialComment.findMany({
      where: { parentId: commentId, ...this.commentVisible(), ...(query.cursor ? { id: { gt: query.cursor } } : {}) },
      orderBy: { id: 'asc' },
      take: query.limit + 1,
    });
    const more = rows.length > query.limit;
    const slice = rows.slice(0, query.limit);
    return { data: await this.toComments(user, slice, post), meta: { nextCursor: more ? slice[slice.length - 1]!.id : null, limit: query.limit } };
  }

  private async commentIdentity(user: AuthUser, asPageId?: string): Promise<{ authorType: 'page' | 'creator' | 'user'; pageId: string | null; creatorId: string | null }> {
    if (user.kind === 'creator' && user.creatorId) return { authorType: 'creator', pageId: null, creatorId: user.creatorId };
    if (user.kind === 'brand_member' && user.brandId) {
      if (asPageId) {
        if (!(await this.managedPageRole(user, asPageId))) throw AppError.forbidden('You cannot comment as this page');
        return { authorType: 'page', pageId: asPageId, creatorId: null };
      }
      const first = await this.prisma.brandPageAccount.findFirst({ where: { brandId: user.brandId, page: { status: 'active', deletedAt: null } }, orderBy: { addedAt: 'asc' }, select: { pageId: true } });
      if (first) return { authorType: 'page', pageId: first.pageId, creatorId: null };
    }
    return { authorType: 'user', pageId: null, creatorId: null };
  }

  async comment(user: AuthUser, postId: string, body: CommentCreateBody): Promise<CommentDto> {
    const post = await this.visiblePost(postId);
    let parent: CommentRow | null = null;
    if (body.parentId) {
      parent = await this.prisma.socialComment.findFirst({ where: { id: body.parentId, postId, parentId: null, ...this.commentVisible() } });
      if (!parent) throw new AppError('INVALID_PARENT', 'You can only reply to a top-level comment on this post', 422);
    }
    const identity = await this.commentIdentity(user, body.asPageId);
    const { text, mentions } = await this.maskWithMentions(body.text);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.socialComment.create({
        data: { postId, parentId: parent?.id ?? null, authorUserId: user.userId, ...identity, text, mentions: mentions as unknown as Prisma.InputJsonValue },
      });
      await tx.socialPost.update({ where: { id: postId }, data: { commentsCount: { increment: 1 } } });
      if (parent) await tx.socialComment.update({ where: { id: parent.id }, data: { repliesCount: { increment: 1 } } });
      return created;
    });
    const dto = (await this.toComments(user, [row], post))[0]!;
    const actor = dto.author.name;
    const postRecipients = await this.postRecipients(post);
    if (parent) {
      await this.bump([parent.authorUserId], user.userId, actor, 'reply', parent.id, post.id, 'New replies', 'replied to your comment');
      await this.bump(postRecipients.filter((u) => u !== parent!.authorUserId), user.userId, actor, 'comment', post.id, post.id, 'New comments', 'commented on your post');
    } else {
      await this.bump(postRecipients, user.userId, actor, 'comment', post.id, post.id, 'New comments', 'commented on your post');
    }
    await this.notifyMentions(mentions, [...postRecipients, ...(parent ? [parent.authorUserId] : [])], user.userId, actor, post.id, 'comment');
    return dto;
  }

  async removeComment(user: AuthUser, id: string): Promise<{ deleted: true }> {
    const row = await this.prisma.socialComment.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw AppError.notFound('Comment');
    const post = await this.prisma.socialPost.findUnique({ where: { id: row.postId } });
    const allowed = row.authorUserId === user.userId || (!!post && (await this.canEdit(user, post)));
    if (!allowed) throw AppError.forbidden('You cannot delete this comment');
    await this.prisma.$transaction(async (tx) => {
      const removedReplies = row.parentId ? { count: 0 } : await tx.socialComment.updateMany({ where: { parentId: id, deletedAt: null }, data: { deletedAt: new Date() } });
      await tx.socialComment.update({ where: { id }, data: { deletedAt: new Date() } });
      const dec = 1 + removedReplies.count;
      await tx.$executeRaw`UPDATE social_posts SET comments_count = GREATEST(comments_count - ${dec}, 0) WHERE id = ${row.postId}::uuid`;
      if (row.parentId) await tx.$executeRaw`UPDATE social_comments SET replies_count = GREATEST(replies_count - 1, 0) WHERE id = ${row.parentId}::uuid`;
    });
    return { deleted: true };
  }

  async suggest(query: MentionQuery): Promise<{ data: { type: 'page' | 'creator'; id: string; key: string; name: string; avatarUrl: string | null; verified: boolean }[] }> {
    const q = query.q.toLowerCase();
    const [creators, pages] = await Promise.all([
      this.prisma.creator.findMany({
        where: {
          status: 'active',
          deletedAt: null,
          terminatedAt: null,
          NOT: { flags: { hasSome: ['hidden', 'private', 'suspended'] } },
          ...(this.hideTest ? { isTest: false } : {}),
          OR: [{ handle: { startsWith: `@${q}`, mode: 'insensitive' } }, { handle: { startsWith: q, mode: 'insensitive' } }, { name: { startsWith: q, mode: 'insensitive' } }],
        },
        orderBy: { followers: 'desc' },
        take: query.limit,
        select: { id: true, handle: true, name: true, avatarUrl: true, flags: true, trustBand: true },
      }),
      this.prisma.brandPage.findMany({
        where: { status: 'active', deletedAt: null, ...(this.hideTest ? { isTest: false } : {}), OR: [{ slug: { startsWith: q } }, { name: { startsWith: q, mode: 'insensitive' } }] },
        orderBy: { followersCount: 'desc' },
        take: query.limit,
        select: { id: true, slug: true, name: true, logoUrl: true, verified: true },
      }),
    ]);
    const data = [
      ...creators.map((c) => ({ type: 'creator' as const, id: c.id, key: c.handle.replace(/^@+/, '').toLowerCase(), name: c.name, avatarUrl: c.avatarUrl ?? null, verified: c.flags.includes('verified') || c.trustBand === 'excellent' })),
      ...pages.map((p) => ({ type: 'page' as const, id: p.id, key: p.slug, name: p.name, avatarUrl: p.logoUrl ?? null, verified: p.verified })),
    ];
    return { data: data.slice(0, query.limit) };
  }

  async sharePost(id: string, base: string): Promise<{ url: string; title: string; image: string | null }> {
    const row = await this.visiblePost(id);
    await this.prisma.socialPost.update({ where: { id }, data: { sharesCount: { increment: 1 } } });
    const author = (await this.authors([{ type: row.authorType, id: row.pageId ?? row.creatorId }])).get(`${row.authorType}:${row.pageId ?? row.creatorId}`);
    const media = (row.media as unknown as PostMedia[]) ?? [];
    const snippet = row.text.replace(/\s+/g, ' ').trim().slice(0, 80);
    return {
      url: `${base}/posts/?id=${row.id}`,
      title: `${author?.name ?? 'Post'} on Velvet Pitch${snippet ? `: ${snippet}` : ''}`,
      image: media.find((m) => m.type === 'image')?.url ?? author?.avatarUrl ?? null,
    };
  }

  private async actorName(user: AuthUser): Promise<string> {
    if (user.creatorId) {
      const c = await this.prisma.creator.findUnique({ where: { id: user.creatorId }, select: { name: true } });
      if (c) return c.name;
    }
    if (user.kind === 'brand_member' && user.brandId) {
      const first = await this.prisma.brandPageAccount.findFirst({ where: { brandId: user.brandId }, orderBy: { addedAt: 'asc' }, select: { page: { select: { name: true } } } });
      if (first) return first.page.name;
    }
    const u = await this.prisma.user.findUnique({ where: { id: user.userId }, select: { name: true } });
    return u?.name ?? 'Someone';
  }

  private async pageMemberUserIds(pageId: string): Promise<string[]> {
    const links = await this.prisma.brandPageAccount.findMany({ where: { pageId, role: { in: [...EDITOR_ROLES] } }, select: { brandId: true } });
    if (!links.length) return [];
    const members = await this.prisma.brandMember.findMany({ where: { brandId: { in: links.map((l) => l.brandId) }, removedAt: null, user: { status: 'active' } }, select: { userId: true } });
    return [...new Set(members.map((m) => m.userId))];
  }

  private async postRecipients(post: PostRow): Promise<string[]> {
    if (post.authorType === 'creator' && post.creatorId) {
      const c = await this.prisma.creator.findUnique({ where: { id: post.creatorId }, select: { userId: true } });
      return c ? [c.userId] : [];
    }
    return post.pageId ? this.pageMemberUserIds(post.pageId) : [];
  }

  private async notifyMentions(mentions: Mention[], skip: string[], actorUserId: string, actor: string, postId: string, where: 'post' | 'comment'): Promise<void> {
    const sent = new Set<string>([actorUserId, ...skip]);
    for (const m of mentions) {
      const users = m.type === 'creator' ? await this.prisma.creator.findMany({ where: { id: m.id }, select: { userId: true } }).then((r) => r.map((x) => x.userId)) : await this.pageMemberUserIds(m.id);
      for (const userId of users) {
        if (sent.has(userId)) continue;
        sent.add(userId);
        await this.safeNotify(userId, {
          title: 'You were mentioned',
          body: `${actor} mentioned ${m.type === 'page' ? m.name : 'you'} in a ${where}`,
          data: { groupKey: `mention:${postId}`, postId, count: '1' },
          postId,
        });
      }
    }
  }

  private async safeNotify(userId: string, input: { title: string; body: string; data: Record<string, string>; postId: string }): Promise<void> {
    try {
      await this.notifications.notify(userId, { type: 'social', title: input.title, body: input.body, deepLink: `/posts/?id=${input.postId}`, data: input.data });
    } catch (error) {
      this.logger.warn(`social notify ${userId} failed: ${String(error)}`);
    }
  }

  private async bump(recipients: string[], actorUserId: string, actor: string, kind: 'reaction' | 'comment' | 'reply', targetId: string, postId: string, title: string, verb: string): Promise<void> {
    const groupKey = `${kind}:${targetId}`;
    for (const userId of [...new Set(recipients)]) {
      if (userId === actorUserId) continue;
      try {
        const existing = await this.prisma.notification.findFirst({
          where: { userId, type: 'social', readAt: null, createdAt: { gte: new Date(Date.now() - DAY) }, data: { path: ['groupKey'], equals: groupKey } },
          orderBy: { createdAt: 'desc' },
        });
        if (!existing) {
          await this.safeNotify(userId, { title, body: `${actor} ${verb}`, data: { groupKey, postId, count: '1', lastActor: actorUserId }, postId });
          continue;
        }
        const data = (existing.data ?? {}) as Record<string, string>;
        const count = data.lastActor === actorUserId ? Number(data.count ?? '1') : Number(data.count ?? '1') + 1;
        const others = count - 1;
        await this.prisma.notification.update({
          where: { id: existing.id },
          data: {
            title,
            body: others > 0 ? `${actor} and ${others} ${others === 1 ? 'other' : 'others'} ${verb}` : `${actor} ${verb}`,
            data: { ...data, count: String(count), lastActor: actorUserId },
            createdAt: new Date(),
          },
        });
      } catch (error) {
        this.logger.warn(`social batch notify ${userId} failed: ${String(error)}`);
      }
    }
  }
}
