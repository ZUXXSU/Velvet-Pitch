import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { AppError } from '../../../common/errors.js';
import { extractHashtags, normalizeTag } from '../lib/hashtags.js';
import { round } from '../lib/stats.js';
import { toJson } from '../lib/http.js';
import { GraphApiError, InstagramClient } from '../social/instagram.client.js';

export interface HashtagsDto {
  yourTop: Array<{ tag: string; posts: number; avgViews: number; lift: number; lowEvidence: boolean }>;
  competitors: Array<{ tag: string; creators: number; avgViews: number; lift: number }>;
  trending: Array<{ tag: string; growth: number; region: string }>;
}

export interface HashtagResearchResult {
  tag: string;
  houseAccount: string;
  cached: boolean;
  summary: HashtagSummary;
  budget: { used: number; remaining: number; resetsAt: string | null };
}

interface HashtagSummary {
  topMedia: number;
  recentMedia24h: number;
  avgLikes: number;
  avgComments: number;
  mediaTypes: Record<string, number>;
  coTags: Array<{ tag: string; count: number }>;
  sampledAt: string;
}

const MATERIALIZED_VIEWS = ['mv_post_perf', 'mv_creator_tag_lift', 'mv_cohort_tag_lift', 'mv_tag_trending'] as const;
const WEEK_MS = 7 * 86_400_000;
const UNIQUE_TAG_CAP = 30;
const TAG_RE = /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]{0,99}$/u;

@Injectable()
export class HashtagService {
  private readonly logger = new Logger(HashtagService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly instagram: InstagramClient,
  ) {}

  async refreshViews(): Promise<{ refreshed: string[] }> {
    const refreshed: string[] = [];
    for (const view of MATERIALIZED_VIEWS) {
      try {
        await this.prisma.$executeRawUnsafe(`REFRESH MATERIALIZED VIEW CONCURRENTLY ${view}`);
      } catch (e) {
        this.logger.warn(`concurrent refresh of ${view} failed (${(e as Error).message}); retrying blocking refresh`);
        await this.prisma.$executeRawUnsafe(`REFRESH MATERIALIZED VIEW ${view}`);
      }
      refreshed.push(view);
    }
    return { refreshed };
  }

  async reindexCreatorHashtags(creatorId: string): Promise<number> {
    const posts = await this.prisma.mediaPost.findMany({ where: { creatorId }, select: { id: true, caption: true } });
    for (const p of posts) {
      const tags = extractHashtags(p.caption);
      await this.prisma.$transaction([
        this.prisma.mediaHashtag.deleteMany({ where: { mediaPostId: p.id } }),
        ...(tags.length ? [this.prisma.mediaHashtag.createMany({ data: tags.map((tag) => ({ mediaPostId: p.id, tag })), skipDuplicates: true })] : []),
      ]);
    }
    return posts.length;
  }

  async creatorHashtags(creatorId: string | undefined): Promise<HashtagsDto> {
    if (!creatorId) throw new AppError('CREATOR_PROFILE_REQUIRED', 'Creator profile required', 403);
    const account = await this.prisma.socialAccount.findFirst({
      where: { creatorId, status: { not: 'disconnected' } },
      orderBy: { platform: 'asc' },
      select: { cohortCategory: true, cohortTier: true, cohortLanguage: true },
    });
    const creator = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { categoryKey: true, tier: true } });
    const category = account?.cohortCategory ?? creator?.categoryKey ?? '*';
    const tier = account?.cohortTier ?? creator?.tier ?? '*';
    const language = account?.cohortLanguage ?? '*';

    const yourTop = await this.prisma.$queryRaw<Array<{ tag: string; n: number; avg_views: number | null; lift_shrunk: number; low_evidence: boolean }>>`
      SELECT tag, n, avg_views::float8 AS avg_views, lift_shrunk::float8 AS lift_shrunk, low_evidence
      FROM mv_creator_tag_lift
      WHERE creator_id = ${creatorId}::uuid
      ORDER BY lower_bound DESC
      LIMIT 15`;

    const used = await this.prisma.$queryRaw<Array<{ tag: string }>>`
      SELECT DISTINCT h.tag FROM media_hashtags h JOIN media_posts m ON m.id = h.media_post_id
      WHERE m.creator_id = ${creatorId}::uuid`;
    const usedSet = new Set(used.map((u) => u.tag));

    type CohortRow = { tag: string; creators: number; avg_views: number | null; lift_shrunk: number };
    let cohort: CohortRow[] = [];
    const levels: Array<[string, string, string, string]> = [
      ['ctl', category, tier, language],
      ['ct', category, tier, '*'],
      ['c', category, '*', '*'],
    ];
    for (const [level, c, t, l] of levels) {
      cohort = await this.prisma.$queryRaw<CohortRow[]>`
        SELECT tag, creators, avg_views::float8 AS avg_views, lift_shrunk::float8 AS lift_shrunk
        FROM mv_cohort_tag_lift
        WHERE level = ${level} AND category = ${c} AND tier = ${t} AND language = ${l}
        ORDER BY lift_shrunk DESC
        LIMIT 60`;
      if (cohort.filter((r) => !usedSet.has(r.tag)).length >= 5) break;
    }

    let trending = await this.prisma.$queryRaw<Array<{ tag: string; growth: number; region: string }>>`
      SELECT tag, growth::float8 AS growth, region FROM mv_tag_trending
      WHERE category = ${category} ORDER BY trend_z DESC LIMIT 15`;
    if (trending.length < 5) {
      trending = await this.prisma.$queryRaw<Array<{ tag: string; growth: number; region: string }>>`
        SELECT tag, growth::float8 AS growth, region FROM mv_tag_trending
        WHERE category = '*' ORDER BY trend_z DESC LIMIT 15`;
    }

    const lift = (shrunk: number) => round(Math.exp(Number(shrunk)) - 1, 4);
    return {
      yourTop: yourTop.map((r) => ({
        tag: r.tag,
        posts: Number(r.n),
        avgViews: Math.round(Number(r.avg_views ?? 0)),
        lift: lift(r.lift_shrunk),
        lowEvidence: Boolean(r.low_evidence),
      })),
      competitors: cohort
        .filter((r) => !usedSet.has(r.tag))
        .slice(0, 15)
        .map((r) => ({ tag: r.tag, creators: Number(r.creators), avgViews: Math.round(Number(r.avg_views ?? 0)), lift: lift(r.lift_shrunk) })),
      trending: trending.map((r) => ({ tag: r.tag, growth: round(Number(r.growth), 4), region: r.region })),
    };
  }

  async addHouseAccount(input: { label: string; igUserId: string; username: string; accessToken: string; tokenExpiresAt?: string | null }): Promise<{ id: string; label: string; username: string }> {
    const accessTokenEnc = await this.crypto.encrypt(input.accessToken);
    const row = await this.prisma.houseAccount.upsert({
      where: { igUserId: input.igUserId },
      create: {
        label: input.label,
        igUserId: input.igUserId,
        username: input.username,
        accessTokenEnc,
        tokenExpiresAt: input.tokenExpiresAt ? new Date(input.tokenExpiresAt) : null,
      },
      update: {
        label: input.label,
        username: input.username,
        accessTokenEnc,
        tokenExpiresAt: input.tokenExpiresAt ? new Date(input.tokenExpiresAt) : null,
        active: true,
      },
    });
    return { id: row.id, label: row.label, username: row.username };
  }

  async budget(): Promise<Array<{ id: string; label: string; username: string; active: boolean; used: number; remaining: number; resetsAt: string | null }>> {
    const accounts = await this.prisma.houseAccount.findMany({ orderBy: { createdAt: 'asc' } });
    const since = new Date(Date.now() - WEEK_MS);
    const out = [];
    for (const a of accounts) {
      const rows = await this.prisma.hashtagQuery.findMany({
        where: { houseAccountId: a.id, queriedAt: { gt: since } },
        select: { tag: true, queriedAt: true },
        orderBy: { queriedAt: 'asc' },
      });
      const used = new Set(rows.map((r) => r.tag)).size;
      const first = rows[0]?.queriedAt;
      out.push({
        id: a.id,
        label: a.label,
        username: a.username,
        active: a.active,
        used,
        remaining: Math.max(0, UNIQUE_TAG_CAP - used),
        resetsAt: first ? new Date(first.getTime() + WEEK_MS).toISOString() : null,
      });
    }
    return out;
  }

  async research(rawTag: string, requestedById: string): Promise<HashtagResearchResult> {
    const tag = normalizeTag(rawTag.trim());
    if (!TAG_RE.test(tag)) throw new AppError('VALIDATION_FAILED', 'Invalid hashtag', 400);
    const since = new Date(Date.now() - WEEK_MS);
    const accounts = await this.prisma.houseAccount.findMany({ where: { active: true }, orderBy: { createdAt: 'asc' } });
    if (!accounts.length) throw new AppError('NO_HOUSE_ACCOUNT', 'No active house account configured for hashtag research', 409);

    let chosen: (typeof accounts)[number] | null = null;
    let windowRow: { id: string; hashtagId: string | null } | null = null;
    for (const a of accounts) {
      const existing = await this.prisma.hashtagQuery.findFirst({
        where: { houseAccountId: a.id, tag, queriedAt: { gt: since } },
        select: { id: true, hashtagId: true },
      });
      if (existing) {
        chosen = a;
        windowRow = existing;
        break;
      }
    }
    if (!chosen) {
      for (const a of accounts) {
        const used = await this.prisma.hashtagQuery.findMany({
          where: { houseAccountId: a.id, queriedAt: { gt: since } },
          distinct: ['tag'],
          select: { tag: true },
        });
        if (used.length < UNIQUE_TAG_CAP) {
          chosen = a;
          break;
        }
      }
    }
    if (!chosen) throw new AppError('HASHTAG_QUOTA_EXHAUSTED', 'All house accounts used 30 unique hashtags in the last 7 days', 429);
    const house = chosen;

    const token = await this.crypto.decrypt(house.accessTokenEnc);
    try {
      const hashtagId = windowRow?.hashtagId ?? (await this.instagram.hashtagSearch(token, house.igUserId, tag));
      if (!hashtagId) throw new AppError('HASHTAG_NOT_FOUND', 'Hashtag not found on Instagram', 404);
      const [top, recent] = await Promise.all([
        this.instagram.hashtagMedia(token, house.igUserId, hashtagId, 'top_media'),
        this.instagram.hashtagMedia(token, house.igUserId, hashtagId, 'recent_media'),
      ]);
      const all = [...top, ...recent];
      const mediaTypes: Record<string, number> = {};
      const co = new Map<string, number>();
      for (const m of all) {
        const t = m.media_type ?? 'UNKNOWN';
        mediaTypes[t] = (mediaTypes[t] ?? 0) + 1;
        for (const h of extractHashtags(m.caption)) if (h !== tag) co.set(h, (co.get(h) ?? 0) + 1);
      }
      const avg = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);
      const summary: HashtagSummary = {
        topMedia: top.length,
        recentMedia24h: recent.length,
        avgLikes: Math.round(avg(all.map((m) => m.like_count ?? 0))),
        avgComments: Math.round(avg(all.map((m) => m.comments_count ?? 0))),
        mediaTypes,
        coTags: [...co.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([t, count]) => ({ tag: t, count })),
        sampledAt: new Date().toISOString(),
      };
      if (windowRow) {
        await this.prisma.hashtagQuery.update({
          where: { id: windowRow.id },
          data: { lastQueriedAt: new Date(), queryCount: { increment: 1 }, summary: toJson(summary), hashtagId },
        });
      } else {
        await this.prisma.hashtagQuery.create({
          data: { igAccountId: house.igUserId, houseAccountId: house.id, tag, hashtagId, requestedById, summary: toJson(summary) },
        });
      }
      const b = (await this.budget()).find((x) => x.id === house.id);
      return {
        tag,
        houseAccount: house.username,
        cached: Boolean(windowRow),
        summary,
        budget: { used: b?.used ?? 0, remaining: b?.remaining ?? 0, resetsAt: b?.resetsAt ?? null },
      };
    } catch (e) {
      if (e instanceof GraphApiError && e.isAuthError) {
        await this.prisma.houseAccount.update({ where: { id: house.id }, data: { active: false } });
        throw new AppError('HOUSE_ACCOUNT_REAUTH', `House account @${house.username} token is invalid`, 409);
      }
      if (e instanceof GraphApiError) throw new AppError('INSTAGRAM_API_ERROR', e.message, 502, { code: e.code });
      throw e;
    }
  }
}
