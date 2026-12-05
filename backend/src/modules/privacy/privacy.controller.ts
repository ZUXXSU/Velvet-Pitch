import { Body, Controller, Delete, Get, Headers, Ip, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { PrivacyService } from './privacy.service.js';
import {
  consentGrantSchema,
  dsrCreateSchema,
  guardianConsentCreateSchema,
  noticeQuerySchema,
  type ConsentGrant,
  type DsrCreate,
  type GuardianConsentCreate,
  type NoticeQuery,
} from './privacy.schemas.js';

@ApiTags('privacy')
@Controller('privacy')
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @Public()
  @Get('notice')
  notice(@Query(ZodQuery(noticeQuerySchema)) query: NoticeQuery) {
    return this.privacy.notice(query);
  }

  @Get('consents')
  consents(@CurrentUser() user: AuthUser) {
    return this.privacy.consents(user.userId);
  }

  @Post('consents')
  grant(
    @Body(ZodBody(consentGrantSchema)) body: ConsentGrant,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.privacy.grantConsents(user, body, { ip, userAgent });
  }

  @Delete('consents/:purposeKey')
  withdraw(@Param('purposeKey') purposeKey: string, @CurrentUser() user: AuthUser, @Ip() ip: string, @Headers('user-agent') userAgent?: string) {
    return this.privacy.withdrawConsent(user, purposeKey.slice(0, 64), { ip, userAgent });
  }

  @Post('requests')
  createRequest(@Body(ZodBody(dsrCreateSchema)) body: DsrCreate, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.privacy.createRequest(user, body, ip);
  }

  @Get('requests')
  requests(@CurrentUser() user: AuthUser) {
    return this.privacy.myRequests(user.userId);
  }

  @Get('guardian')
  guardian(@CurrentUser() user: AuthUser) {
    return this.privacy.guardianStatus(user.userId);
  }

  @Post('guardian-consents')
  requestGuardian(@Body(ZodBody(guardianConsentCreateSchema)) body: GuardianConsentCreate, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.privacy.requestGuardianConsent(user, body, ip);
  }
}
