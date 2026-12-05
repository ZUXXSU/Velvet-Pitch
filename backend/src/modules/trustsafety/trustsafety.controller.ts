import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../common/decorators/brand-scope.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { requireCreator } from '../marketplace/access.js';
import { AudienceQualityService } from './audience-quality.service.js';
import { BrandVerificationService, checkGstin } from './brand-verification.service.js';
import { EscrowService } from './escrow.service.js';
import {
  audienceAdminQuerySchema,
  audienceReviewSchema,
  brandVerificationSchema,
  decisionSchema,
  escrowAdminQuerySchema,
  escrowDisputeSchema,
  escrowFundSchema,
  escrowListQuerySchema,
  escrowResolveSchema,
  escrowVerifySchema,
  gstinCheckSchema,
  verificationAdminQuerySchema,
  type AudienceAdminQuery,
  type AudienceReviewBody,
  type BrandVerificationBody,
  type DecisionBody,
  type EscrowAdminQuery,
  type EscrowDisputeBody,
  type EscrowFundBody,
  type EscrowListQuery,
  type EscrowResolveBody,
  type EscrowVerifyBody,
  type GstinCheckBody,
  type VerificationAdminQuery,
} from './trustsafety.schemas.js';

@ApiTags('trustsafety')
@Kinds('brand_member')
@BrandScoped()
@Controller('brand')
export class BrandTrustSafetyController {
  constructor(
    private readonly audience: AudienceQualityService,
    private readonly escrow: EscrowService,
    private readonly verification: BrandVerificationService,
  ) {}

  @Get('creators/:creatorId/audience-quality')
  audienceQuality(@Param('creatorId', ParseUUIDPipe) creatorId: string) {
    return this.audience.get(creatorId);
  }

  @Post('applications/:id/escrow/fund')
  @HttpCode(200)
  fund(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(escrowFundSchema)) body: EscrowFundBody) {
    return this.escrow.fund(user, id, body);
  }

  @Get('applications/:id/escrow')
  forApplication(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.escrow.brandForApplication(user, id);
  }

  @Get('escrow')
  list(@CurrentUser() user: AuthUser, @Query(ZodQuery(escrowListQuerySchema)) q: EscrowListQuery) {
    return this.escrow.brandList(user, q.campaignId);
  }

  @Get('escrow/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.escrow.brandGet(user, id);
  }

  @Post('escrow/:id/verify')
  @HttpCode(200)
  verify(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(escrowVerifySchema)) body: EscrowVerifyBody) {
    return this.escrow.verify(user, id, body);
  }

  @Post('escrow/:id/release')
  @HttpCode(200)
  release(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.escrow.brandRelease(user, id);
  }

  @Post('escrow/:id/dispute')
  @HttpCode(200)
  dispute(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(escrowDisputeSchema)) body: EscrowDisputeBody) {
    return this.escrow.dispute(user, id, body);
  }

  @Get('campaigns/:id/protection')
  protection(@Param('id', ParseUUIDPipe) id: string) {
    return this.escrow.protection(id);
  }

  @Get('trust-verification')
  status(@CurrentUser() user: AuthUser) {
    return this.verification.status(user);
  }

  @Post('trust-verification')
  @HttpCode(200)
  submit(@CurrentUser() user: AuthUser, @Body(ZodBody(brandVerificationSchema)) body: BrandVerificationBody) {
    return this.verification.submit(user, body);
  }

  @Post('trust-verification/check-gstin')
  @HttpCode(200)
  check(@Body(ZodBody(gstinCheckSchema)) body: GstinCheckBody) {
    return checkGstin(body.gstin);
  }
}

@ApiTags('trustsafety')
@Kinds('creator')
@Controller('creator')
export class CreatorTrustSafetyController {
  constructor(
    private readonly audience: AudienceQualityService,
    private readonly escrow: EscrowService,
  ) {}

  @Get('audience-quality')
  mine(@CurrentUser() user: AuthUser) {
    return this.audience.get(requireCreator(user));
  }

  @Get('escrow')
  list(@CurrentUser() user: AuthUser) {
    return this.escrow.creatorList(user);
  }

  @Get('escrow/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.escrow.creatorGet(user, id);
  }

  @Post('escrow/:id/dispute')
  @HttpCode(200)
  dispute(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(escrowDisputeSchema)) body: EscrowDisputeBody) {
    return this.escrow.dispute(user, id, body);
  }
}

@ApiTags('trustsafety')
@Kinds('creator', 'brand_member')
@Controller('campaigns')
export class CampaignProtectionController {
  constructor(private readonly escrow: EscrowService) {}

  @Get(':id/protection')
  protection(@Param('id', ParseUUIDPipe) id: string) {
    return this.escrow.protection(id);
  }
}

@ApiTags('trustsafety')
@Kinds('admin')
@Controller('admin')
export class AdminTrustSafetyController {
  constructor(
    private readonly audience: AudienceQualityService,
    private readonly escrow: EscrowService,
    private readonly verification: BrandVerificationService,
  ) {}

  @Get('trust/audience')
  @RequirePermissions('creator.read')
  audienceList(@Query(ZodQuery(audienceAdminQuerySchema)) q: AudienceAdminQuery) {
    return this.audience.adminList(q);
  }

  @Post('trust/audience/:creatorId/review')
  @HttpCode(200)
  @RequirePermissions('creator.update')
  review(@CurrentUser() user: AuthUser, @Param('creatorId', ParseUUIDPipe) creatorId: string, @Body(ZodBody(audienceReviewSchema)) body: AudienceReviewBody) {
    return this.audience.review(creatorId, body.decision, body.note, user.userId);
  }

  @Post('trust/audience/:creatorId/recompute')
  @HttpCode(200)
  @RequirePermissions('creator.update')
  async recompute(@Param('creatorId', ParseUUIDPipe) creatorId: string) {
    await this.audience.compute(creatorId);
    return this.audience.get(creatorId);
  }

  @Get('escrow')
  @RequirePermissions('application.decide')
  escrowList(@Query(ZodQuery(escrowAdminQuerySchema)) q: EscrowAdminQuery) {
    return this.escrow.adminList(q);
  }

  @Get('escrow/:id')
  @RequirePermissions('application.decide')
  escrowGet(@Param('id', ParseUUIDPipe) id: string) {
    return this.escrow.toDto(id);
  }

  @Post('escrow/:id/resolve')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  resolve(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(escrowResolveSchema)) body: EscrowResolveBody) {
    return this.escrow.resolve(user.userId, id, body);
  }

  @Get('trust/verifications')
  @RequirePermissions('brand.verify')
  verifications(@Query(ZodQuery(verificationAdminQuerySchema)) q: VerificationAdminQuery) {
    return this.verification.adminList(q);
  }

  @Post('trust/verifications/:id/:decision')
  @HttpCode(200)
  @RequirePermissions('brand.verify')
  decide(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('decision') d: string, @Body(ZodBody(decisionSchema)) body: DecisionBody) {
    if (d !== 'approve' && d !== 'reject') throw new AppError('NOT_FOUND', 'Unknown decision', 404);
    return this.verification.decide(id, d, user.userId, body.reason);
  }

  @Get('trust/verifications/:id/documents/:index')
  @RequirePermissions('brand.verify')
  document(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('index', ParseIntPipe) index: number) {
    return this.verification.documentUrl(id, index, user.userId);
  }
}
