import { Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  blockCreatorBodySchema,
  brandProfileUpdateBodySchema,
  brandSettingsUpdateBodySchema,
  inviteAcceptBodySchema,
  teamInvitesBodySchema,
  teamMemberUpdateBodySchema,
  type BlockCreatorBody,
  type BrandProfileUpdateBody,
  type BrandSettingsUpdateBody,
  type InviteAcceptBody,
  type TeamInvitesBody,
  type TeamMemberUpdateBody,
} from '@velvet/shared';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../../common/decorators/brand-scope.decorator.js';
import { CurrentUser, OptionalUser } from '../../../common/decorators/current-user.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { ZodBody } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { TeamService } from '../team/team.service.js';
import { BrandsService } from './brands.service.js';

@ApiTags('brand')
@Kinds('brand_member')
@BrandScoped()
@Controller('brand')
export class BrandController {
  constructor(
    private readonly brands: BrandsService,
    private readonly team: TeamService,
  ) {}

  @Get('profile')
  @RequirePermissions('brand.read')
  profile(@CurrentUser() user: AuthUser) {
    return this.brands.getProfile(user);
  }

  @Patch('profile')
  @RequirePermissions('brand.update')
  updateProfile(@CurrentUser() user: AuthUser, @Body(ZodBody(brandProfileUpdateBodySchema)) body: BrandProfileUpdateBody, @Ip() ip: string) {
    return this.brands.updateProfile(user, body, ip);
  }

  @Get('settings')
  @RequirePermissions('brand.read')
  settings(@CurrentUser() user: AuthUser) {
    return this.brands.getSettings(user);
  }

  @Put('settings')
  @RequirePermissions('brand.update')
  updateSettings(@CurrentUser() user: AuthUser, @Body(ZodBody(brandSettingsUpdateBodySchema)) body: BrandSettingsUpdateBody, @Ip() ip: string) {
    return this.brands.updateSettings(user, body, ip);
  }

  @Get('blocked-creators')
  @RequirePermissions('brand.read')
  blockedCreators(@CurrentUser() user: AuthUser) {
    return this.brands.listBlockedCreators(user);
  }

  @Post('blocked-creators')
  @HttpCode(200)
  @RequirePermissions('campaign.update')
  blockCreator(@CurrentUser() user: AuthUser, @Body(ZodBody(blockCreatorBodySchema)) body: BlockCreatorBody, @Ip() ip: string) {
    return this.brands.blockCreator(user, body, ip);
  }

  @Delete('blocked-creators/:creatorId')
  @RequirePermissions('campaign.update')
  unblockCreator(@CurrentUser() user: AuthUser, @Param('creatorId', ParseUUIDPipe) creatorId: string, @Ip() ip: string) {
    return this.brands.unblockCreator(user, creatorId, ip);
  }

  @Get('team')
  @RequirePermissions('brand.read')
  teamList(@CurrentUser() user: AuthUser) {
    return this.team.team(user);
  }

  @Post('team/invites')
  @RequirePermissions('team.manage')
  invite(@CurrentUser() user: AuthUser, @Body(ZodBody(teamInvitesBodySchema)) body: TeamInvitesBody, @Ip() ip: string) {
    return this.team.invite(user, body, ip);
  }

  @Post('team/invites/:id/resend')
  @HttpCode(200)
  @RequirePermissions('team.manage')
  resend(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    return this.team.resend(user, id, ip);
  }

  @Delete('team/invites/:id')
  @RequirePermissions('team.manage')
  revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    return this.team.revoke(user, id, ip);
  }

  @Patch('team/:memberId')
  @RequirePermissions('team.manage')
  changeRole(
    @CurrentUser() user: AuthUser,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body(ZodBody(teamMemberUpdateBodySchema)) body: TeamMemberUpdateBody,
    @Ip() ip: string,
  ) {
    return this.team.changeRole(user, memberId, body.role, ip);
  }

  @Delete('team/:memberId')
  @RequirePermissions('team.manage')
  removeMember(@CurrentUser() user: AuthUser, @Param('memberId', ParseUUIDPipe) memberId: string, @Ip() ip: string) {
    return this.team.remove(user, memberId, ip);
  }
}

@ApiTags('brand')
@Controller('brand/invites')
export class BrandInvitesController {
  constructor(private readonly team: TeamService) {}

  @Public()
  @Post('accept')
  @HttpCode(200)
  accept(@Body(ZodBody(inviteAcceptBodySchema)) body: InviteAcceptBody, @OptionalUser() user: AuthUser | undefined, @Ip() ip: string) {
    return this.team.accept(body, user, ip);
  }
}
