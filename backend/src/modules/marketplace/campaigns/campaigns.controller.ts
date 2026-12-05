import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  applyBodySchema,
  brandCampaignsQuerySchema,
  campaignCreateBodySchema,
  campaignRequestBodySchema,
  campaignsQuerySchema,
  campaignUpdateBodySchema,
  delegationRulesBodySchema,
  type ApplyBody,
  type BrandCampaignsQuery,
  type CampaignCreateBody,
  type CampaignRequestBody,
  type CampaignsQuery,
  type CampaignUpdateBody,
  type DelegationRulesBody,
} from '@velvet/shared';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../../common/decorators/brand-scope.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { ApplicationsService } from '../applications/applications.service.js';
import { CampaignsService } from './campaigns.service.js';

@ApiTags('campaigns')
@Kinds('creator')
@Controller('campaigns')
export class CampaignsController {
  constructor(
    private readonly campaigns: CampaignsService,
    private readonly applications: ApplicationsService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query(ZodQuery(campaignsQuerySchema)) query: CampaignsQuery) {
    return this.campaigns.listForCreator(user, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.getForCreator(user, id);
  }

  @Post(':id/apply')
  @HttpCode(201)
  apply(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(applyBodySchema)) body: ApplyBody, @Ip() ip: string) {
    return this.applications.apply(user, id, body, ip);
  }
}

@ApiTags('brand')
@Kinds('brand_member')
@BrandScoped()
@Controller('brand/campaigns')
export class BrandCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  @RequirePermissions('campaign.read')
  list(@CurrentUser() user: AuthUser, @Query(ZodQuery(brandCampaignsQuerySchema)) query: BrandCampaignsQuery) {
    return this.campaigns.listForBrand(user, query);
  }

  @Post()
  @RequirePermissions('campaign.create')
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(campaignCreateBodySchema)) body: CampaignCreateBody, @Ip() ip: string) {
    return this.campaigns.create(user, body, ip);
  }

  @Get(':id')
  @RequirePermissions('campaign.read')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.getForBrand(user, id);
  }

  @Patch(':id')
  @RequirePermissions('campaign.update')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(campaignUpdateBodySchema)) body: CampaignUpdateBody,
    @Ip() ip: string,
  ) {
    return this.campaigns.update(user, id, body, ip);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @RequirePermissions('campaign.publish')
  publish(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    return this.campaigns.publish(user, id, ip);
  }

  @Post(':id/pause')
  @HttpCode(200)
  @RequirePermissions('campaign.update')
  pause(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    return this.campaigns.pause(user, id, ip);
  }

  @Post(':id/resume')
  @HttpCode(200)
  @RequirePermissions('campaign.publish')
  resume(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    return this.campaigns.resume(user, id, ip);
  }

  @Post(':id/close')
  @HttpCode(200)
  @RequirePermissions('campaign.update')
  close(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    return this.campaigns.close(user, id, ip);
  }

  @Get(':id/delegation')
  @RequirePermissions('campaign.read')
  delegation(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.getDelegation(user, id);
  }

  @Put(':id/delegation')
  @RequirePermissions('campaign.update')
  putDelegation(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(delegationRulesBodySchema)) body: DelegationRulesBody,
    @Ip() ip: string,
  ) {
    return this.campaigns.putDelegation(user, id, body, ip);
  }

  @Get(':id/posts')
  @RequirePermissions('campaign.read')
  posts(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: { page?: string; pageSize?: string }) {
    return this.campaigns.posts(user, id, query);
  }
}

@ApiTags('brand')
@Kinds('brand_member')
@BrandScoped()
@Controller('brand/campaign-requests')
export class BrandCampaignRequestsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  @RequirePermissions('campaign.read')
  list(@CurrentUser() user: AuthUser) {
    return this.campaigns.listRequests(user);
  }

  @Post()
  @RequirePermissions('campaign_request.manage')
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(campaignRequestBodySchema)) body: CampaignRequestBody, @Ip() ip: string) {
    return this.campaigns.createRequest(user, body, ip);
  }
}
