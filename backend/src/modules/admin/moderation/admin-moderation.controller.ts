import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { moderationQuerySchema, moderationResolveSchema, type ModerationQuery, type ModerationResolve } from '../admin.schemas.js';
import { AdminModerationService } from './admin-moderation.service.js';

@ApiTags('admin')
@Kinds('admin')
@Controller('admin/moderation')
export class AdminModerationController {
  constructor(private readonly moderation: AdminModerationService) {}

  @Get()
  @RequirePermissions('moderation.manage')
  list(@Query(ZodQuery(moderationQuerySchema)) query: ModerationQuery) {
    return this.moderation.list(query);
  }

  @Post(':id/resolve')
  @HttpCode(200)
  @RequirePermissions('moderation.manage')
  resolve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(moderationResolveSchema)) body: ModerationResolve,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.moderation.resolve(id, body, user, ip);
  }
}
