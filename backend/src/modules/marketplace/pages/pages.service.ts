import { randomUUID } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { BoostsService, interleave } from '../../money/commerce/boosts.service.js';
import { SPONSORED_POSITIONS } from '../../money/commerce/commerce.constants.js';
import type { PageSummary } from '@velvet/shared';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { ConfigService } from '../../../config/config.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { requireBrand } from '../access.js';
import { BRAND_PROFILE_EDITOR_ROLES } from '../marketplace.constants.js';
import { isPrismaUniqueViolation, istToday, paise, toDateOnly, toIso } from '../marketplace.util.js';
import { PAGE_SUMMARY_SELECT, toPageSummary } from '../mappers.js';
import { MediaService } from '../media.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { isTestLabel } from '../test-data.js';
import { FEED_SCORE_PAGE_SQL, FEED_SCORE_SQL } from './feed-score.js';
import { ReviewsService } from '../trust/reviews.service.js';
import { searchCreators, type CreatorSearchRow } from '../../discovery/creator-search.js';
import type { CursorQuery, FeedQuery, PageAccountBody, PageCreateBody, PageRoleKey, PageSocials, PageUpdateBody, SearchQuery } from './pages.schemas.js';

export interface FeedItem {
  id: string;
  title: string;
  coverUrl: string | null;
  type: 'paid' | 'barter';
  contentType: string;
  budgetPaise: number | null;
  productValuePaise: number | null;
  deliverables: string[];
  slots: number;
  slotsFilled: number;
  applicantsCount: number;
  deadline: string;
  categoryKey: string | null;
  publishedAt: string | null;
  creditCost: number;
  page: PageSummary | null;
  brand: { id: string; name: string; logoUrl: string | null; verified: boolean };
  saved: boolean;
  hasApplied: boolean;
  sponsored?: boolean;
  boostId?: string;
  label?: string;
  urgent?: boolean;
  featured?: boolean;
}

export interface CursorList<T> {
  data: T[];
  meta: { nextCursor: string | null; limit: number };
}

export interface BrandPageDto extends PageSummary {
  parent: PageSummary | null;
  branchesCount: number;
  rating: { average: number | null; count: number };
  coverUrl: string | null;
  bio: string | null;
  website: string | null;
  socials: PageSocials;
  campaignsCount: number;
  following: boolean;
  brands: { id: string; name: string; logoUrl: string | null; verified: boolean }[];
  createdAt: string;
}

export interface BrandPageManagedDto extends BrandPageDto {
  myRole: PageRoleKey;
  accounts: { brandId: string; name: string; logoUrl: string | null; role: PageRoleKey; addedAt: string }[];
}

const FEED_SELECT = {
  id: true,
  title: true,
  coverUrl: true,
  type: true,
  contentType: true,
  budgetPaise: true,
  productValuePaise: true,
  slots: true,
  slotsFilled: true,
  applicantsCount: true,
  deadline: true,
  publishedAt: true,
  creditCost: true,
  feedScore: true,
  deliverables: { select: { label: true }, orderBy: { position: 'asc' } },
  criteria: { select: { categoryKey: true } },
  page: { select: PAGE_SUMMARY_SELECT },
  brand: { select: { id: true, name: true, logoUrl: true, verified: true } },
} satisfies Prisma.CampaignSelect;

type FeedRow = Prisma.CampaignGetPayload<{ select: typeof FEED_SELECT }>;

const PAGE_DETAIL_SELECT = {
  ...PAGE_SUMMARY_SELECT,
  parent: { select: PAGE_SUMMARY_SELECT },
  coverUrl: true,
  bio: true,
  website: true,
  socials: true,
  createdAt: true,
  accounts: {
    orderBy: { addedAt: 'asc' },
    select: { brandId: true, role: true, addedAt: true, brand: { select: { id: true, name: true, logoUrl: true, verified: true, deletedAt: true, tier: true } } },
  },
} satisfies Prisma.BrandPageSelect;

type PageDetailRow = Prisma.BrandPageGetPayload<{ select: typeof PAGE_DETAIL_SELECT }>;

export function encodeCursor(score: number, id: string): string {
  return Buffer.from(`${score}|${id}`).toString('base64url');
}

export function decodeCursor(cursor: string | undefined): { score: number; id: string } | null {
  if (!cursor) return null;
  const [raw, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const score = Number(raw);
  if (!id || raw === undefined || raw === '' || !Number.isFinite(score) || !/^[0-9a-f-]{36}$/i.test(id)) throw AppError.badRequest('INVALID_CURSOR', 'Cursor is invalid');
  return { score, id };
}

export function pageNameKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '');
}

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
  return base.length >= 3 ? base : `${base || 'brand'}-page`;
}

@Injectable()
export class PagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly moderation: ModerationService,
    private readonly audit: AuditService,
    private readonly reviews: ReviewsService,
    private readonly config: ConfigService,
    @Optional() private readonly boosts?: BoostsService,
  ) {}

  private scoresAt = 0;

  private get hideTest(): boolean {
    return this.config.get('HIDE_TEST_DATA');
  }

  pageVisibleWhere(): Prisma.BrandPageWhereInput {
    return { status: 'active', deletedAt: null, ...(this.hideTest ? { isTest: false } : {}) };
  }

  async recomputeScores(force = false): Promise<void> {
    if (!force && Date.now() - this.scoresAt < 10 * 60_000) return;
    this.scoresAt = Date.now();
    await this.prisma.$executeRawUnsafe(FEED_SCORE_SQL);
    await this.prisma.$executeRawUnsafe(FEED_SCORE_PAGE_SQL);
  }

  private liveWhere(): Prisma.CampaignWhereInput {
    return {
      status: 'live',
      deletedAt: null,
      deadline: { gte: istToday() },
      ...(this.hideTest ? { isTest: false } : {}),
      brand: { deletedAt: null, terminatedAt: null, status: { not: 'suspended' }, ...(this.hideTest ? { isTest: false } : {}) },
      OR: [{ pageId: null }, { page: this.pageVisibleWhere() }],
    };
  }

  private textWhere(q: string): Prisma.CampaignWhereInput {
    return {
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { page: { name: { contains: q, mode: 'insensitive' } } },
        { brand: { name: { contains: q, mode: 'insensitive' } } },
      ],
    };
  }

  private async feedPage(user: AuthUser | undefined, where: Prisma.CampaignWhereInput, query: CursorQuery): Promise<CursorList<FeedItem>> {
    const cursor = decodeCursor(query.cursor);
    await this.recomputeScores();
    const and: Prisma.CampaignWhereInput[] = [this.liveWhere(), where];
    if (cursor) and.push({ OR: [{ feedScore: { lt: cursor.score } }, { feedScore: cursor.score, id: { lt: cursor.id } }] });
    const rows = await this.prisma.campaign.findMany({
      where: { AND: and },
      orderBy: [{ feedScore: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: FEED_SELECT,
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    const last = items[items.length - 1];
    return { data: await this.toFeedItems(user, items), meta: { nextCursor: more && last ? encodeCursor(last.feedScore, last.id) : null, limit: query.limit } };
  }

  private async toFeedItems(user: AuthUser | undefined, rows: FeedRow[]): Promise<FeedItem[]> {
    const ids = rows.map((r) => r.id);
    let saved = new Set<string>();
    let applied = new Set<string>();
    if (user && ids.length) {
      const s = await this.prisma.savedCampaign.findMany({ where: { userId: user.userId, campaignId: { in: ids } }, select: { campaignId: true } });
      saved = new Set(s.map((x) => x.campaignId));
      if (user.kind === 'creator' && user.creatorId) {
        const a = await this.prisma.application.findMany({ where: { creatorId: user.creatorId, campaignId: { in: ids } }, select: { campaignId: true } });
        applied = new Set(a.map((x) => x.campaignId));
      }
    }
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      coverUrl: r.coverUrl ?? null,
      type: r.type,
      contentType: r.contentType,
      budgetPaise: paise(r.budgetPaise),
      productValuePaise: paise(r.productValuePaise),
      deliverables: r.deliverables.map((d) => d.label),
      slots: r.slots,
      slotsFilled: r.slotsFilled,
      applicantsCount: r.applicantsCount,
      deadline: toDateOnly(r.deadline) ?? '',
      categoryKey: r.criteria?.categoryKey ?? null,
      publishedAt: toIso(r.publishedAt),
      creditCost: r.creditCost,
      page: r.page ? toPageSummary(r.page) : null,
      brand: { id: r.brand.id, name: r.brand.name, logoUrl: r.brand.logoUrl ?? null, verified: r.brand.verified },
      saved: saved.has(r.id),
      hasApplied: applied.has(r.id),
    }));
  }

  campaignsWhere(user: AuthUser | undefined, where: Prisma.CampaignWhereInput, query: CursorQuery): Promise<CursorList<FeedItem>> {
    return this.feedPage(user, where, query);
  }

  async feed(user: AuthUser | undefined, query: FeedQuery): Promise<CursorList<FeedItem>> {
    const and: Prisma.CampaignWhereInput[] = [];
    if (query.q) and.push(this.textWhere(query.q));
    if (query.type) and.push({ type: query.type });
    if (query.category) and.push({ OR: [{ criteria: { categoryKey: query.category } }, { page: { categoryKey: query.category } }] });
    const page = await this.feedPage(user, { AND: and }, query);
    if (!this.boosts) return page;
    const flags = await this.boosts.flags(page.data.map((d) => d.id));
    let data = page.data.map((d) => ({ ...d, urgent: flags.get(d.id)?.urgent ?? false, featured: flags.get(d.id)?.featured ?? false }));
    if (!query.q) {
      const slots = SPONSORED_POSITIONS.filter((p) => p <= data.length);
      const picks = slots.length ? await this.boosts.sponsoredCampaignIds({ viewerId: user?.userId, category: query.category, limit: slots.length }) : [];
      if (picks.length) {
        const rows = await this.prisma.campaign.findMany({ where: { AND: [{ id: { in: picks.map((p) => p.campaignId) } }, this.liveWhere(), { AND: and }] }, select: FEED_SELECT });
        const items = await this.toFeedItems(user, rows);
        const byId = new Map(items.map((i) => [i.id, i]));
        const sponsored = picks.filter((p) => byId.has(p.campaignId)).map((p) => ({ ...byId.get(p.campaignId)!, sponsored: true, boostId: p.boostId, label: 'Sponsored', urgent: flags.get(p.campaignId)?.urgent ?? false, featured: flags.get(p.campaignId)?.featured ?? false }));
        const ids = new Set(sponsored.map((x) => x.id));
        data = interleave(data.filter((d) => !ids.has(d.id)), sponsored, SPONSORED_POSITIONS);
      }
    }
    return { data, meta: page.meta };
  }

  async suggested(user: AuthUser | undefined, limit: number): Promise<(PageSummary & { sponsored?: boolean; boostId?: string })[]> {
    const boosted = this.boosts ? await this.boosts.boostedPageIds(Math.min(3, limit)) : [];
    const followed = user ? (await this.prisma.pageFollow.findMany({ where: { userId: user.userId }, select: { pageId: true } })).map((f) => f.pageId) : [];
    const boostedRows = boosted.length ? await this.prisma.brandPage.findMany({ where: { id: { in: boosted.map((b) => b.pageId) }, ...this.pageVisibleWhere() }, select: PAGE_SUMMARY_SELECT }) : [];
    const sponsored = boosted.filter((b) => boostedRows.some((r) => r.id === b.pageId)).map((b) => ({ ...toPageSummary(boostedRows.find((r) => r.id === b.pageId)!), sponsored: true, boostId: b.boostId }));
    const rest = await this.prisma.brandPage.findMany({
      where: { ...this.pageVisibleWhere(), id: { notIn: [...followed, ...sponsored.map((x) => x.id)] }, kind: { not: 'branch' } },
      orderBy: [{ verified: 'desc' }, { followersCount: 'desc' }],
      take: Math.max(0, limit - sponsored.length),
      select: PAGE_SUMMARY_SELECT,
    });
    return [...sponsored, ...rest.map(toPageSummary)];
  }

  async saved(user: AuthUser, query: CursorQuery): Promise<CursorList<FeedItem>> {
    return this.feedPage(user, { savedBy: { some: { userId: user.userId } } }, query);
  }

  async save(user: AuthUser, campaignId: string): Promise<{ saved: true }> {
    const exists = await this.prisma.campaign.count({ where: { AND: [{ id: campaignId }, this.liveWhere()] } });
    if (!exists) throw AppError.notFound('Campaign');
    await this.boosts?.autoConversion(user.userId, 'campaign', campaignId).catch(() => undefined);
    await this.prisma.savedCampaign.upsert({
      where: { userId_campaignId: { userId: user.userId, campaignId } },
      create: { userId: user.userId, campaignId },
      update: {},
    });
    return { saved: true };
  }

  async unsave(user: AuthUser, campaignId: string): Promise<{ saved: false }> {
    await this.prisma.savedCampaign.deleteMany({ where: { userId: user.userId, campaignId } });
    return { saved: false };
  }

  async search(
    user: AuthUser | undefined,
    query: SearchQuery,
  ): Promise<{ pages: PageSummary[]; campaigns: FeedItem[]; creators?: CreatorSearchRow[] }> {
    const canSeeCreators = user?.kind === 'brand_member' || user?.kind === 'admin';
    const creators =
      canSeeCreators && (query.type === 'creators' || query.type === 'all') ? await searchCreators(this.prisma, query, this.hideTest, query.limit) : [];
    const pages =
      query.type === 'campaigns' || query.type === 'creators'
        ? []
        : await this.prisma.brandPage.findMany({
            where: {
              ...this.pageVisibleWhere(),
              OR: [{ name: { contains: query.q, mode: 'insensitive' } }, { slug: { contains: query.q.toLowerCase() } }, { bio: { contains: query.q, mode: 'insensitive' } }],
            },
            orderBy: [{ verified: 'desc' }, { followersCount: 'desc' }, { name: 'asc' }],
            take: query.limit,
            select: PAGE_SUMMARY_SELECT,
          });
    const campaigns =
      query.type === 'pages' || query.type === 'creators' ? { data: [] } : await this.feedPage(user, this.textWhere(query.q), { limit: query.limit });
    return {
      pages: pages.map(toPageSummary),
      campaigns: campaigns.data,
      ...(canSeeCreators
        ? {
            creators,
          }
        : {}),
    };
  }

  private async pageBySlug(slug: string): Promise<PageDetailRow> {
    const page = await this.prisma.brandPage.findFirst({ where: { slug: slug.toLowerCase(), ...this.pageVisibleWhere() }, select: PAGE_DETAIL_SELECT });
    if (!page) throw AppError.notFound('Page');
    return page;
  }

  private async toPageDto(row: PageDetailRow, userId?: string): Promise<BrandPageDto> {
    const owners = row.accounts.filter((a) => a.role === 'owner' && !a.brand.deletedAt);
    const [campaignsCount, following, branchesCount, rating] = await Promise.all([
      this.prisma.campaign.count({ where: { AND: [{ pageId: row.id }, this.liveWhere()] } }),
      userId ? this.prisma.pageFollow.count({ where: { pageId: row.id, userId } }) : Promise.resolve(0),
      this.prisma.brandPage.count({ where: { parentPageId: row.id, kind: 'branch', ...this.pageVisibleWhere() } }),
      this.reviews.aggregateForBrands(owners.map((a) => a.brandId)),
    ]);
    return {
      ...toPageSummary({ ...row, accounts: owners.slice(0, 1) }),
      parent: row.parent && row.parent.status === 'active' ? toPageSummary(row.parent) : null,
      branchesCount,
      rating,
      coverUrl: row.coverUrl ?? null,
      bio: row.bio ?? null,
      website: row.website ?? null,
      socials: (row.socials ?? {}) as PageSocials,
      campaignsCount,
      following: following > 0,
      brands: row.accounts
        .filter((a) => !a.brand.deletedAt)
        .map((a) => ({ id: a.brand.id, name: a.brand.name, logoUrl: a.brand.logoUrl ?? null, verified: a.brand.verified })),
      createdAt: row.createdAt.toISOString(),
    };
  }

  async getPage(user: AuthUser | undefined, slug: string): Promise<BrandPageDto> {
    return this.toPageDto(await this.pageBySlug(slug), user?.userId);
  }

  async pageCampaigns(user: AuthUser | undefined, slug: string, query: CursorQuery): Promise<CursorList<FeedItem>> {
    const page = await this.pageBySlug(slug);
    return this.feedPage(user, { pageId: page.id }, query);
  }

  async follow(user: AuthUser, slug: string): Promise<{ following: true; followersCount: number }> {
    const page = await this.pageBySlug(slug);
    await this.boosts?.autoConversion(user.userId, 'page', page.id).catch(() => undefined);
    const count = await this.prisma.$transaction(async (tx) => {
      const created = await tx.pageFollow.createMany({ data: [{ pageId: page.id, userId: user.userId }], skipDuplicates: true });
      if (created.count) await tx.brandPage.update({ where: { id: page.id }, data: { followersCount: { increment: 1 } } });
      return (await tx.brandPage.findUniqueOrThrow({ where: { id: page.id }, select: { followersCount: true } })).followersCount;
    });
    return { following: true, followersCount: count };
  }

  async unfollow(user: AuthUser, slug: string): Promise<{ following: false; followersCount: number }> {
    const page = await this.pageBySlug(slug);
    const count = await this.prisma.$transaction(async (tx) => {
      const removed = await tx.pageFollow.deleteMany({ where: { pageId: page.id, userId: user.userId } });
      if (removed.count) await tx.brandPage.updateMany({ where: { id: page.id, followersCount: { gt: 0 } }, data: { followersCount: { decrement: 1 } } });
      return (await tx.brandPage.findUniqueOrThrow({ where: { id: page.id }, select: { followersCount: true } })).followersCount;
    });
    return { following: false, followersCount: count };
  }

  async following(user: AuthUser, query: { page?: string; pageSize?: string }) {
    const { page, pageSize, skip } = parsePage(query);
    const where = { userId: user.userId, page: this.pageVisibleWhere() };
    const [rows, total] = await Promise.all([
      this.prisma.pageFollow.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: pageSize, select: { page: { select: PAGE_SUMMARY_SELECT } } }),
      this.prisma.pageFollow.count({ where }),
    ]);
    return toPage(rows.map((r) => toPageSummary(r.page)), total, page, pageSize);
  }

  private async managedRow(brandId: string, pageId: string): Promise<{ row: PageDetailRow; role: PageRoleKey }> {
    const row = await this.prisma.brandPage.findFirst({ where: { id: pageId, deletedAt: null, status: { not: 'terminated' } }, select: PAGE_DETAIL_SELECT });
    const link = row?.accounts.find((a) => a.brandId === brandId);
    if (!row || !link) throw AppError.notFound('Page');
    return { row, role: link.role };
  }

  private async toManaged(row: PageDetailRow, role: PageRoleKey, userId: string): Promise<BrandPageManagedDto> {
    return {
      ...(await this.toPageDto(row, userId)),
      myRole: role,
      accounts: row.accounts
        .filter((a) => !a.brand.deletedAt)
        .map((a) => ({ brandId: a.brandId, name: a.brand.name, logoUrl: a.brand.logoUrl ?? null, role: a.role, addedAt: a.addedAt.toISOString() })),
    };
  }

  async managedPage(user: AuthUser, pageId: string): Promise<BrandPageManagedDto> {
    const actor = requireBrand(user);
    const { row, role } = await this.managedRow(actor.brandId, pageId);
    return this.toManaged(row, role, user.userId);
  }

  async listManaged(user: AuthUser): Promise<{ data: BrandPageManagedDto[] }> {
    const actor = requireBrand(user);
    const rows = await this.prisma.brandPage.findMany({
      where: { deletedAt: null, accounts: { some: { brandId: actor.brandId } } },
      orderBy: { createdAt: 'asc' },
      select: PAGE_DETAIL_SELECT,
    });
    return {
      data: await Promise.all(rows.map((r) => this.toManaged(r, r.accounts.find((a) => a.brandId === actor.brandId)!.role, user.userId))),
    };
  }

  private async scanOptions(website: string | null | undefined, socials: PageSocials | undefined) {
    let host: string[] = [];
    try {
      host = website ? [new URL(website).hostname.replace(/^www\./, '')] : [];
    } catch {
      host = [];
    }
    return { allowDomains: host, allowHandles: Object.values(socials ?? {}).filter((v): v is string => typeof v === 'string') };
  }

  private async assertCategory(key: string): Promise<void> {
    if (!(await this.prisma.category.count({ where: { key } }))) throw AppError.badRequest('VALIDATION_FAILED', 'Unknown category');
  }

  async assertNameFree(name: string, exceptId?: string): Promise<string> {
    const nameKey = pageNameKey(name);
    const clash = await this.prisma.brandPage.findFirst({ where: { nameKey, kind: 'master', deletedAt: null, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
    if (clash) throw AppError.conflict('NAME_RESERVED', 'This name is reserved for an official master page', { name });
    return nameKey;
  }

  async create(user: AuthUser, body: PageCreateBody, ip?: string): Promise<BrandPageManagedDto> {
    const actor = requireBrand(user, BRAND_PROFILE_EDITOR_ROLES);
    await this.assertCategory(body.categoryKey);
    const nameKey = await this.assertNameFree(body.name);
    const id = randomUUID();
    const slug = body.slug ?? (await this.freeSlug(slugify(body.name)));
    const options = await this.scanOptions(body.website, body.socials);
    const bio = body.bio !== undefined ? this.moderation.inspect(body.bio, options).text : null;
    const logo = body.logoKey ? await this.media.attachPublic(user.userId, body.logoKey, 'brand_logo', 'brand_page', id) : null;
    const cover = body.coverKey ? await this.media.attachPublic(user.userId, body.coverKey, 'campaign_cover', 'brand_page', id) : null;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.brandPage.create({
          data: {
            id,
            slug,
            name: body.name,
            nameKey,
            isTest: isTestLabel(body.name) || isTestLabel(slug) || (await this.prisma.brand.count({ where: { id: actor.brandId, isTest: true } })) > 0,
            categoryKey: body.categoryKey,
            bio,
            website: body.website ?? null,
            socials: body.socials ?? {},
            logoKey: logo?.key ?? null,
            logoUrl: logo?.url ?? null,
            coverKey: cover?.key ?? null,
            coverUrl: cover?.url ?? null,
          },
        });
        await tx.brandPageAccount.create({ data: { pageId: id, brandId: actor.brandId, role: 'owner', addedById: user.userId } });
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err)) throw AppError.conflict('SLUG_TAKEN', 'This page handle is already taken', { slug });
      throw err;
    }
    await this.audit.record({ actorId: user.userId, action: 'brand_page.create', entityType: 'brand_page', entityId: id, ip, after: { slug, brandId: actor.brandId } });
    return this.managedPage(user, id);
  }

  async update(user: AuthUser, pageId: string, body: PageUpdateBody, ip?: string): Promise<BrandPageManagedDto> {
    const actor = requireBrand(user, BRAND_PROFILE_EDITOR_ROLES);
    const { row, role } = await this.managedRow(actor.brandId, pageId);
    if (role === 'analyst') throw new AppError('PAGE_ROLE_FORBIDDEN', 'Analysts cannot edit this page', 403);
    if (body.categoryKey) await this.assertCategory(body.categoryKey);
    const nameKey = body.name !== undefined ? await this.assertNameFree(body.name, pageId) : undefined;
    const website = body.website !== undefined ? body.website : row.website;
    const options = await this.scanOptions(website, body.socials ?? (row.socials as PageSocials));
    const existing = await this.prisma.brandPage.findUniqueOrThrow({ where: { id: pageId }, select: { logoKey: true, coverKey: true } });
    let logo: { key: string | null; url: string | null } | undefined;
    if (body.logoKey === null) logo = { key: null, url: null };
    else if (body.logoKey && body.logoKey !== existing.logoKey) logo = await this.media.attachPublic(user.userId, body.logoKey, 'brand_logo', 'brand_page', pageId);
    let cover: { key: string | null; url: string | null } | undefined;
    if (body.coverKey === null) cover = { key: null, url: null };
    else if (body.coverKey && body.coverKey !== existing.coverKey) cover = await this.media.attachPublic(user.userId, body.coverKey, 'campaign_cover', 'brand_page', pageId);
    try {
      await this.prisma.brandPage.update({
        where: { id: pageId },
        data: {
          ...(body.name !== undefined ? { name: body.name, nameKey } : {}),
          ...(body.slug !== undefined ? { slug: body.slug } : {}),
          ...(body.categoryKey !== undefined ? { categoryKey: body.categoryKey } : {}),
          ...(body.bio !== undefined ? { bio: body.bio === null ? null : this.moderation.inspect(body.bio, options).text } : {}),
          ...(body.website !== undefined ? { website: body.website } : {}),
          ...(body.socials !== undefined ? { socials: body.socials } : {}),
          ...(logo ? { logoKey: logo.key, logoUrl: logo.url } : {}),
          ...(cover ? { coverKey: cover.key, coverUrl: cover.url } : {}),
        },
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err)) throw AppError.conflict('SLUG_TAKEN', 'This page handle is already taken', { slug: body.slug });
      throw err;
    }
    if (logo && existing.logoKey && existing.logoKey !== logo.key) await this.media.release(existing.logoKey);
    if (cover && existing.coverKey && existing.coverKey !== cover.key) await this.media.release(existing.coverKey);
    await this.audit.record({ actorId: user.userId, action: 'brand_page.update', entityType: 'brand_page', entityId: pageId, ip, after: { fields: Object.keys(body) } });
    return this.managedPage(user, pageId);
  }

  private async requireOwner(user: AuthUser, pageId: string) {
    const actor = requireBrand(user, BRAND_PROFILE_EDITOR_ROLES);
    const { role } = await this.managedRow(actor.brandId, pageId);
    if (role !== 'owner') throw new AppError('PAGE_ROLE_FORBIDDEN', 'Only page owners can manage page accounts', 403);
    return actor;
  }

  async addAccount(user: AuthUser, pageId: string, body: PageAccountBody, ip?: string): Promise<BrandPageManagedDto> {
    await this.requireOwner(user, pageId);
    const brand = await this.prisma.brand.findFirst({ where: { id: body.brandId, deletedAt: null }, select: { id: true } });
    if (!brand) throw AppError.notFound('Brand');
    if (body.role === 'editor') await this.assertKeepsOwner(pageId, body.brandId);
    await this.prisma.brandPageAccount.upsert({
      where: { pageId_brandId: { pageId, brandId: body.brandId } },
      create: { pageId, brandId: body.brandId, role: body.role, addedById: user.userId },
      update: { role: body.role },
    });
    await this.audit.record({ actorId: user.userId, action: 'brand_page.account_set', entityType: 'brand_page', entityId: pageId, ip, after: body });
    return this.managedPage(user, pageId);
  }

  async removeAccount(user: AuthUser, pageId: string, brandId: string, ip?: string): Promise<BrandPageManagedDto> {
    const actor = await this.requireOwner(user, pageId);
    if (brandId === actor.brandId) throw AppError.conflict('CANNOT_REMOVE_SELF', 'Ask another owner account to remove your brand from this page');
    await this.assertKeepsOwner(pageId, brandId);
    await this.prisma.brandPageAccount.deleteMany({ where: { pageId, brandId } });
    await this.audit.record({ actorId: user.userId, action: 'brand_page.account_remove', entityType: 'brand_page', entityId: pageId, ip, after: { brandId } });
    return this.managedPage(user, pageId);
  }

  private async assertKeepsOwner(pageId: string, brandId: string): Promise<void> {
    const others = await this.prisma.brandPageAccount.count({ where: { pageId, role: 'owner', brandId: { not: brandId } } });
    if (!others) throw AppError.conflict('LAST_OWNER', 'A page needs at least one owner account');
  }

  private async freeSlug(base: string): Promise<string> {
    const taken = new Set(
      (await this.prisma.brandPage.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((r) => r.slug),
    );
    if (!taken.has(base)) return base;
    for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  }
}
