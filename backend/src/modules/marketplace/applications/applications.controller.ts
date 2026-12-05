import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  applicationDecisionBodySchema,
  applicationsBulkBodySchema,
  brandApplicationsQuerySchema,
  creatorApplicationsQuerySchema,
  submissionBodySchema,
  type ApplicationDecisionBody,
  type ApplicationsBulkBody,
  type BrandApplicationsQuery,
  type CreatorApplicationsQuery,
  type SubmissionBody,
} from '@velvet/shared';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../../common/decorators/brand-scope.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { ApplicationsService } from './applications.service.js';

@ApiTags('creator')
@Kinds('creator')
@Controller('creator/applications')
export class CreatorApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query(ZodQuery(creatorApplicationsQuerySchema)) query: CreatorApplicationsQuery) {
    return this.applications.listForCreator(user, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.applications.getForCreator(user, id);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  withdraw(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    return this.applications.withdraw(user, id, ip);
  }

  @Post(':id/submissions')
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(submissionBodySchema)) body: SubmissionBody,
    @Ip() ip: string,
  ) {
    return this.applications.submit(user, id, body, ip);
  }

  @Get(':id/metrics')
  metrics(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.applications.metricsForCreator(user, id);
  }
}

@ApiTags('brand')
@Kinds('brand_member')
@BrandScoped()
@Controller('brand/applications')
export class BrandApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  @RequirePermissions('application.read')
  list(@CurrentUser() user: AuthUser, @Query(ZodQuery(brandApplicationsQuerySchema)) query: BrandApplicationsQuery) {
    return this.applications.listForBrand(user, query);
  }

  @Post('bulk')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  bulk(@CurrentUser() user: AuthUser, @Body(ZodBody(applicationsBulkBodySchema)) body: ApplicationsBulkBody, @Ip() ip: string) {
    return this.applications.bulkForBrand(user, body, ip);
  }

  @Get(':id')
  @RequirePermissions('application.read')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.applications.getForBrand(user, id);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(applicationDecisionBodySchema)) body: ApplicationDecisionBody,
    @Ip() ip: string,
  ) {
    return this.applications.decideForBrand(user, id, 'approve', body.reason, ip);
  }

  @Post(':id/shortlist')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  shortlist(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(applicationDecisionBodySchema)) body: ApplicationDecisionBody,
    @Ip() ip: string,
  ) {
    return this.applications.decideForBrand(user, id, 'shortlist', body.reason, ip);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(applicationDecisionBodySchema)) body: ApplicationDecisionBody,
    @Ip() ip: string,
  ) {
    return this.applications.decideForBrand(user, id, 'reject', body.reason, ip);
  }
}
