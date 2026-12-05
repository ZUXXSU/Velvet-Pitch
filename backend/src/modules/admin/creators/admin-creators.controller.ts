import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireStepUp } from '../../../common/decorators/step-up.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import {
  adminCreatorPatchSchema,
  adminCreatorQuerySchema,
  revealContactSchema,
  type AdminCreatorPatch,
  type AdminCreatorQuery,
  type RevealContactInput,
} from '../admin.schemas.js';
import { AdminCreatorsService } from './admin-creators.service.js';

@ApiTags('admin')
@Kinds('admin')
@Controller('admin/creators')
export class AdminCreatorsController {
  constructor(private readonly creators: AdminCreatorsService) {}

  @Get()
  @RequirePermissions('creator.read')
  search(@Query(ZodQuery(adminCreatorQuerySchema)) query: AdminCreatorQuery) {
    return this.creators.search(query);
  }

  @Get(':id')
  @RequirePermissions('creator.read')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.creators.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('creator.update')
  patch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(adminCreatorPatchSchema)) body: AdminCreatorPatch,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.creators.patch(id, body, user, ip);
  }

  @Post(':id/reveal-contact')
  @HttpCode(200)
  @RequireStepUp()
  @RequirePermissions('creator.read_contact')
  reveal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(revealContactSchema)) body: RevealContactInput,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.creators.revealContact(id, body, user, ip);
  }
}
