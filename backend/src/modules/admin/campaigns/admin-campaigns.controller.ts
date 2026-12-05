import { Body, Controller, Get, Ip, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import {
  adminCampaignCreateSchema,
  adminCampaignPatchSchema,
  adminCampaignQuerySchema,
  campaignRequestPatchSchema,
  campaignRequestQuerySchema,
  type AdminCampaignCreate,
  type AdminCampaignPatch,
  type AdminCampaignQuery,
  type CampaignRequestPatch,
  type CampaignRequestQuery,
} from '../admin.schemas.js';
import { AdminCampaignsService } from './admin-campaigns.service.js';

@ApiTags('admin')
@Kinds('admin')
@Controller('admin')
export class AdminCampaignsController {
  constructor(private readonly campaigns: AdminCampaignsService) {}

  @Get('campaigns')
  @RequirePermissions('campaign.read')
  list(@Query(ZodQuery(adminCampaignQuerySchema)) query: AdminCampaignQuery) {
    return this.campaigns.list(query);
  }

  @Post('campaigns')
  @RequirePermissions('campaign.create')
  create(@Body(ZodBody(adminCampaignCreateSchema)) body: AdminCampaignCreate, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.campaigns.create(body, user, ip);
  }

  @Get('campaigns/:id')
  @RequirePermissions('campaign.read')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.get(id);
  }

  @Patch('campaigns/:id')
  @RequirePermissions('campaign.update')
  patch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(adminCampaignPatchSchema)) body: AdminCampaignPatch,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.campaigns.patch(id, body, user, ip);
  }

  @Get('campaign-requests')
  @RequirePermissions('campaign_request.manage')
  listRequests(@Query(ZodQuery(campaignRequestQuerySchema)) query: CampaignRequestQuery) {
    return this.campaigns.listRequests(query);
  }

  @Patch('campaign-requests/:id')
  @RequirePermissions('campaign_request.manage')
  patchRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(campaignRequestPatchSchema)) body: CampaignRequestPatch,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.campaigns.patchRequest(id, body, user, ip);
  }
}
