import { Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { RequireStepUp } from '../../common/decorators/step-up.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { PrivacyService } from './privacy.service.js';
import { IncidentsService } from './incidents.service.js';
import {
  adminDsrQuerySchema,
  dsrCompleteSchema,
  guardianDecisionSchema,
  guardianQuerySchema,
  incidentCreateSchema,
  incidentPatchSchema,
  incidentQuerySchema,
  type AdminDsrQuery,
  type DsrComplete,
  type GuardianDecision,
  type GuardianQuery,
  type IncidentCreate,
  type IncidentPatch,
  type IncidentQuery,
} from './privacy.schemas.js';

@ApiTags('admin')
@Kinds('admin')
@RequirePermissions('dsr.manage')
@Controller('admin')
export class AdminPrivacyController {
  constructor(
    private readonly privacy: PrivacyService,
    private readonly incidents: IncidentsService,
  ) {}

  @Get('dsr')
  dsr(@Query(ZodQuery(adminDsrQuerySchema)) query: AdminDsrQuery) {
    return this.privacy.adminListDsr(query);
  }

  @Post('dsr/:id/complete')
  @HttpCode(200)
  @RequireStepUp()
  completeDsr(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(dsrCompleteSchema)) body: DsrComplete,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.privacy.adminCompleteDsr(id, body ?? {}, user, ip);
  }

  @Get('guardian-consents')
  guardianConsents(@Query(ZodQuery(guardianQuerySchema)) query: GuardianQuery) {
    return this.privacy.adminListGuardian(query);
  }

  @Post('guardian-consents/:id/verify')
  @HttpCode(200)
  verifyGuardian(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(guardianDecisionSchema)) body: GuardianDecision,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.privacy.adminDecideGuardian(id, 'verify', body ?? {}, user, ip);
  }

  @Post('guardian-consents/:id/reject')
  @HttpCode(200)
  rejectGuardian(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(guardianDecisionSchema)) body: GuardianDecision,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.privacy.adminDecideGuardian(id, 'reject', body ?? {}, user, ip);
  }

  @Get('incidents')
  incidentsList(@Query(ZodQuery(incidentQuerySchema)) query: IncidentQuery) {
    return this.incidents.list(query);
  }

  @Post('incidents')
  createIncident(@Body(ZodBody(incidentCreateSchema)) body: IncidentCreate, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.incidents.create(body, user, ip);
  }

  @Get('incidents/:id')
  incident(@Param('id', ParseUUIDPipe) id: string) {
    return this.incidents.get(id);
  }

  @Patch('incidents/:id')
  updateIncident(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(incidentPatchSchema)) body: IncidentPatch,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.incidents.update(id, body, user, ip);
  }

  @Delete('incidents/:id')
  deleteIncident(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.incidents.remove(id, user, ip);
  }

  @Post('incidents/:id/notify-users')
  @HttpCode(202)
  @RequireStepUp()
  notifyUsers(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.incidents.requestUserNotification(id, user, ip);
  }
}
