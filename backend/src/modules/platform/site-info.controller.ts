import { Body, Controller, Get, Header, Ip, Put, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { KindsGuard } from '../../common/guards/kinds.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { ZodBody } from '../../common/zod.js';
import { AuditService } from '../core/audit/audit.service.js';
import { siteInfoUpdateSchema, type SiteInfoUpdate } from './site-info.schemas.js';
import { SiteInfoService } from './site-info.service.js';

@ApiTags('public')
@Controller('public/site-info')
export class PublicSiteInfoController {
  constructor(private readonly svc: SiteInfoService) {}

  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Header('Cache-Control', 'public, max-age=60')
  @Get()
  get() {
    return this.svc.publicView();
  }
}

@ApiTags('admin-site-info')
@Controller('admin/site-info')
@Kinds('admin')
@UseGuards(KindsGuard, PermissionsGuard)
@RequirePermissions('integration.manage')
export class AdminSiteInfoController {
  constructor(
    private readonly svc: SiteInfoService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  get() {
    return this.svc.get();
  }

  @Put()
  async update(@CurrentUser() user: AuthUser, @Body(ZodBody(siteInfoUpdateSchema)) body: SiteInfoUpdate, @Ip() ip: string) {
    const { before, after } = await this.svc.update(body, user.userId);
    await this.audit.record({ actorId: user.userId, action: 'site_info.update', entityType: 'site_info', entityId: 'default', before, after, ip });
    return after;
  }
}
