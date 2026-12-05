import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import {
  adminBrandCreateSchema,
  adminBrandPatchSchema,
  adminBrandQuerySchema,
  type AdminBrandCreate,
  type AdminBrandPatch,
  type AdminBrandQuery,
} from '../admin.schemas.js';
import { AdminBrandsService } from './admin-brands.service.js';

@ApiTags('admin')
@Kinds('admin')
@Controller('admin/brands')
export class AdminBrandsController {
  constructor(private readonly brands: AdminBrandsService) {}

  @Get()
  @RequirePermissions('brand.read')
  list(@Query(ZodQuery(adminBrandQuerySchema)) query: AdminBrandQuery) {
    return this.brands.list(query);
  }

  @Post()
  @RequirePermissions('brand.create')
  create(@Body(ZodBody(adminBrandCreateSchema)) body: AdminBrandCreate, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.brands.create(body, user, ip);
  }

  @Get(':id')
  @RequirePermissions('brand.read')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.brands.get(id);
  }

  @Patch(':id')
  @RequirePermissions('brand.update')
  patch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(adminBrandPatchSchema)) body: AdminBrandPatch,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.brands.patch(id, body, user, ip);
  }

  @Post(':id/verify')
  @HttpCode(200)
  @RequirePermissions('brand.verify')
  verify(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.brands.verify(id, user, ip);
  }
}
