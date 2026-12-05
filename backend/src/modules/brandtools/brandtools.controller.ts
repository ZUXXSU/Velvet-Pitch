import { Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../common/decorators/brand-scope.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { EntitlementGuard, RequiresEntitlement } from '../money/commerce/entitlement.guard.js';
import { AgencyService } from './agency.service.js';
import { RoiService } from './roi.service.js';
import { TemplatesService } from './templates.service.js';
import {
  agencyGrantPatchSchema,
  agencyInviteBodySchema,
  createTemplateBodySchema,
  roiExportBodySchema,
  roiQuerySchema,
  templatesQuerySchema,
  useTemplateBodySchema,
  type AgencyGrantPatch,
  type AgencyInviteBody,
  type CreateTemplateBody,
  type RoiExportBody,
  type RoiQuery,
  type TemplatesQuery,
  type UseTemplateBody,
} from './brandtools.schemas.js';

@ApiTags('brand')
@Kinds('brand_member')
@BrandScoped()
@UseGuards(EntitlementGuard)
@Controller('brand')
export class BrandToolsController {
  constructor(
    private readonly templates: TemplatesService,
    private readonly roi: RoiService,
    private readonly agency: AgencyService,
  ) {}

  @Get('templates')
  @RequirePermissions('campaign.read')
  listTemplates(@CurrentUser() user: AuthUser, @Query(ZodQuery(templatesQuerySchema)) q: TemplatesQuery) {
    return this.templates.list(user, q);
  }

  @Post('templates')
  @RequirePermissions('campaign.create')
  createTemplate(@CurrentUser() user: AuthUser, @Body(ZodBody(createTemplateBodySchema)) body: CreateTemplateBody) {
    return this.templates.create(user, body);
  }

  @Delete('templates/:id')
  @HttpCode(204)
  @RequirePermissions('campaign.create')
  async deleteTemplate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.templates.remove(user, id);
  }

  @Post('templates/:id/use')
  @RequirePermissions('campaign.create')
  useTemplate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(useTemplateBodySchema)) body: UseTemplateBody) {
    return this.templates.use(user, id, body);
  }

  @Post('campaigns/:id/duplicate')
  @RequirePermissions('campaign.create')
  duplicate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.templates.duplicate(user, id);
  }

  @Get('roi')
  @RequirePermissions('report.read')
  brandRoi(@CurrentUser() user: AuthUser, @Query(ZodQuery(roiQuerySchema)) q: RoiQuery) {
    return this.roi.brand(user, q.range);
  }

  @Get('roi/campaigns/:id')
  @RequirePermissions('report.read')
  campaignRoi(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.roi.campaign(user, id);
  }

  @Post('roi/export')
  @HttpCode(200)
  @RequirePermissions('report.read')
  @RequiresEntitlement('exportCsv', { type: 'bodyFormat' })
  async exportRoi(@CurrentUser() user: AuthUser, @Body(ZodBody(roiExportBodySchema)) body: RoiExportBody, @Res() reply: FastifyReply) {
    const file = await this.roi.export(user, body);
    return reply.header('Content-Type', file.contentType).header('Content-Disposition', `attachment; filename="${file.filename}"`).header('Cache-Control', 'no-store').send(file.body);
  }

  @Get('agency/brands')
  @RequirePermissions('brand.read')
  myBrands(@CurrentUser() user: AuthUser) {
    return this.agency.myBrands(user);
  }

  @Get('agency/grants')
  @RequirePermissions('team.manage')
  grants(@CurrentUser() user: AuthUser) {
    return this.agency.grants(user);
  }

  @Post('agency/invites')
  @RequirePermissions('team.manage')
  inviteAgency(@CurrentUser() user: AuthUser, @Body(ZodBody(agencyInviteBodySchema)) body: AgencyInviteBody, @Ip() ip: string) {
    return this.agency.invite(user, body, ip);
  }

  @Patch('agency/grants/:id')
  @RequirePermissions('team.manage')
  patchGrant(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(agencyGrantPatchSchema)) body: AgencyGrantPatch) {
    return this.agency.patch(user, id, body);
  }

  @Delete('agency/grants/:id')
  @HttpCode(204)
  @RequirePermissions('team.manage')
  async revokeGrant(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    await this.agency.revoke(user, id, ip);
  }
}
