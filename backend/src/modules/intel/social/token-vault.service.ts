import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { YouTubeApiError, YouTubeClient } from './youtube.client.js';

const DAY = 86_400_000;
export const IG_REFRESH_WINDOW_MS = 15 * DAY;

export class ReauthRequiredError extends Error {
  constructor(readonly socialAccountId: string, reason: string) {
    super(reason);
    this.name = 'ReauthRequiredError';
  }
}

export interface StoreTokenInput {
  accessToken: string;
  refreshToken?: string | null;
  expiresAt: Date | null;
  scopes: string[];
  platform: 'instagram' | 'youtube';
}

@Injectable()
export class TokenVaultService {
  private readonly logger = new Logger(TokenVaultService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly youtube: YouTubeClient,
    private readonly notifications: NotificationService,
  ) {}

  refreshAfterFor(platform: 'instagram' | 'youtube', expiresAt: Date | null): Date | null {
    if (platform !== 'instagram' || !expiresAt) return null;
    return new Date(Math.max(Date.now() + DAY, expiresAt.getTime() - IG_REFRESH_WINDOW_MS));
  }

  async store(socialAccountId: string, input: StoreTokenInput): Promise<void> {
    const accessTokenEnc = await this.crypto.encrypt(input.accessToken);
    const refreshTokenEnc = input.refreshToken ? await this.crypto.encrypt(input.refreshToken) : null;
    const refreshAfter = this.refreshAfterFor(input.platform, input.expiresAt);
    await this.prisma.oauthToken.upsert({
      where: { socialAccountId },
      create: {
        socialAccountId,
        accessTokenEnc,
        refreshTokenEnc,
        expiresAt: input.expiresAt,
        refreshAfter,
        scopes: input.scopes,
        refreshedAt: new Date(),
      },
      update: {
        accessTokenEnc,

        ...(refreshTokenEnc ? { refreshTokenEnc } : {}),
        expiresAt: input.expiresAt,
        refreshAfter,
        scopes: input.scopes,
        refreshedAt: new Date(),
        refreshFailCount: 0,
      },
    });
  }

  async decrypt(cipher: string): Promise<string> {
    return this.crypto.decrypt(cipher);
  }

  async remove(socialAccountId: string): Promise<{ accessToken: string | null; refreshToken: string | null }> {
    const row = await this.prisma.oauthToken.findUnique({ where: { socialAccountId } });
    if (!row) return { accessToken: null, refreshToken: null };
    const accessToken = await this.crypto.decrypt(row.accessTokenEnc).catch(() => null);
    const refreshToken = row.refreshTokenEnc ? await this.crypto.decrypt(row.refreshTokenEnc).catch(() => null) : null;
    await this.prisma.oauthToken.delete({ where: { socialAccountId } });
    return { accessToken, refreshToken };
  }

  async getAccessToken(socialAccountId: string): Promise<string> {
    const account = await this.prisma.socialAccount.findUnique({
      where: { id: socialAccountId },
      include: { token: true },
    });
    if (!account?.token || account.status === 'disconnected') {
      throw new ReauthRequiredError(socialAccountId, 'No stored token');
    }
    if (account.status === 'reauth_required') throw new ReauthRequiredError(socialAccountId, 'Re-authorization required');
    const tok = account.token;
    const expiresSoon = tok.expiresAt !== null && tok.expiresAt.getTime() < Date.now() + 60_000;
    if (!expiresSoon) return this.crypto.decrypt(tok.accessTokenEnc);

    if (account.platform === 'youtube' && tok.refreshTokenEnc) {
      const refreshToken = await this.crypto.decrypt(tok.refreshTokenEnc);
      try {
        const t = await this.youtube.refresh(refreshToken);
        await this.store(socialAccountId, {
          platform: 'youtube',
          accessToken: t.accessToken,
          refreshToken: t.refreshToken,
          expiresAt: new Date(Date.now() + t.expiresIn * 1000),
          scopes: t.scopes.length ? t.scopes : tok.scopes,
        });
        return t.accessToken;
      } catch (e) {
        if (e instanceof YouTubeApiError && e.isAuthError) {
          await this.markReauthRequired(socialAccountId, 'Google refresh token revoked or expired');
          throw new ReauthRequiredError(socialAccountId, 'Google refresh token invalid');
        }
        throw e;
      }
    }
    await this.markReauthRequired(socialAccountId, 'Access token expired');
    throw new ReauthRequiredError(socialAccountId, 'Access token expired');
  }

  async markReauthRequired(socialAccountId: string, reason: string): Promise<void> {
    const account = await this.prisma.socialAccount.update({
      where: { id: socialAccountId },
      data: { status: 'reauth_required', lastSyncError: reason },
      include: { creator: { select: { userId: true } } },
    });
    const lastNotified = account.reauthNotifiedAt?.getTime() ?? 0;
    if (Date.now() - lastNotified < 3 * DAY) return;
    const label = account.platform === 'instagram' ? 'Instagram' : 'YouTube';
    try {
      await this.notifications.notify(account.creator.userId, {
        type: 'system',
        title: `Reconnect your ${label}`,
        body: `We lost access to @${account.username}. Reconnect so your campaign metrics and Trust Score stay up to date.`,
        deepLink: `velvetpitch://socials?platform=${account.platform}`,
        channels: ['push', 'email'],
      });
      await this.prisma.socialAccount.update({ where: { id: socialAccountId }, data: { reauthNotifiedAt: new Date() } });
    } catch (err) {
      this.logger.warn(`reauth notification failed for ${socialAccountId}: ${(err as Error).message}`);
    }
  }
}
