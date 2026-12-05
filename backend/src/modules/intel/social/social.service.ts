import { Injectable, Logger } from '@nestjs/common';
import type { SocialPlatform } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { AppError } from '../../../common/errors.js';
import { IntelConfig } from '../intel.config.js';
import { randomCode, signState, verifyState, type MetaSignedRequest, type OAuthStatePayload } from '../lib/signed.js';
import { tierForFollowers } from '../lib/tiers.js';
import { GraphApiError, InstagramClient } from './instagram.client.js';
import { YouTubeClient } from './youtube.client.js';
import { TokenVaultService, IG_REFRESH_WINDOW_MS } from './token-vault.service.js';

export interface SocialAccountDto {
  platform: SocialPlatform;
  username: string;
  connected: boolean;
  status: 'active' | 'reauth_required' | 'disconnected';
  followers?: number;
  lastSyncedAt?: string;
}

const PLATFORMS: readonly SocialPlatform[] = ['instagram', 'youtube'];

export function assertPlatform(p: string): SocialPlatform {
  if (!(PLATFORMS as readonly string[]).includes(p)) {
    throw new AppError('UNSUPPORTED_PLATFORM', `Unsupported platform '${p}'`, 400, { allowed: PLATFORMS });
  }
  return p as SocialPlatform;
}

@Injectable()
export class SocialService {
  private readonly logger = new Logger(SocialService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: IntelConfig,
    private readonly instagram: InstagramClient,
    private readonly youtube: YouTubeClient,
    private readonly vault: TokenVaultService,
    private readonly queue: QueueService,
  ) {}

  connect(creatorId: string | undefined, userId: string, platform: SocialPlatform, client: 'app' | 'web'): { authUrl: string } {
    if (!creatorId) throw new AppError('CREATOR_PROFILE_REQUIRED', 'Creator profile required', 403);
    const state = signState({ p: platform, c: creatorId, u: userId, r: client }, this.config.stateSecret);
    if (platform === 'instagram') {
      if (!this.config.instagramConfigured) throw new AppError('INTEGRATION_NOT_CONFIGURED', 'Instagram login is not configured', 503);
      return { authUrl: this.instagram.authorizeUrl(state) };
    }
    if (!this.config.youtubeOauthConfigured) throw new AppError('INTEGRATION_NOT_CONFIGURED', 'YouTube login is not configured', 503);
    return { authUrl: this.youtube.authorizeUrl(state) };
  }

  async handleCallback(
    platform: SocialPlatform,
    query: { code?: string; state?: string; error?: string; error_description?: string; error_reason?: string },
  ): Promise<string> {
    const state = query.state ? verifyState(query.state, this.config.stateSecret) : null;
    const client = state?.r ?? 'app';
    if (!state || state.p !== platform) return this.redirect(client, platform, 'error', 'invalid_state');
    if (query.error || !query.code) {
      return this.redirect(client, platform, 'error', query.error_reason ?? query.error ?? 'access_denied');
    }
    try {
      if (platform === 'instagram') await this.completeInstagram(state, query.code);
      else await this.completeYouTube(state, query.code);
      return this.redirect(client, platform, 'connected');
    } catch (err) {
      const code = err instanceof AppError ? ((err as unknown as { code?: string }).code ?? 'connect_failed') : 'connect_failed';
      this.logger.warn(`${platform} callback failed for creator ${state.c}: ${(err as Error).message}`);
      return this.redirect(client, platform, 'error', String(code).toLowerCase());
    }
  }

  private redirect(client: 'app' | 'web', platform: SocialPlatform, status: 'connected' | 'error', reason?: string): string {
    const base = client === 'web' ? `${this.config.publicWebUrl}/settings/socials/` : this.config.appDeepLink;
    const u = new URL(base);
    u.searchParams.set('platform', platform);
    u.searchParams.set('status', status);
    if (reason) u.searchParams.set('reason', reason.slice(0, 64));
    return u.toString();
  }

  private async assertNotLinkedElsewhere(platform: SocialPlatform, externalId: string, creatorId: string): Promise<void> {
    const other = await this.prisma.socialAccount.findFirst({
      where: { platform, externalId, NOT: { creatorId }, status: { not: 'disconnected' } },
      select: { id: true },
    });
    if (other) throw new AppError('ACCOUNT_LINKED_ELSEWHERE', 'This account is already linked to another creator', 409);
  }

  private async completeInstagram(state: OAuthStatePayload, code: string): Promise<void> {
    const short = await this.instagram.exchangeCode(code);
    const long = await this.instagram.exchangeLongLived(short.accessToken);
    const profile = await this.instagram.me(long.accessToken, `pending:${state.c}`);
    const externalId = String(profile.user_id ?? profile.id ?? short.userId);
    if (profile.account_type && !['BUSINESS', 'MEDIA_CREATOR'].includes(profile.account_type)) {
      throw new AppError('IG_PROFESSIONAL_ACCOUNT_REQUIRED', 'Switch to a Creator or Business account', 400);
    }
    await this.assertNotLinkedElsewhere('instagram', externalId, state.c);
    const account = await this.upsertAccount(state.c, 'instagram', {
      externalId,
      username: profile.username,
      displayName: profile.name ?? null,
      accountType: profile.account_type ?? null,
      profilePictureUrl: profile.profile_picture_url ?? null,
      profileUrl: `${this.config.instagramOauthBase}/${profile.username}/`,
      followers: profile.followers_count ?? null,
      following: profile.follows_count ?? null,
      mediaCount: profile.media_count ?? null,
      uploadsPlaylistId: null,
      scopes: short.permissions.length ? short.permissions : this.config.instagramScopes,
    });
    await this.vault.store(account.id, {
      platform: 'instagram',
      accessToken: long.accessToken,
      expiresAt: new Date(Date.now() + long.expiresIn * 1000),
      scopes: short.permissions.length ? short.permissions : this.config.instagramScopes,
    });
    await this.afterConnect(account.id, state.c, profile.followers_count ?? null, profile.follows_count ?? null, profile.media_count ?? null, 'instagram');
  }

  private async completeYouTube(state: OAuthStatePayload, code: string): Promise<void> {
    const tokens = await this.youtube.exchangeCode(code);
    const missing = this.config.youtubeScopes.filter((s) => tokens.scopes.length && !tokens.scopes.includes(s));
    if (missing.length) throw new AppError('YT_SCOPES_MISSING', 'Required YouTube permissions were not granted', 400, { missing });
    const channel = await this.youtube.myChannel(tokens.accessToken);
    if (!channel) throw new AppError('YT_NO_CHANNEL', 'No YouTube channel found for this Google account', 400);
    await this.assertNotLinkedElsewhere('youtube', channel.id, state.c);
    const subs = channel.statistics?.hiddenSubscriberCount ? null : Number(channel.statistics?.subscriberCount ?? 0);
    const handle = channel.snippet?.customUrl ?? channel.snippet?.title ?? channel.id;
    const account = await this.upsertAccount(state.c, 'youtube', {
      externalId: channel.id,
      username: handle.replace(/^@/, ''),
      displayName: channel.snippet?.title ?? null,
      accountType: 'channel',
      profilePictureUrl: channel.snippet?.thumbnails?.high?.url ?? channel.snippet?.thumbnails?.default?.url ?? null,
      profileUrl: `https://www.youtube.com/channel/${channel.id}`,
      followers: subs,
      following: null,
      mediaCount: Number(channel.statistics?.videoCount ?? 0),
      uploadsPlaylistId: channel.contentDetails?.relatedPlaylists?.uploads ?? null,
      scopes: tokens.scopes.length ? tokens.scopes : this.config.youtubeScopes,
    });
    await this.vault.store(account.id, {
      platform: 'youtube',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
      scopes: tokens.scopes.length ? tokens.scopes : this.config.youtubeScopes,
    });
    await this.afterConnect(account.id, state.c, subs, null, Number(channel.statistics?.videoCount ?? 0), 'youtube');
  }

  private async upsertAccount(
    creatorId: string,
    platform: SocialPlatform,
    d: {
      externalId: string;
      username: string;
      displayName: string | null;
      accountType: string | null;
      profilePictureUrl: string | null;
      profileUrl: string;
      followers: number | null;
      following: number | null;
      mediaCount: number | null;
      uploadsPlaylistId: string | null;
      scopes: string[];
    },
  ) {
    const now = new Date();
    const data = {
      username: d.username,
      externalId: d.externalId,
      displayName: d.displayName,
      accountType: d.accountType,
      profilePictureUrl: d.profilePictureUrl,
      profileUrl: d.profileUrl,
      followers: d.followers,
      following: d.following,
      mediaCount: d.mediaCount,
      uploadsPlaylistId: d.uploadsPlaylistId,
      scopes: d.scopes,
      connected: true,
      status: 'active' as const,
      connectedAt: now,
      disconnectedAt: null,
      lastSyncError: null,
      reauthNotifiedAt: null,
    };
    return this.prisma.socialAccount.upsert({
      where: { creatorId_platform: { creatorId, platform } },
      create: { creatorId, platform, ...data },
      update: data,
    });
  }

  private async afterConnect(
    socialAccountId: string,
    creatorId: string,
    followers: number | null,
    following: number | null,
    mediaCount: number | null,
    platform: SocialPlatform,
  ): Promise<void> {
    if (followers !== null) {
      await this.prisma.profileSnapshot.create({
        data: { socialAccountId, creatorId, platform, followers, following, mediaCount },
      });
      const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
      await this.prisma.followerDaily.upsert({
        where: { socialAccountId_date: { socialAccountId, date: today } },
        create: { socialAccountId, date: today, creatorId, platform, followers, following, mediaCount },
        update: { followers, following, mediaCount },
      });

      if (platform === 'instagram') {
        await this.prisma.creator.update({ where: { id: creatorId }, data: { followers, tier: tierForFollowers(followers) } });
      }
    }
    await this.prisma.socialAccount.update({ where: { id: socialAccountId }, data: { lastSyncedAt: new Date() } });
    await this.queue.enqueue('metrics', 'profile-sync', { socialAccountId }, { jobId: `profile-sync-${socialAccountId}-connect-${Date.now()}` });
  }

  async list(creatorId: string | undefined): Promise<SocialAccountDto[]> {
    if (!creatorId) throw new AppError('CREATOR_PROFILE_REQUIRED', 'Creator profile required', 403);
    const rows = await this.prisma.socialAccount.findMany({ where: { creatorId }, orderBy: { platform: 'asc' } });
    return rows.map((r) => ({
      platform: r.platform as SocialPlatform,
      username: r.username,
      connected: r.connected && r.status !== 'disconnected',
      status: r.status as SocialAccountDto['status'],
      ...(r.followers !== null ? { followers: r.followers } : {}),
      ...(r.lastSyncedAt ? { lastSyncedAt: r.lastSyncedAt.toISOString() } : {}),
    }));
  }

  async disconnect(creatorId: string | undefined, platform: SocialPlatform): Promise<{ ok: true }> {
    if (!creatorId) throw new AppError('CREATOR_PROFILE_REQUIRED', 'Creator profile required', 403);
    const account = await this.prisma.socialAccount.findUnique({ where: { creatorId_platform: { creatorId, platform } } });
    if (!account) throw new AppError('NOT_FOUND', 'Social account not connected', 404);
    const removed = await this.vault.remove(account.id);
    if (platform === 'youtube' && (removed.refreshToken ?? removed.accessToken)) {
      await this.youtube.revoke((removed.refreshToken ?? removed.accessToken) as string).catch((e: Error) =>
        this.logger.warn(`Google revoke failed: ${e.message}`),
      );
    }
    await this.prisma.socialAccount.update({
      where: { id: account.id },
      data: { connected: false, status: 'disconnected', disconnectedAt: new Date() },
    });
    return { ok: true };
  }

  async linkYouTubeHandle(creatorId: string, handle: string): Promise<SocialAccountDto | null> {
    const channel = await this.youtube.channelByHandle(handle);
    if (!channel) return null;
    const existing = await this.prisma.socialAccount.findUnique({ where: { creatorId_platform: { creatorId, platform: 'youtube' } } });
    if (existing?.connected) return (await this.list(creatorId)).find((a) => a.platform === 'youtube') ?? null;
    const subs = channel.statistics?.hiddenSubscriberCount ? null : Number(channel.statistics?.subscriberCount ?? 0);
    const data = {
      username: (channel.snippet?.customUrl ?? handle).replace(/^@/, ''),
      externalId: channel.id,
      displayName: channel.snippet?.title ?? null,
      accountType: 'channel',
      profileUrl: `https://www.youtube.com/channel/${channel.id}`,
      followers: subs,
      mediaCount: Number(channel.statistics?.videoCount ?? 0),
      uploadsPlaylistId: channel.contentDetails?.relatedPlaylists?.uploads ?? null,
      connected: false,
      status: 'disconnected' as const,
    };
    await this.prisma.socialAccount.upsert({
      where: { creatorId_platform: { creatorId, platform: 'youtube' } },
      create: { creatorId, platform: 'youtube', ...data },
      update: data,
    });
    return (await this.list(creatorId)).find((a) => a.platform === 'youtube') ?? null;
  }

  async refreshExpiringTokens(): Promise<{ refreshed: number; failed: number; reauth: number }> {
    const horizon = new Date(Date.now() + IG_REFRESH_WINDOW_MS);
    const due = await this.prisma.oauthToken.findMany({
      where: {
        socialAccount: { platform: 'instagram', status: 'active' },
        OR: [{ refreshAfter: { lte: new Date() } }, { expiresAt: { lte: horizon } }],
      },
      select: { socialAccountId: true, accessTokenEnc: true, expiresAt: true, refreshedAt: true },
      take: 500,
    });
    let refreshed = 0;
    let failed = 0;
    let reauth = 0;
    for (const t of due) {
      if (t.expiresAt && t.expiresAt.getTime() <= Date.now()) {
        await this.vault.markReauthRequired(t.socialAccountId, 'Instagram token expired');
        reauth++;
        continue;
      }

      if (t.refreshedAt && Date.now() - t.refreshedAt.getTime() < 24 * 3_600_000) continue;
      try {
        const current = await this.vault.decrypt(t.accessTokenEnc);
        const next = await this.instagram.refreshLongLived(current);
        const account = await this.prisma.socialAccount.findUnique({ where: { id: t.socialAccountId }, select: { scopes: true } });
        await this.vault.store(t.socialAccountId, {
          platform: 'instagram',
          accessToken: next.accessToken,
          expiresAt: new Date(Date.now() + next.expiresIn * 1000),
          scopes: account?.scopes ?? this.config.instagramScopes,
        });
        refreshed++;
      } catch (e) {
        if (e instanceof GraphApiError && e.isAuthError) {
          await this.vault.markReauthRequired(t.socialAccountId, `Instagram token invalid (${e.code ?? e.status})`);
          reauth++;
        } else {
          failed++;
          await this.prisma.oauthToken.update({
            where: { socialAccountId: t.socialAccountId },
            data: { refreshFailCount: { increment: 1 }, refreshAfter: new Date(Date.now() + 6 * 3_600_000) },
          });
          this.logger.warn(`IG token refresh failed for ${t.socialAccountId}: ${(e as Error).message}`);
        }
      }
    }
    return { refreshed, failed, reauth };
  }

  async metaDeauthorize(req: MetaSignedRequest): Promise<number> {
    const accounts = await this.prisma.socialAccount.findMany({
      where: { platform: 'instagram', externalId: req.user_id },
      select: { id: true },
    });
    for (const a of accounts) {
      await this.vault.remove(a.id);
      await this.prisma.socialAccount.update({
        where: { id: a.id },
        data: { connected: false, status: 'disconnected', disconnectedAt: new Date(), lastSyncError: 'Deauthorized on Instagram' },
      });
    }
    return accounts.length;
  }

  async metaDataDeletion(req: MetaSignedRequest): Promise<{ url: string; confirmation_code: string }> {
    const confirmationCode = randomCode(10);
    const accounts = await this.prisma.socialAccount.findMany({
      where: { platform: 'instagram', externalId: req.user_id },
      select: { id: true },
    });
    const request = await this.prisma.metaDeletionRequest.create({
      data: { confirmationCode, platformUserId: req.user_id, accountsAffected: accounts.length },
    });
    for (const a of accounts) {
      await this.vault.remove(a.id);
      await this.prisma.$transaction([
        this.prisma.mediaPost.deleteMany({ where: { socialAccountId: a.id } }),
        this.prisma.profileSnapshot.deleteMany({ where: { socialAccountId: a.id } }),
        this.prisma.followerDaily.deleteMany({ where: { socialAccountId: a.id } }),
        this.prisma.socialAccount.update({
          where: { id: a.id },
          data: {
            connected: false,
            status: 'disconnected',
            disconnectedAt: new Date(),
            followers: null,
            following: null,
            mediaCount: null,
            profilePictureUrl: null,
            displayName: null,
            externalId: null,
            lastSyncError: 'Data deleted at user request (Meta)',
          },
        }),
      ]);
    }
    await this.prisma.metaDeletionRequest.update({
      where: { id: request.id },
      data: { status: 'completed', completedAt: new Date() },
    });
    return {
      url: `${this.config.publicApiUrl}/v1/webhooks/meta/data-deletion/status?code=${confirmationCode}`,
      confirmation_code: confirmationCode,
    };
  }

  async deletionStatus(code: string): Promise<{ confirmationCode: string; status: string; requestedAt: string; completedAt: string | null }> {
    const row = await this.prisma.metaDeletionRequest.findUnique({ where: { confirmationCode: code } });
    if (!row) throw new AppError('NOT_FOUND', 'Unknown confirmation code', 404);
    return {
      confirmationCode: row.confirmationCode,
      status: row.status,
      requestedAt: row.requestedAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    };
  }
}
