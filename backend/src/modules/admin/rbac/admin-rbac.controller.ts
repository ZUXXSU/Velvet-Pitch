import { Body, Controller, Delete, Get, Ip, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireStepUp } from '../../../common/decorators/step-up.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import {
  roleCreateSchema,
  rolePatchSchema,
  staffInviteSchema,
  staffPatchSchema,
  staffQuerySchema,
  type RoleCreate,
  type RolePatch,
  type StaffInvite,
  type StaffPatch,
  type StaffQuery,
} from '../admin.schemas.js';
import { AdminRbacService } from './admin-rbac.service.js';

@ApiTags('admin')
@Kinds('admin')
@Controller('admin')
export class AdminRbacController {
  constructor(private readonly rbac: AdminRbacService) {}

  @Get('permissions')
  @RequirePermissions('role.manage')
  permissions() {
    return this.rbac.listPermissions();
  }

  @Get('roles')
  @RequirePermissions('role.manage')
  roles() {
    return this.rbac.listRoles();
  }

  @Post('roles')
  @RequireStepUp()
  @RequirePermissions('role.manage')
  createRole(@Body(ZodBody(roleCreateSchema)) body: RoleCreate, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.rbac.createRole(body, user, ip);
  }

  @Patch('roles/:id')
  @RequireStepUp()
  @RequirePermissions('role.manage')
  updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(rolePatchSchema)) body: RolePatch,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.rbac.updateRole(id, body, user, ip);
  }

  @Delete('roles/:id')
  @RequireStepUp()
  @RequirePermissions('role.manage')
  deleteRole(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.rbac.deleteRole(id, user, ip);
  }

  @Get('staff')
  @RequirePermissions('staff.manage')
  staff(@Query(ZodQuery(staffQuerySchema)) query: StaffQuery) {
    return this.rbac.listStaff(query);
  }

  @Post('staff')
  @RequireStepUp()
  @RequirePermissions('staff.manage')
  invite(@Body(ZodBody(staffInviteSchema)) body: StaffInvite, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.rbac.inviteStaff(body, user, ip);
  }

  @Patch('staff/:id')
  @RequireStepUp()
  @RequirePermissions('staff.manage')
  patchStaff(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(staffPatchSchema)) body: StaffPatch,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.rbac.patchStaff(id, body, user, ip);
  }
}
