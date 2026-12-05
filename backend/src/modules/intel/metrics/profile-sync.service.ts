import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { IntelConfig } from '../intel.config.js';
import { extractHashtags, looksSponsored } from '../lib/hashtags.js';
import { dateInTz, dateOnly, mapLimit, toJson } from '../lib/http.js';
import { hashIdentifier } from '../lib/signed.js';
import { mean, round } from '../lib/stats.js';
import { tierForFollowers } from '../lib/tiers.js';
import { QuotaPausedError } from '../social/api-usage.service.js';
import { GraphApiError, InstagramClient, type IgMedia } from '../social/instagram.client.js';
import { ReauthRequiredError, TokenVaultService } from '../social/token-vault.service.js';
import { parseIsoDurationSec, YouTubeClient, type YtVideo } from '../social/youtube.client.js';

interface MediaAgg {
  postedAt: Date;
  views: number | null;
  reach: number | null;
  likes: number;
  comments: number;
  saves: number | null;
  shares: number | null;
}

interface SyncResult {
  socialAccountId: string;
  followers: number | null;
  postsAnalyzed: number;
  skipped?: string;
}

const IST = 'Asia/Kolkata';
const DAY = 86_400_000;
const RECENT_MEDIA = 25;
const ANALYZED_POSTS = 12;
const COMMENT_POSTS = 6;

@Injectable()
export class ProfileSyncService {
  private readonly logger = new Logger(ProfileSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: IntelConfig,
    private readonly instagram: InstagramClient,
    private readonly youtube: YouTubeClient,
    private readonly vault: TokenVaultService,
    private readonly queue: QueueService,
  ) {}

  async fanOutNightly(): Promise<{ enqueued: number }> {
    const accounts = await this.prisma.socialAccount.findMany({
      where: {
        OR: [
          { status: 'active', connected: true },
          { platform: 'youtube', externalId: { not: null }, connected: false },
        ],
      },
      select: { id: true },
    });
    const day = dateInTz(new Date(), IST);
    await mapLimit(accounts, 20, (a) =>
      this.queue.enqueue('metrics', 'profile-sync', { socialAccountId: a.id }, { jobId: `profile-sync-${a.id}-${day}` }),
    );
    return { enqueued: accounts.length };
  }

  async syncAccount(socialAccountId: string): Promise<SyncResult> {
    const account = await this.prisma.socialAccount.findUnique({
      where: { id: socialAccountId },
      include: { creator: { select: { id: true, categoryKey: true, tier: true, languages: { select: { languageCode: true }, take: 1 } } } },
    });
    if (!account) return { socialAccountId, followers: null, postsAnalyzed: 0, skipped: 'missing' };
    try {
      const result =
        account.platform === 'instagram'
          ? await this.syncInstagram(account.id, account.creatorId, account.externalId)
          : await this.syncYouTube(account.id, account.creatorId, account.externalId, account.uploadsPlaylistId, account.connected && account.status === 'active');
      await this.prisma.socialAccount.update({
        where: { id: account.id },
        data: {
          lastSyncedAt: new Date(),
          lastSyncError: null,
          cohortCategory: account.creator.categoryKey,
          cohortTier: result.followers !== null ? tierForFollowers(result.followers) : account.creator.tier,
          cohortLanguage: account.creator.languages[0]?.languageCode ?? null,
        },
      });
      return result;
    } catch (e) {
      if (e instanceof ReauthRequiredError) return { socialAccountId, followers: null, postsAnalyzed: 0, skipped: 'reauth_required' };
      if (e instanceof GraphApiError && e.isAuthError) {
        await this.vault.markReauthRequired(account.id, `Instagram token invalid (${e.code ?? e.status})`);
        return { socialAccountId, followers: null, postsAnalyzed: 0, skipped: 'reauth_required' };
      }
      if (e instanceof QuotaPausedError) return { socialAccountId, followers: null, postsAnalyzed: 0, skipped: 'quota_paused' };
      await this.prisma.socialAccount.update({
        where: { id: account.id },
        data: { lastSyncError: (e as Error).message.slice(0, 500) },
      });
      throw e;
    }
  }

  private async syncInstagram(accountId: string, creatorId: string, igUserId: string | null): Promise<SyncResult> {
    const token = await this.vault.getAccessToken(accountId);
    const profile = await this.instagram.me(token, accountId);
    const userId = String(profile.user_id ?? profile.id ?? igUserId ?? '');
    const followers = profile.followers_count ?? 0;

    const media: IgMedia[] = [];
    let after: string | undefined;
    while (media.length < RECENT_MEDIA) {
      const page = await this.instagram.mediaPage(token, accountId, after, RECENT_MEDIA);
      media.push(...page.data);
      if (!page.after) break;
      after = page.after;
    }
    const recent = media.slice(0, RECENT_MEDIA);
    const aggs: MediaAgg[] = [];
    const now = Date.now();

    for (const [idx, m] of recent.entries()) {
      const postedAt = m.timestamp ? new Date(m.timestamp) : new Date();
      const existing = await this.prisma.mediaPost.findUnique({
        where: { platform_externalId: { platform: 'instagram', externalId: m.id } },
        select: { id: true, insightsAt: true, views: true, reach: true, saves: true, shares: true },
      });
      const young = now - postedAt.getTime() < 60 * DAY;
      const staleInsights = !existing?.insightsAt || now - existing.insightsAt.getTime() > (young ? DAY : 7 * DAY) - 3_600_000;
      let views: number | null = existing?.views ?? null;
      let reach: number | null = existing?.reach ?? null;
      let saves: number | null = existing?.saves ?? null;
      let shares: number | null = existing?.shares ?? null;
      let insightsAt = existing?.insightsAt ?? null;
      if ((idx < ANALYZED_POSTS || young) && staleInsights && m.media_type !== 'CAROUSEL_ALBUM_CHILD') {
        try {
          const ins = await this.instagram.mediaInsights(token, accountId, m.id, m.media_product_type);
          views = ins.views;
          reach = ins.reach;
          saves = ins.saved;
          shares = ins.shares;
          insightsAt = new Date();
        } catch (e) {
          if (e instanceof GraphApiError && (e.isAuthError || e.isThrottle)) throw e;
          this.logger.debug(`insights unavailable for media ${m.id}: ${(e as Error).message}`);
        }
      }
      const data = {
        creatorId,
        socialAccountId: accountId,
        shortcode: m.shortcode ?? null,
        permalink: m.permalink ?? null,
        mediaType: m.media_product_type === 'REELS' ? 'REELS' : (m.media_type ?? null),
        postedAt,
        caption: m.caption ?? null,
        isSponsored: looksSponsored(m.caption),
        views: views ?? 0,
        reach,
        likes: m.like_count ?? 0,
        comments: m.comments_count ?? 0,
        saves,
        shares,
        insightsAt,
        capturedAt: new Date(),
      };
      const row = await this.prisma.mediaPost.upsert({
        where: { platform_externalId: { platform: 'instagram', externalId: m.id } },
        create: { platform: 'instagram', externalId: m.id, ...data },
        update: data,
        select: { id: true },
      });
      await this.replaceHashtags(row.id, extractHashtags(m.caption));
      if (idx < COMMENT_POSTS && (m.comments_count ?? 0) > 0) {
        try {
          const comments = await this.instagram.comments(token, accountId, m.id, 50);
          await this.storeComments(
            row.id,
            comments.map((c) => ({
              externalId: c.id,
              user: c.username ?? c.from?.username ?? c.from?.id ?? 'unknown',
              text: c.text ?? '',
              postedAt: c.timestamp ? new Date(c.timestamp) : postedAt,
            })),
          );
        } catch (e) {
          if (e instanceof GraphApiError && (e.isAuthError || e.isThrottle)) throw e;
        }
      }
      if (idx < ANALYZED_POSTS) {
        aggs.push({ postedAt, views, reach, likes: m.like_count ?? 0, comments: m.comments_count ?? 0, saves, shares });
      }
    }

    let accountInsights: Record<string, number> = {};
    const demographics: Record<string, Record<string, number>> = {};
    let netNewSeries: Array<{ date: string; value: number }> = [];
    if (userId) {
      accountInsights = await this.instagram.accountInsights(token, accountId, userId).catch(() => ({}));
      netNewSeries = await this.instagram.followerCountSeries(token, accountId, userId).catch(() => []);
      if (followers >= 100) {
        for (const breakdown of ['country', 'age', 'gender', 'city'] as const) {
          try {
            demographics[breakdown] = await this.instagram.followerDemographics(token, accountId, userId, breakdown);
          } catch (e) {
            if (e instanceof GraphApiError && (e.isAuthError || e.isThrottle)) throw e;
          }
        }
      }
    }

    await this.persistProfile({
      accountId,
      creatorId,
      platform: 'instagram',
      followers,
      following: profile.follows_count ?? null,
      mediaCount: profile.media_count ?? null,
      aggs,
      accountInsights,
      demographics,
      netNewSeries,
      extra: {
        username: profile.username,
        displayName: profile.name ?? null,
        accountType: profile.account_type ?? null,
        profilePictureUrl: profile.profile_picture_url ?? null,
        ...(userId ? { externalId: userId } : {}),
      },
    });
    return { socialAccountId: accountId, followers, postsAnalyzed: aggs.length };
  }

  private async syncYouTube(
    accountId: string,
    creatorId: string,
    channelId: string | null,
    uploadsPlaylistId: string | null,
    oauth: boolean,
  ): Promise<SyncResult> {
    const token = oauth ? await this.vault.getAccessToken(accountId).catch(() => null) : null;
    const channel = token ? await this.youtube.myChannel(token) : channelId ? (await this.youtube.channelsById([channelId]))[0] ?? null : null;
    if (!channel) return { socialAccountId: accountId, followers: null, postsAnalyzed: 0, skipped: 'channel_not_found' };
    const followers = channel.statistics?.hiddenSubscriberCount ? 0 : Number(channel.statistics?.subscriberCount ?? 0);
    const uploads = channel.contentDetails?.relatedPlaylists?.uploads ?? uploadsPlaylistId;
    const videoIds = uploads ? await this.youtube.recentUploads(uploads, RECENT_MEDIA, token ?? undefined) : [];
    const videos: YtVideo[] = videoIds.length ? await this.youtube.videos(videoIds, token ?? undefined) : [];
    videos.sort((a, b) => (b.snippet?.publishedAt ?? '').localeCompare(a.snippet?.publishedAt ?? ''));
    const aggs: MediaAgg[] = [];

    for (const [idx, v] of videos.entries()) {
      const postedAt = v.snippet?.publishedAt ? new Date(v.snippet.publishedAt) : new Date();
      const duration = parseIsoDurationSec(v.contentDetails?.duration);
      const caption = [v.snippet?.title, v.snippet?.description].filter(Boolean).join('\n');
      const views = Number(v.statistics?.viewCount ?? 0);
      const likes = Number(v.statistics?.likeCount ?? 0);
      const comments = Number(v.statistics?.commentCount ?? 0);
      const data = {
        creatorId,
        socialAccountId: accountId,
        permalink: `https://www.youtube.com/watch?v=${v.id}`,
        mediaType: duration !== null && duration <= 180 ? 'short' : 'video',
        postedAt,
        caption: caption || null,
        isSponsored: looksSponsored(caption),
        views,
        likes,
        comments,
        insightsAt: new Date(),
        capturedAt: new Date(),
      };
      const row = await this.prisma.mediaPost.upsert({
        where: { platform_externalId: { platform: 'youtube', externalId: v.id } },
        create: { platform: 'youtube', externalId: v.id, ...data },
        update: data,
        select: { id: true },
      });
      const tags = [...extractHashtags(caption), ...(v.snippet?.tags ?? []).map((t) => t.normalize('NFC').toLocaleLowerCase('en-IN').replace(/\s+/g, ''))];
      await this.replaceHashtags(row.id, [...new Set(tags.filter((t) => t.length > 0 && t.length <= 100))]);
      if (idx < 3 && comments > 0) {
        try {
          const threads = await this.youtube.commentThreads(v.id, 50);
          await this.storeComments(
            row.id,
            threads.map((c) => ({ externalId: c.id, user: c.author, text: c.text, postedAt: new Date(c.publishedAt) })),
          );
        } catch (e) {
          if (e instanceof QuotaPausedError) throw e;
        }
      }
      if (idx < ANALYZED_POSTS) aggs.push({ postedAt, views, reach: null, likes, comments, saves: null, shares: null });
    }

    const demographics: Record<string, Record<string, number>> = {};
    if (token) {
      const end = new Date().toISOString().slice(0, 10);
      const start = new Date(Date.now() - 90 * DAY).toISOString().slice(0, 10);
      try {
        const d = await this.youtube.channelDemographics(token, start, end);
        demographics['age'] = d.age;
        demographics['gender'] = d.gender;
        demographics['country'] = d.country;
      } catch (e) {
        this.logger.debug(`YT demographics unavailable: ${(e as Error).message}`);
      }
    }

    await this.persistProfile({
      accountId,
      creatorId,
      platform: 'youtube',
      followers,
      following: null,
      mediaCount: Number(channel.statistics?.videoCount ?? 0),
      aggs,
      accountInsights: { channelViews: Number(channel.statistics?.viewCount ?? 0) },
      demographics,
      netNewSeries: [],
      extra: {
        externalId: channel.id,
        displayName: channel.snippet?.title ?? null,
        uploadsPlaylistId: uploads ?? null,
        profilePictureUrl: channel.snippet?.thumbnails?.high?.url ?? channel.snippet?.thumbnails?.default?.url ?? null,
      },
    });
    return { socialAccountId: accountId, followers, postsAnalyzed: aggs.length };
  }

  private async replaceHashtags(mediaPostId: string, tags: string[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.mediaHashtag.deleteMany({ where: { mediaPostId } }),
      ...(tags.length ? [this.prisma.mediaHashtag.createMany({ data: tags.map((tag) => ({ mediaPostId, tag })), skipDuplicates: true })] : []),
    ]);
  }

  private async storeComments(mediaPostId: string, comments: Array<{ externalId: string; user: string; text: string; postedAt: Date }>): Promise<void> {
    if (!comments.length) return;
    await this.prisma.mediaCommentSample.createMany({
      data: comments.map((c) => ({
        mediaPostId,
        externalId: c.externalId,
        usernameHash: hashIdentifier(c.user, this.config.stateSecret),
        text: c.text.slice(0, 1000),
        postedAt: c.postedAt,
      })),
      skipDuplicates: true,
    });
  }

  private async persistProfile(p: {
    accountId: string;
    creatorId: string;
    platform: 'instagram' | 'youtube';
    followers: number;
    following: number | null;
    mediaCount: number | null;
    aggs: MediaAgg[];
    accountInsights: Record<string, number>;
    demographics: Record<string, Record<string, number>>;
    netNewSeries: Array<{ date: string; value: number }>;
    extra: {
      username?: string;
      displayName?: string | null;
      accountType?: string | null;
      profilePictureUrl?: string | null;
      externalId?: string;
      uploadsPlaylistId?: string | null;
    };
  }): Promise<void> {
    const perf = p.aggs.map((a) => (a.views && a.views > 0 ? a.views : a.reach)).filter((v): v is number => v !== null);
    const reach = p.aggs.map((a) => a.reach).filter((v): v is number => v !== null);
    const inter = p.aggs.map((a) => a.likes + a.comments + (a.saves ?? 0) + (a.shares ?? 0));
    const erFollowers = p.followers > 0 && inter.length ? ((mean(inter) ?? 0) / p.followers) * 100 : null;
    const erReachVals = p.aggs
      .map((a) => {
        const d = a.reach ?? (a.views && a.views > 0 ? a.views : null);
        return d && d > 0 ? (a.likes + a.comments + (a.saves ?? 0) + (a.shares ?? 0)) / d : null;
      })
      .filter((v): v is number => v !== null);
    const avgViews = mean(perf);
    const avgReach = mean(reach);

    await this.prisma.profileSnapshot.create({
      data: {
        socialAccountId: p.accountId,
        creatorId: p.creatorId,
        platform: p.platform,
        followers: p.followers,
        following: p.following,
        mediaCount: p.mediaCount,
        postsAnalyzed: p.aggs.length,
        avgViews: avgViews !== null ? Math.round(avgViews) : null,
        avgReach: avgReach !== null ? Math.round(avgReach) : null,
        avgLikes: p.aggs.length ? Math.round(mean(p.aggs.map((a) => a.likes)) ?? 0) : null,
        avgComments: p.aggs.length ? Math.round(mean(p.aggs.map((a) => a.comments)) ?? 0) : null,
        engagementRate: erFollowers !== null ? round(erFollowers, 2) : null,
        engagementRateReach: erReachVals.length ? round((mean(erReachVals) ?? 0) * 100, 2) : null,
        accountInsights: toJson(p.accountInsights),
        demographics: toJson(p.demographics),
      },
    });

    const today = dateOnly(dateInTz(new Date(), IST));
    const todayNet = p.netNewSeries.find((s) => s.date === dateInTz(new Date(Date.now() - DAY), IST))?.value ?? null;
    await this.prisma.followerDaily.upsert({
      where: { socialAccountId_date: { socialAccountId: p.accountId, date: today } },
      create: {
        socialAccountId: p.accountId,
        date: today,
        creatorId: p.creatorId,
        platform: p.platform,
        followers: p.followers,
        following: p.following,
        mediaCount: p.mediaCount,
        netNew: todayNet,
      },
      update: { followers: p.followers, following: p.following, mediaCount: p.mediaCount, netNew: todayNet, capturedAt: new Date() },
    });
    for (const s of p.netNewSeries) {
      await this.prisma.followerDaily.updateMany({
        where: { socialAccountId: p.accountId, date: dateOnly(s.date) },
        data: { netNew: s.value },
      });
    }

    await this.prisma.socialAccount.update({
      where: { id: p.accountId },
      data: { followers: p.followers, following: p.following, mediaCount: p.mediaCount, ...p.extra },
    });

    const primary =
      p.platform === 'instagram' ||
      !(await this.prisma.socialAccount.findFirst({
        where: { creatorId: p.creatorId, platform: 'instagram', connected: true, status: 'active' },
        select: { id: true },
      }));
    if (primary) {
      await this.prisma.creator.update({
        where: { id: p.creatorId },
        data: {
          followers: p.followers,
          tier: tierForFollowers(p.followers),
          ...(erFollowers !== null ? { engagementRate: round(erFollowers, 2) } : {}),
          ...(avgViews !== null ? { avgViews: Math.round(avgViews) } : {}),
        },
      });
    }
  }
}
