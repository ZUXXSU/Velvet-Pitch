import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WEB_AUTH } from '@velvet/shared';
import { ConfigService } from '../../config/config.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { TokenService } from '../../modules/core/auth/token.service.js';
import { AbilityFactory } from '../casl/ability.factory.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { AppError } from '../errors.js';
import { RequestContext } from '../context/request-context.js';
import type { AuthUser } from '../types/auth-user.js';
import type { VelvetRequest } from '../types/request.js';
import { assertCsrf, readAuthCookie } from '../web/web-auth.js';

export const revokedSessionKey = (redis: RedisService, sid: string) => redis.key('sid', 'revoked', sid);

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly redis: RedisService,
    private readonly abilities: AbilityFactory,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<VelvetRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]) ?? false;
    const extracted = this.extract(req);
    if (!extracted) {
      if (isPublic) return true;
      throw AppError.unauthenticated();
    }
    try {
      req.user = await this.authenticate(extracted.token, extracted.via);
      RequestContext.set({ user: req.user });
    } catch (err) {
      if (isPublic) return true;
      throw err;
    }
    if (extracted.via === 'cookie' && !isPublic) assertCsrf(req, this.config.allowedOrigins);
    return true;
  }

  private extract(req: VelvetRequest): { token: string; via: 'bearer' | 'cookie' } | null {
    const header = req.headers.authorization;
    if (typeof header === 'string' && header.toLowerCase().startsWith('bearer ')) {
      const token = header.slice(7).trim();
      if (token) return { token, via: 'bearer' };
    }
    const cookie = readAuthCookie(req, 'access');
    return cookie ? { token: cookie, via: 'cookie' } : null;
  }

  private async authenticate(token: string, via: 'bearer' | 'cookie'): Promise<AuthUser> {
    const claims = await this.tokens.verifyAccess(token);
    if (await this.redis.client.exists(revokedSessionKey(this.redis, claims.sid))) {
      throw new AppError('UNAUTHENTICATED', 'Session revoked', 401, { reason: 'revoked' });
    }
    const access = await this.abilities.resolve({ userId: claims.sub, kind: claims.knd, brandRole: claims.brl });
    return {
      userId: claims.sub,
      kind: claims.knd,
      sessionId: claims.sid,
      creatorId: claims.cid,
      brandId: claims.bid,
      brandRole: claims.brl,
      adminRoles: access.adminRoles,
      permissions: claims.knd === 'brand_member' ? await this.abilities.scopeToBrand(access.permissions, claims.sub, claims.bid) : access.permissions,
      amr: claims.amr,
      authVia: via,
    };
  }
}
