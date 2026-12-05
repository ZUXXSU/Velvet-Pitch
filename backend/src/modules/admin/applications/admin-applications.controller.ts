import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import {
  approvalsQuerySchema,
  decideSchema,
  executionQuerySchema,
  stagePatchSchema,
  type ApprovalsQuery,
  type DecideInput,
  type ExecutionQuery,
  type StagePatch,
} from '../admin.schemas.js';
import { AdminApplicationsService } from './admin-applications.service.js';

@ApiTags('admin')
@Kinds('admin')
@Controller('admin')
export class AdminApplicationsController {
  constructor(private readonly apps: AdminApplicationsService) {}

  @Get('approvals')
  @RequirePermissions('application.read')
  approvals(@Query(ZodQuery(approvalsQuerySchema)) query: ApprovalsQuery) {
    return this.apps.approvals(query);
  }

  @Get('applications/:id')
  @RequirePermissions('application.read')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.apps.get(id);
  }

  @Post('applications/:id/approve')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(decideSchema)) body: DecideInput,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.apps.decide(id, 'approve', body ?? {}, user, ip);
  }

  @Post('applications/:id/shortlist')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  shortlist(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(decideSchema)) body: DecideInput,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.apps.decide(id, 'shortlist', body ?? {}, user, ip);
  }

  @Post('applications/:id/reject')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(decideSchema)) body: DecideInput,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.apps.decide(id, 'reject', body ?? {}, user, ip);
  }

  @Get('execution')
  @RequirePermissions('application.execute')
  execution(@Query(ZodQuery(executionQuerySchema)) query: ExecutionQuery) {
    return this.apps.execution(query);
  }

  @Patch('applications/:id/stage')
  @RequirePermissions('application.execute')
  stage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(stagePatchSchema)) body: StagePatch,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.apps.setStage(id, body, user, ip);
  }
}
