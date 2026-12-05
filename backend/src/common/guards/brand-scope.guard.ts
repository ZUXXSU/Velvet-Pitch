import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { CacheService } from '../../infra/cache/cache.service.js';
import { BRAND_SCOPE_KEY } from '../decorators/brand-scope.decorator.js';
import { AppError } from '../errors.js';
import type { VelvetRequest } from '../types/request.js';

@Injectable()
export class BrandScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<VelvetRequest>();
    const marked = this.reflector.getAllAndOverride<boolean | undefined>(BRAND_SCOPE_KEY, [context.getHandler(), context.getClass()]);
    const path = (req.routeOptions?.url ?? req.url ?? '').split('?')[0] ?? '';
    const isBrandRoute = /^\/v\d+\/brand(\/|$)/.test(path) && !/^\/v\d+\/brand\/invites\/accept/.test(path);
    if (!marked && !isBrandRoute) return true;
    const user = req.user;
    if (!user) throw AppError.unauthenticated();
    if (user.kind !== 'brand_member' || !user.brandId) throw AppError.forbidden('Brand workspace access only');
    const params = (req.params ?? {}) as Record<string, string>;
    if (params.brandId && params.brandId !== user.brandId) throw AppError.notFound('Brand');
    const membership = await this.cache.wrap(`brand-member:${user.brandId}:${user.userId}`, 60, async () => {
      const m = await this.prisma.brandMember.findUnique({
        where: { brandId_userId: { brandId: user.brandId!, userId: user.userId } },
        select: { role: true, removedAt: true, brand: { select: { status: true, deletedAt: true } } },
      });
      return m ? { role: m.role, removed: Boolean(m.removedAt), brandStatus: m.brand.status, brandDeleted: Boolean(m.brand.deletedAt) } : null;
    });
    if (!membership || membership.removed || membership.brandDeleted) throw AppError.forbidden('You are no longer a member of this brand');
    if (membership.brandStatus === 'suspended') throw new AppError('ACCOUNT_SUSPENDED', 'This brand workspace is suspended', 403);
    if (membership.role !== user.brandRole) throw new AppError('UNAUTHENTICATED', 'Your role changed; please sign in again', 401, { reason: 'role_changed' });
    return true;
  }
}
