import { Injectable } from '@nestjs/common';
import type { BrandRole, UserKind } from '@velvet/shared';
import { ConfigService } from '../../../config/config.service.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { RedisService } from '../../../infra/redis/redis.service.js';
import { AppError } from '../../../common/errors.js';
import { revokedSessionKey } from '../../../common/guards/jwt-auth.guard.js';
import { stepUpKey } from '../../../common/guards/step-up.guard.js';
import { RequestContext } from '../../../common/context/request-context.js';
import { AuditService } from '../audit/audit.service.js';
import { TokenService } from './token.service.js';

export type ClientType = 'mobile' | 'web' | 'admin';

export interface SessionContext {
  clientType: ClientType;
  ip?: string;
  userAgent?: string;
  deviceId?: string;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshTtlSec: number;
  sessionId: string;
  userId: string;
  brandId: string | null;
}

interface Principal {
  id: string;
  kind: UserKind;
  status: string;
  creatorId: string | null;
  brandId: string | null;
  brandRole: BrandRole | null;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly redis: RedisService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  private refreshTtlSec(kind: UserKind): number {
    return kind === 'admin' ? this.config.get('ADMIN_SESSION_TTL_HOURS') * 3600 : this.config.get('REFRESH_TOKEN_TTL_DAYS') * 86_400;
  }

  async principal(userId: string, brandIdHint?: string | null): Promise<Principal> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        kind: true,
        status: true,
        creator: { select: { id: true } },
        brandMembers: { where: { removedAt: null, brand: { deletedAt: null } }, orderBy: { joinedAt: 'asc' }, select: { brandId: true, role: true } },
      },
    });
    if (!user || user.status === 'deleted') throw AppError.unauthenticated('Account not found');
    if (user.status === 'suspended') throw new AppError('ACCOUNT_SUSPENDED', 'This account is suspended', 403);
    const membership = user.brandMembers.find((m) => m.brandId === brandIdHint) ?? user.brandMembers[0];
    return {
      id: user.id,
      kind: user.kind,
      status: user.status,
      creatorId: user.creator?.id ?? null,
      brandId: membership?.brandId ?? null,
      brandRole: membership?.role ?? null,
    };
  }

  async issue(userId: string, amr: string[], ctx: SessionContext, opts: { mfa?: boolean; brandId?: string | null } = {}): Promise<IssuedTokens> {
    const p = await this.principal(userId, opts.brandId);
    const ttl = this.refreshTtlSec(p.kind);
    const now = new Date();
    const session = await this.prisma.authSession.create({
      data: {
        userId: p.id,
        clientType: p.kind === 'admin' ? 'admin' : ctx.clientType,
        deviceId: ctx.deviceId ?? null,
        ip: ctx.ip ?? null,
        userAgent: ctx.userAgent?.slice(0, 512) ?? null,
        amr,
        mfaAt: opts.mfa ? now : null,
        activeBrandId: p.brandId,
        expiresAt: new Date(now.getTime() + ttl * 1000),
      },
      select: { id: true },
    });
    const refreshToken = await this.createRefresh(session.id, null, ttl);
    if (opts.mfa) await this.redis.client.set(stepUpKey(this.redis, session.id), String(Date.now()), 'EX', 3600);
    await this.prisma.user.update({ where: { id: p.id }, data: { lastLoginAt: now, lastActiveAt: now, failedLoginCount: 0, lockedUntil: null } });
    const accessToken = await this.sign(p, session.id, amr);
    return { accessToken, refreshToken, expiresIn: this.tokens.accessTtlSec, refreshTtlSec: ttl, sessionId: session.id, userId: p.id, brandId: p.brandId };
  }

  async refresh(rawToken: string, ctx: SessionContext): Promise<IssuedTokens> {
    const tokenHash = this.crypto.sha256(rawToken);
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { session: true },
    });
    if (!token) throw new AppError('REFRESH_INVALID', 'Session expired, sign in again', 401);
    const session = token.session;
    if (token.usedAt || token.revokedAt) {
      await this.revoke(session.id, 'refresh_reuse');
      await this.audit.record({
        actorId: session.userId,
        actorType: 'user',
        action: 'auth.refresh_reuse_detected',
        entityType: 'auth_session',
        entityId: session.id,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
      throw new AppError('REFRESH_REUSED', 'Session invalidated for your security, sign in again', 401);
    }
    if (session.revokedAt || session.expiresAt.getTime() < Date.now() || token.expiresAt.getTime() < Date.now()) {
      throw new AppError('REFRESH_INVALID', 'Session expired, sign in again', 401);
    }
    const marked = await this.prisma.refreshToken.updateMany({ where: { id: token.id, usedAt: null }, data: { usedAt: new Date() } });
    if (marked.count === 0) {
      await this.revoke(session.id, 'refresh_race');
      throw new AppError('REFRESH_REUSED', 'Session invalidated for your security, sign in again', 401);
    }
    const p = await this.principal(session.userId, session.activeBrandId);
    const remainingSec = Math.floor((session.expiresAt.getTime() - Date.now()) / 1000);
    const slidingTtl = p.kind === 'admin' ? remainingSec : this.refreshTtlSec(p.kind);
    const newExpiry = new Date(Date.now() + slidingTtl * 1000);
    await this.prisma.authSession.update({
      where: { id: session.id },
      data: { lastUsedAt: new Date(), ip: ctx.ip ?? session.ip, ...(p.kind === 'admin' ? {} : { expiresAt: newExpiry }) },
    });
    const refreshToken = await this.createRefresh(session.id, token.id, slidingTtl);
    const accessToken = await this.sign(p, session.id, session.amr);
    return { accessToken, refreshToken, expiresIn: this.tokens.accessTtlSec, refreshTtlSec: slidingTtl, sessionId: session.id, userId: p.id, brandId: p.brandId };
  }

  async revoke(sessionId: string, reason: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.authSession.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: now, revokeReason: reason } }),
      this.prisma.refreshToken.updateMany({ where: { sessionId, revokedAt: null }, data: { revokedAt: now } }),
    ]);
    await this.redis.client.set(revokedSessionKey(this.redis, sessionId), reason, 'EX', this.tokens.accessTtlSec + 60);
    await this.redis.client.del(stepUpKey(this.redis, sessionId));
  }

  async revokeAllForUser(userId: string, reason: string, exceptSessionId?: string): Promise<number> {
    const sessions = await this.prisma.authSession.findMany({
      where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
      select: { id: true },
    });
    for (const s of sessions) await this.revoke(s.id, reason);
    return sessions.length;
  }

  async markStepUp(sessionId: string, method: string): Promise<Date> {
    const now = new Date();
    await this.prisma.authSession.update({ where: { id: sessionId }, data: { mfaAt: now, amr: { push: method } } });
    await this.redis.client.set(stepUpKey(this.redis, sessionId), String(now.getTime()), 'EX', 3600);
    const ctx = RequestContext.get();
    await this.audit.record({ action: 'auth.step_up', entityType: 'auth_session', entityId: sessionId, data: { method }, ip: ctx?.ip });
    return now;
  }

  private async createRefresh(sessionId: string, parentId: string | null, ttlSec: number): Promise<string> {
    const raw = this.crypto.randomToken(32);
    await this.prisma.refreshToken.create({
      data: { sessionId, tokenHash: this.crypto.sha256(raw), parentId, expiresAt: new Date(Date.now() + ttlSec * 1000) },
    });
    return raw;
  }

  private sign(p: Principal, sessionId: string, amr: string[]): Promise<string> {
    return this.tokens.signAccess({
      sub: p.id,
      sid: sessionId,
      knd: p.kind,
      cid: p.creatorId ?? undefined,
      bid: p.brandId ?? undefined,
      brl: p.brandRole ?? undefined,
      amr,
    });
  }
}
