import { Injectable, Logger } from '@nestjs/common';
import type { SocialPlatform } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { IntelConfig } from '../intel.config.js';
import { jitterFor, nextPollAt, trackUntil } from '../lib/cadence.js';
import { dateInTz, dateOnly, mapLimit, toJson } from '../lib/http.js';
import { parsePostUrl, shortcodeToLegacyId } from '../lib/post-url.js';
import { expBackoffMs } from '../lib/rate-limit.js';
import { QuotaPausedError } from '../social/api-usage.service.js';
import { GraphApiError, InstagramClient, type IgMedia } from '../social/instagram.client.js';
import { ReauthRequiredError, TokenVaultService } from '../social/token-vault.service.js';
import { YouTubeClient, type YtVideo } from '../social/youtube.client.js';

export interface TrackPostJob {
  applicationId: string;
  url: string;
  submissionId?: string;
}

export interface PostMetricsDto {
  views: number;
  likes: number;
  comments: number;
  shares?: number;
  saves?: number;
  reach?: number;
  engagementRate: number;
  capturedAt: string;
  daily?: Array<{ date: string; views: number }>;
}

interface Snapshot {
  views: number;
  reach: number | null;
  likes: number;
  comments: number;
  shares: number | null;
  saves: number | null;
  totalInteractions: number | null;
  watchTimeMinutes: number | null;
  source: 'oauth' | 'public';
  raw: Record<string, unknown>;
  postedAt?: Date | null;
}

type TrackedPostRow = Awaited<ReturnType<PrismaService['trackedPost']['findUniqueOrThrow']>>;

const IST = 'Asia/Kolkata';
const HOUR = 3_600_000;
const MAX_RESOLVE_ATTEMPTS = 24;
const MAX_FAILS = 10;
const MAX_MEDIA_PAGES = 10;
const LOCK_MS = 10 * 60_000;

export function engagementRatePct(s: { likes: number; comments: number; shares: number | null; saves: number | null; reach: number | null; views: number }): number {
  const inter = s.likes + s.comments + (s.shares ?? 0) + (s.saves ?? 0);
  const denom = s.reach && s.reach > 0 ? s.reach : s.views;
  return denom > 0 ? Math.round((inter / denom) * 10_000) / 100 : 0;
}

@Injectable()
export class MetricsService {
  private readonly logger = new Logger(MetricsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: IntelConfig,
    private readonly instagram: InstagramClient,
    private readonly youtube: YouTubeClient,
    private readonly vault: TokenVaultService,
  ) {}

  async trackPost(job: TrackPostJob): Promise<{ trackedPostId: string; status: string }> {
    const parsed = parsePostUrl(job.url);
    if (!parsed) throw new AppError('UNSUPPORTED_POST_URL', 'Only Instagram post/reel and YouTube video URLs can be tracked', 400);
    const application = await this.prisma.application.findUnique({
      where: { id: job.applicationId },
      select: { id: true, creatorId: true, campaignId: true, campaign: { select: { brandId: true } } },
    });
    if (!application) throw new AppError('NOT_FOUND', 'Application not found', 404);
    const platform: SocialPlatform = parsed.platform;
    const account = await this.prisma.socialAccount.findUnique({
      where: { creatorId_platform: { creatorId: application.creatorId, platform } },
      include: { token: { select: { id: true } } },
    });
    const now = new Date();
    const existing = await this.prisma.trackedPost.findFirst({
      where: { applicationId: application.id, url: parsed.canonicalUrl },
    });
    const source = account?.token && account.status === 'active' ? 'oauth' : 'public';
    const base = {
      applicationId: application.id,
      campaignId: application.campaignId,
      brandId: application.campaign.brandId,
      creatorId: application.creatorId,
      socialAccountId: account?.id ?? null,
      platform,
      url: parsed.canonicalUrl,
      shortcode: parsed.platform === 'instagram' ? parsed.shortcode : null,
      videoId: parsed.platform === 'youtube' ? parsed.videoId : null,
      mediaType: parsed.platform === 'instagram' ? (parsed.kind === 'reel' ? 'REELS' : null) : parsed.kind === 'short' ? 'short' : 'video',
      source,
    };
    const post = existing
      ? await this.prisma.trackedPost.update({
          where: { id: existing.id },
          data: {
            ...base,
            ...(parsed.platform === 'youtube' ? { externalMediaId: parsed.videoId } : {}),
            status: existing.status === 'failed' ? 'pending' : existing.status,
            nextPollAt: now,
            failCount: 0,
          },
        })
      : await this.prisma.trackedPost.create({
          data: {
            ...base,
            externalMediaId: parsed.platform === 'youtube' ? parsed.videoId : null,
            status: 'pending',
            trackingStart: now,
            trackUntil: trackUntil(now),
            nextPollAt: now,
          },
        });
    await this.prisma.application.update({ where: { id: application.id }, data: { liveLink: parsed.canonicalUrl } });

    const status = await this.processOne(post.id);
    return { trackedPostId: post.id, status };
  }

  async pollDue(): Promise<{ polled: number; claimed: number }> {
    const now = new Date();
    const due = await this.prisma.trackedPost.findMany({
      where: {
        status: { in: ['pending', 'tracking'] },
        nextPollAt: { lte: now },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
      },
      orderBy: { nextPollAt: 'asc' },
      take: this.config.pollBatchSize,
      select: { id: true, platform: true, externalMediaId: true, status: true },
    });
    const claimed: typeof due = [];
    const lockUntil = new Date(now.getTime() + LOCK_MS);
    for (const p of due) {
      const r = await this.prisma.trackedPost.updateMany({
        where: { id: p.id, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
        data: { lockedUntil: lockUntil },
      });
      if (r.count === 1) claimed.push(p);
    }

    const ytIds = claimed.filter((p) => p.platform === 'youtube' && p.externalMediaId).map((p) => p.externalMediaId as string);
    const ytCache = new Map<string, YtVideo>();
    if (ytIds.length) {
      try {
        for (const v of await this.youtube.videos(ytIds)) ytCache.set(v.id, v);
      } catch (e) {
        if (!(e instanceof QuotaPausedError)) this.logger.warn(`YouTube batch fetch failed: ${(e as Error).message}`);
      }
    }
    let polled = 0;
    await mapLimit(claimed, this.config.pollConcurrency, async (p) => {
      const st = await this.processOne(p.id, ytCache);
      if (st === 'tracking' || st === 'completed') polled++;
    });
    return { polled, claimed: claimed.length };
  }

  async processOne(id: string, ytCache?: Map<string, YtVideo>): Promise<string> {
    const post = await this.prisma.trackedPost.findUnique({ where: { id } });
    if (!post) return 'missing';
    try {
      if (!post.externalMediaId && post.platform === 'youtube' && post.videoId) post.externalMediaId = post.videoId;
      if (!post.externalMediaId) {
        const resolved = await this.resolveInstagram(post);
        if (!resolved) return post.status;
        Object.assign(post, resolved);
      }
      const snap = post.platform === 'instagram' ? await this.fetchInstagram(post) : await this.fetchYouTube(post, ytCache);
      return await this.recordSnapshot(post, snap);
    } catch (e) {
      return this.handlePollError(post, e);
    } finally {
      await this.prisma.trackedPost.update({ where: { id }, data: { lockedUntil: null } }).catch(() => undefined);
    }
  }

  private async resolveInstagram(post: TrackedPostRow): Promise<Partial<TrackedPostRow> | null> {
    if (post.platform !== 'instagram' || !post.shortcode) return null;
    if (!post.socialAccountId) {
      const acc = await this.prisma.socialAccount.findUnique({
        where: { creatorId_platform: { creatorId: post.creatorId, platform: 'instagram' } },
        select: { id: true },
      });
      if (!acc) {
        await this.reschedule(post, 6 * HOUR, 'Instagram account not connected', { resolveAttempts: { increment: 1 } });
        return null;
      }
      post.socialAccountId = acc.id;
    }
    const token = await this.vault.getAccessToken(post.socialAccountId);
    const legacy = shortcodeToLegacyId(post.shortcode);
    let after: string | undefined;
    let match: IgMedia | undefined;
    for (let page = 0; page < MAX_MEDIA_PAGES && !match; page++) {
      const res = await this.instagram.mediaPage(token, post.socialAccountId, after);
      match = res.data.find(
        (m) =>
          m.shortcode === post.shortcode ||
          (m.permalink ?? '').includes(`/${post.shortcode}/`) ||
          (legacy !== null && m.legacy_instagram_media_id === legacy),
      );
      if (!res.after) break;
      after = res.after;
    }
    if (!match) {
      const attempts = post.resolveAttempts + 1;
      if (attempts >= MAX_RESOLVE_ATTEMPTS) {
        await this.prisma.trackedPost.update({
          where: { id: post.id },
          data: { status: 'unmatched', resolveAttempts: attempts, nextPollAt: null, failureReason: 'Post not found on the connected account' },
        });
      } else {
        await this.reschedule(post, HOUR, 'Post not yet visible on connected account', { resolveAttempts: attempts });
      }
      return null;
    }
    const postedAt = match.timestamp ? new Date(match.timestamp) : null;
    const update = {
      externalMediaId: match.id,
      socialAccountId: post.socialAccountId,
      mediaType: match.media_product_type ?? match.media_type ?? post.mediaType,
      postedAt,
      matchedAt: new Date(),
      trackUntil: trackUntil(postedAt ?? post.trackingStart),
      status: 'tracking' as const,
      source: 'oauth',
      failureReason: null,
    };

    const clash = await this.prisma.trackedPost.findFirst({
      where: { platform: 'instagram', externalMediaId: match.id, NOT: { id: post.id } },
      select: { id: true },
    });
    if (clash) {
      await this.prisma.trackedPost.update({
        where: { id: post.id },
        data: { status: 'failed', nextPollAt: null, failureReason: 'This post is already tracked for another application' },
      });
      return null;
    }
    await this.prisma.trackedPost.update({ where: { id: post.id }, data: update });
    return update;
  }

  private async fetchInstagram(post: TrackedPostRow): Promise<Snapshot> {
    if (!post.socialAccountId || !post.externalMediaId) throw new Error('Instagram post not resolved');
    const token = await this.vault.getAccessToken(post.socialAccountId);
    const [media, ins] = await Promise.all([
      this.instagram.media(token, post.socialAccountId, post.externalMediaId),
      this.instagram.mediaInsights(token, post.socialAccountId, post.externalMediaId, post.mediaType ?? undefined),
    ]);
    return {
      views: ins.views ?? 0,
      reach: ins.reach,
      likes: ins.likes ?? media.like_count ?? 0,
      comments: ins.comments ?? media.comments_count ?? 0,
      shares: ins.shares,
      saves: ins.saved,
      totalInteractions: ins.total_interactions,
      watchTimeMinutes: ins.ig_reels_avg_watch_time != null && ins.views ? (ins.ig_reels_avg_watch_time / 60_000) * ins.views : null,
      source: 'oauth',
      raw: { insights: ins.raw, like_count: media.like_count ?? null, comments_count: media.comments_count ?? null },
      postedAt: media.timestamp ? new Date(media.timestamp) : null,
    };
  }

  private async fetchYouTube(post: TrackedPostRow, ytCache?: Map<string, YtVideo>): Promise<Snapshot> {
    const videoId = post.externalMediaId ?? post.videoId;
    if (!videoId) throw new Error('YouTube video id missing');
    let video = ytCache?.get(videoId);
    if (!video) video = (await this.youtube.videos([videoId]))[0];
    if (!video) {
      throw new AppError('YT_VIDEO_NOT_FOUND', 'Video not found or private', 404);
    }
    const stats = video.statistics ?? {};
    const snap: Snapshot = {
      views: Number(stats.viewCount ?? 0),
      reach: null,
      likes: Number(stats.likeCount ?? 0),
      comments: Number(stats.commentCount ?? 0),
      shares: null,
      saves: null,
      totalInteractions: null,
      watchTimeMinutes: null,
      source: 'public',
      raw: { statistics: stats },
      postedAt: video.snippet?.publishedAt ? new Date(video.snippet.publishedAt) : null,
    };

    if (post.socialAccountId) {
      const acc = await this.prisma.socialAccount.findUnique({
        where: { id: post.socialAccountId },
        select: { externalId: true, status: true, connected: true },
      });
      if (acc?.connected && acc.status === 'active' && acc.externalId === video.snippet?.channelId) {
        try {
          const token = await this.vault.getAccessToken(post.socialAccountId);
          const start = (snap.postedAt ?? post.trackingStart).toISOString().slice(0, 10);
          const end = new Date().toISOString().slice(0, 10);
          const a = await this.youtube.videoAnalytics(token, videoId, start, end);
          if (a) {
            snap.shares = a.shares;
            snap.watchTimeMinutes = a.estimatedMinutesWatched;
            snap.source = 'oauth';
            snap.raw = { ...snap.raw, analytics: a };
          }
        } catch (e) {
          if (e instanceof ReauthRequiredError) this.logger.debug(`YT analytics skipped: ${e.message}`);
          else this.logger.warn(`YT analytics failed for ${videoId}: ${(e as Error).message}`);
        }
      }
    }
    if (post.status === 'pending') {
      await this.prisma.trackedPost.update({
        where: { id: post.id },
        data: {
          status: 'tracking',
          matchedAt: new Date(),
          externalMediaId: videoId,
          postedAt: snap.postedAt ?? null,
          trackUntil: trackUntil(snap.postedAt ?? post.trackingStart),
        },
      });
      post.status = 'tracking';
      post.postedAt = snap.postedAt ?? null;
    }
    return snap;
  }

  private async recordSnapshot(post: TrackedPostRow, snap: Snapshot): Promise<string> {
    const now = new Date();
    const engagementRate = engagementRatePct(snap);
    await this.prisma.postMetricSnapshot.create({
      data: {
        trackedPostId: post.id,
        views: snap.views,
        reach: snap.reach,
        likes: snap.likes,
        comments: snap.comments,
        shares: snap.shares,
        saves: snap.saves,
        totalInteractions: snap.totalInteractions,
        watchTimeMinutes: snap.watchTimeMinutes,
        engagementRate,
        source: snap.source,
        raw: toJson(snap.raw),
        capturedAt: now,
      },
    });
    const anchor = snap.postedAt ?? post.postedAt ?? post.trackingStart;
    const next = nextPollAt({ anchor, now, jitter: jitterFor(post.id) });
    const first = !post.firstMetricsAt;
    await this.prisma.trackedPost.update({
      where: { id: post.id },
      data: {
        status: next ? 'tracking' : 'completed',
        nextPollAt: next,
        lastPolledAt: now,
        pollCount: { increment: 1 },
        failCount: 0,
        failureReason: null,
        source: snap.source,
        ...(snap.postedAt && !post.postedAt ? { postedAt: snap.postedAt } : {}),
        ...(first ? { firstMetricsAt: now } : {}),
      },
    });
    if (first && post.applicationId) await this.markApplicationLive(post.applicationId, post.url);
    if (post.campaignId) await this.rollupCampaign(post.campaignId, post.brandId);
    return next ? 'tracking' : 'completed';
  }

  private async markApplicationLive(applicationId: string, url: string): Promise<void> {
    const app = await this.prisma.application.findUnique({ where: { id: applicationId }, select: { status: true } });
    if (!app || !['content_submitted', 'shortlisted'].includes(app.status)) return;
    await this.prisma.$transaction([
      this.prisma.application.update({ where: { id: applicationId }, data: { status: 'live', liveLink: url } }),
      this.prisma.applicationEvent.create({
        data: { applicationId, event: 'Live — first metrics captured', status: 'live', actorType: 'system' },
      }),
    ]);
  }

  async rollupCampaign(campaignId: string, brandId: string | null): Promise<void> {
    const rows = await this.prisma.$queryRaw<
      Array<{ posts: bigint; views: bigint | null; reach: bigint | null; likes: bigint | null; comments: bigint | null; shares: bigint | null; saves: bigint | null }>
    >`
      SELECT count(*)::bigint AS posts,
             sum(x.views)::bigint AS views, sum(COALESCE(x.reach, 0))::bigint AS reach,
             sum(x.likes)::bigint AS likes, sum(x.comments)::bigint AS comments,
             sum(COALESCE(x.shares, 0))::bigint AS shares, sum(COALESCE(x.saves, 0))::bigint AS saves
      FROM (
        SELECT DISTINCT ON (s.tracked_post_id) s.views, s.reach, s.likes, s.comments, s.shares, s.saves
        FROM post_metric_snapshots s
        JOIN tracked_posts t ON t.id = s.tracked_post_id
        WHERE t.campaign_id = ${campaignId}::uuid
        ORDER BY s.tracked_post_id, s.captured_at DESC
      ) x`;
    const r = rows[0];
    if (!r) return;
    const n = (v: bigint | null) => v ?? 0n;
    const engagement = n(r.likes) + n(r.comments) + n(r.shares) + n(r.saves);
    const date = dateOnly(dateInTz(new Date(), IST));
    const data = {
      posts: Number(r.posts),
      views: n(r.views),
      reach: n(r.reach),
      likes: n(r.likes),
      comments: n(r.comments),
      shares: n(r.shares),
      saves: n(r.saves),
      engagement,
      brandId,
    };
    await this.prisma.campaignMetricsDaily.upsert({
      where: { campaignId_date: { campaignId, date } },
      create: { campaignId, date, ...data },
      update: data,
    });
  }

  private async reschedule(post: TrackedPostRow, delayMs: number, reason: string, extra: Record<string, unknown> = {}): Promise<void> {
    await this.prisma.trackedPost.update({
      where: { id: post.id },
      data: { nextPollAt: new Date(Date.now() + delayMs), failureReason: reason, ...extra },
    });
  }

  private async handlePollError(post: TrackedPostRow, e: unknown): Promise<string> {
    if (e instanceof QuotaPausedError) {
      await this.reschedule(post, Math.max(60_000, e.until.getTime() - Date.now() + 60_000), `Quota paused (${e.provider})`);
      return post.status;
    }
    if (e instanceof ReauthRequiredError) {
      await this.reschedule(post, 6 * HOUR, 'Creator must reconnect the social account');
      return post.status;
    }
    if (e instanceof GraphApiError && e.isAuthError && post.socialAccountId) {
      await this.vault.markReauthRequired(post.socialAccountId, `Instagram token invalid (${e.code ?? e.status})`);
      await this.reschedule(post, 6 * HOUR, 'Creator must reconnect the social account');
      return post.status;
    }
    if (e instanceof GraphApiError && e.isThrottle) {
      await this.reschedule(post, 30 * 60_000, `Rate limited (code ${e.code})`);
      return post.status;
    }
    const fails = post.failCount + 1;
    const message = (e as Error).message?.slice(0, 500) ?? 'unknown error';
    if (fails >= MAX_FAILS) {
      await this.prisma.trackedPost.update({
        where: { id: post.id },
        data: { status: 'failed', failCount: fails, nextPollAt: null, failureReason: message },
      });
      this.logger.warn(`Tracked post ${post.id} failed permanently: ${message}`);
      return 'failed';
    }
    await this.reschedule(post, 5 * 60_000 + expBackoffMs(fails, 60_000, 6 * HOUR), message, { failCount: fails });
    return post.status;
  }

  async getApplicationMetrics(applicationId: string): Promise<PostMetricsDto | null> {
    const posts = await this.prisma.trackedPost.findMany({ where: { applicationId }, select: { id: true } });
    if (!posts.length) return null;
    const ids = posts.map((p) => p.id);
    const latest = await this.prisma.$queryRaw<
      Array<{ views: number; likes: number; comments: number; shares: number | null; saves: number | null; reach: number | null; captured_at: Date }>
    >`
      SELECT DISTINCT ON (tracked_post_id) views, likes, comments, shares, saves, reach, captured_at
      FROM post_metric_snapshots WHERE tracked_post_id = ANY(${ids}::uuid[])
      ORDER BY tracked_post_id, captured_at DESC`;
    if (!latest.length) return null;
    const sum = (f: (r: (typeof latest)[number]) => number | null) => latest.reduce((s, r) => s + (f(r) ?? 0), 0);
    const anyNum = (f: (r: (typeof latest)[number]) => number | null) => latest.some((r) => f(r) !== null);
    const totals = {
      views: sum((r) => r.views),
      likes: sum((r) => r.likes),
      comments: sum((r) => r.comments),
      shares: anyNum((r) => r.shares) ? sum((r) => r.shares) : null,
      saves: anyNum((r) => r.saves) ? sum((r) => r.saves) : null,
      reach: anyNum((r) => r.reach) ? sum((r) => r.reach) : null,
    };
    const daily = await this.prisma.$queryRaw<Array<{ date: string; views: bigint }>>`
      SELECT d.date, sum(d.views)::bigint AS views FROM (
        SELECT tracked_post_id, to_char(captured_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS date, max(views) AS views
        FROM post_metric_snapshots WHERE tracked_post_id = ANY(${ids}::uuid[])
        GROUP BY 1, 2
      ) d GROUP BY d.date ORDER BY d.date`;
    const capturedAt = latest.reduce((m, r) => (r.captured_at > m ? r.captured_at : m), latest[0]!.captured_at);
    return {
      views: totals.views,
      likes: totals.likes,
      comments: totals.comments,
      ...(totals.shares !== null ? { shares: totals.shares } : {}),
      ...(totals.saves !== null ? { saves: totals.saves } : {}),
      ...(totals.reach !== null ? { reach: totals.reach } : {}),
      engagementRate: engagementRatePct(totals),
      capturedAt: capturedAt.toISOString(),
      daily: daily.map((d) => ({ date: d.date, views: Number(d.views) })),
    };
  }

  async campaignPosts(campaignId: string): Promise<
    Array<{ trackedPostId: string; applicationId: string | null; creatorId: string; platform: string; url: string; status: string; postedAt: string | null; metrics: PostMetricsDto | null }>
  > {
    const posts = await this.prisma.trackedPost.findMany({
      where: { campaignId },
      orderBy: { createdAt: 'desc' },
      include: { snapshots: { orderBy: { capturedAt: 'desc' }, take: 1 } },
    });
    return posts.map((p) => {
      const s = p.snapshots[0];
      return {
        trackedPostId: p.id,
        applicationId: p.applicationId,
        creatorId: p.creatorId,
        platform: p.platform,
        url: p.url,
        status: p.status,
        postedAt: p.postedAt?.toISOString() ?? null,
        metrics: s
          ? {
              views: s.views,
              likes: s.likes,
              comments: s.comments,
              ...(s.shares !== null ? { shares: s.shares } : {}),
              ...(s.saves !== null ? { saves: s.saves } : {}),
              ...(s.reach !== null ? { reach: s.reach } : {}),
              engagementRate: s.engagementRate,
              capturedAt: s.capturedAt.toISOString(),
            }
          : null,
      };
    });
  }
}
