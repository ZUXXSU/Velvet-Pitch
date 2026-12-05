import { Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { EntitlementGuard, RequiresEntitlement } from '../../money/commerce/entitlement.guard.js';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../../common/decorators/brand-scope.decorator.js';
import { CurrentUser, OptionalUser } from '../../../common/decorators/current-user.decorator.js';
import { AppError } from '../../../common/errors.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { cursorQuerySchema, pageAccountBodySchema, pageSlugSchema, type CursorQuery, type PageAccountBody } from '../pages/pages.schemas.js';
import { EnforcementService } from './enforcement.service.js';
import { HierarchyService } from './hierarchy.service.js';
import { ReportsService } from './reports.service.js';
import { ReviewsService } from './reviews.service.js';
import { VerificationService } from './verification.service.js';
import {
  adminPageUpdateBodySchema,
  adminPagesQuerySchema,
  adminReportsQuerySchema,
  appealBodySchema,
  assignBodySchema,
  branchRequestBodySchema,
  branchRequestsQuerySchema,
  brandReviewBodySchema,
  candidatesQuerySchema,
  creatorReviewBodySchema,
  decisionBodySchema,
  enforcementBodySchema,
  enforcementQuerySchema,
  masterPageCreateBodySchema,
  reasonBodySchema,
  replyBodySchema,
  reportBodySchema,
  resolveReportBodySchema,
  thresholdsSchema,
  type AdminPageUpdateBody,
  type AdminPagesQuery,
  type AdminReportsQuery,
  type AppealBody,
  type AssignBody,
  type BranchRequestBody,
  type BranchRequestsQuery,
  type BrandReviewBody,
  type CandidatesQuery,
  type CreatorReviewBody,
  type DecisionBody,
  type EnforcementBody,
  type EnforcementQuery,
  type MasterPageCreateBody,
  type ReasonBody,
  type ReplyBody,
  type ReportBody,
  type ResolveReportBody,
  type Thresholds,
} from './trust.schemas.js';

const decisionParam = z.enum(['approve', 'reject']);
const appealDecisionParam = z.enum(['uphold', 'overturn']);
const adminReviewsQuerySchema = z.object({
  flagged: z.string().max(40).optional(),
  removed: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

function slugParam(slug: string): string {
  const parsed = pageSlugSchema.safeParse(slug);
  if (!parsed.success) throw AppError.notFound('Page');
  return parsed.data;
}

function decision(value: string): boolean {
  const parsed = decisionParam.safeParse(value);
  if (!parsed.success) throw AppError.notFound('Route');
  return parsed.data === 'approve';
}

@ApiTags('pages')
@Controller('pages')
export class PageHierarchyController {
  constructor(
    private readonly hierarchy: HierarchyService,
    private readonly reviews: ReviewsService,
  ) {}

  @Public()
  @Get(':slug/branches')
  branches(@Param('slug') slug: string, @Query(ZodQuery(cursorQuerySchema)) query: CursorQuery) {
    return this.hierarchy.branches(slugParam(slug), query);
  }

  @Public()
  @Get(':slug/branch-campaigns')
  branchCampaigns(@OptionalUser() user: AuthUser | undefined, @Param('slug') slug: string, @Query(ZodQuery(cursorQuerySchema)) query: CursorQuery) {
    return this.hierarchy.branchCampaigns(user, slugParam(slug), query);
  }

  @Public()
  @Get(':slug/reviews')
  pageReviews(@Param('slug') slug: string, @Query(ZodQuery(cursorQuerySchema)) query: CursorQuery) {
    return this.reviews.pageReviews(slugParam(slug), query);
  }
}

@ApiTags('brand')
@Kinds('brand_member')
@BrandScoped()
@UseGuards(EntitlementGuard)
@Controller('brand')
export class BrandTrustController {
  constructor(
    private readonly hierarchy: HierarchyService,
    private readonly reviews: ReviewsService,
    private readonly verification: VerificationService,
  ) {}

  @Post('pages/:id/branch-requests')
  @RequirePermissions('brand.update')
  @RequiresEntitlement('branchPages')
  requestBranch(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(branchRequestBodySchema)) body: BranchRequestBody, @Ip() ip: string) {
    return this.hierarchy.request(user, id, body, ip);
  }

  @Get('branch-requests')
  @RequirePermissions('brand.read')
  branchRequests(@CurrentUser() user: AuthUser) {
    return this.hierarchy.listForBrand(user);
  }

  @Post('branch-requests/:id/:decision')
  @HttpCode(200)
  @RequirePermissions('brand.update')
  decideBranch(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('decision') d: string,
    @Body(ZodBody(decisionBodySchema)) body: DecisionBody,
    @Ip() ip: string,
  ) {
    return this.hierarchy.decideAsBrand(user, id, decision(d), body, ip);
  }

  @Get('applications/:id/review')
  @RequirePermissions('application.read')
  reviewStatus(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.status(user, id);
  }

  @Post('applications/:id/review')
  @RequirePermissions('application.decide')
  review(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(brandReviewBodySchema)) body: BrandReviewBody, @Ip() ip: string) {
    return this.reviews.submit(user, id, body, ip);
  }

  @Get('verification/progress')
  @RequirePermissions('brand.read')
  progress(@CurrentUser() user: AuthUser) {
    return this.verification.progressFor(user, 'brand');
  }

  @Post('verification/evaluate')
  @HttpCode(200)
  @RequirePermissions('brand.read')
  evaluate(@CurrentUser() user: AuthUser) {
    return this.verification.progressFor(user, 'brand');
  }
}

@ApiTags('creator')
@Kinds('creator')
@Controller('creator')
export class CreatorTrustController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly verification: VerificationService,
  ) {}

  @Get('applications/:id/review')
  reviewStatus(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.status(user, id);
  }

  @Post('applications/:id/review')
  review(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(creatorReviewBodySchema)) body: CreatorReviewBody, @Ip() ip: string) {
    return this.reviews.submit(user, id, body, ip);
  }

  @Get('verification/progress')
  progress(@CurrentUser() user: AuthUser) {
    return this.verification.progressFor(user, 'creator');
  }

  @Post('verification/evaluate')
  @HttpCode(200)
  evaluate(@CurrentUser() user: AuthUser) {
    return this.verification.progressFor(user, 'creator');
  }
}

@ApiTags('reviews')
@Kinds('creator', 'brand_member', 'admin')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post('reviews/:id/reply')
  @HttpCode(200)
  reply(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(replyBodySchema)) body: ReplyBody) {
    return this.reviews.reply(user, id, body.text);
  }

  @Get('creators/:id/reviews')
  creatorReviews(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query(ZodQuery(cursorQuerySchema)) query: CursorQuery) {
    return this.reviews.creatorReviews(user, id, query);
  }
}

@ApiTags('reports')
@Kinds('creator', 'brand_member')
@Controller()
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly enforcement: EnforcementService,
  ) {}

  @Post('reports')
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(reportBodySchema)) body: ReportBody, @Ip() ip: string) {
    return this.reports.create(user, body, ip);
  }

  @Get('reports/mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.reports.mine(user);
  }

  @Get('enforcement/mine')
  enforcementMine(@CurrentUser() user: AuthUser) {
    return this.enforcement.mine(user);
  }

  @Post('enforcement/:id/appeal')
  @HttpCode(200)
  appeal(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(appealBodySchema)) body: AppealBody, @Ip() ip: string) {
    return this.enforcement.appeal(user, id, body, ip);
  }
}

@ApiTags('admin')
@Kinds('admin')
@Controller('admin')
export class AdminTrustController {
  constructor(
    private readonly hierarchy: HierarchyService,
    private readonly enforcement: EnforcementService,
    private readonly reports: ReportsService,
    private readonly reviews: ReviewsService,
    private readonly verification: VerificationService,
  ) {}

  @Get('branch-requests')
  @RequirePermissions('brand.verify')
  branchRequests(@Query(ZodQuery(branchRequestsQuerySchema)) query: BranchRequestsQuery) {
    return this.hierarchy.listForAdmin(query);
  }

  @Post('branch-requests/:id/:decision')
  @HttpCode(200)
  @RequirePermissions('brand.verify')
  decideBranch(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('decision') d: string, @Body(ZodBody(decisionBodySchema)) body: DecisionBody, @Ip() ip: string) {
    return this.hierarchy.decide(id, decision(d), body, 'admin', user.userId, ip);
  }

  @Get('pages')
  @RequirePermissions('brand.read')
  pages(@Query(ZodQuery(adminPagesQuerySchema)) query: AdminPagesQuery) {
    return this.hierarchy.adminList(query);
  }

  @Post('pages')
  @RequirePermissions('brand.create')
  createMaster(@CurrentUser() user: AuthUser, @Body(ZodBody(masterPageCreateBodySchema)) body: MasterPageCreateBody, @Ip() ip: string) {
    return this.hierarchy.createMaster(user, body, ip);
  }

  @Patch('pages/:id')
  @RequirePermissions('brand.update')
  updatePage(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(adminPageUpdateBodySchema)) body: AdminPageUpdateBody, @Ip() ip: string) {
    return this.hierarchy.adminUpdate(user, id, body, ip);
  }

  @Post('pages/:id/accounts')
  @HttpCode(200)
  @RequirePermissions('brand.update')
  pageAccount(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(pageAccountBodySchema)) body: PageAccountBody, @Ip() ip: string) {
    return this.hierarchy.adminSetAccount(user, id, body, ip);
  }

  @Post('enforcement')
  @RequirePermissions('moderation.manage')
  enforce(@CurrentUser() user: AuthUser, @Body(ZodBody(enforcementBodySchema)) body: EnforcementBody, @Ip() ip: string) {
    return this.enforcement.create(user, body, ip);
  }

  @Get('enforcement')
  @RequirePermissions('moderation.manage')
  enforcementList(@Query(ZodQuery(enforcementQuerySchema)) query: EnforcementQuery) {
    return this.enforcement.list(query);
  }

  @Post('enforcement/:id/approve')
  @HttpCode(200)
  @RequirePermissions('moderation.manage')
  approveEnforcement(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Ip() ip: string) {
    return this.enforcement.approve(user, id, ip);
  }

  @Post('enforcement/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('moderation.manage')
  cancelEnforcement(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(reasonBodySchema)) body: ReasonBody, @Ip() ip: string) {
    return this.enforcement.cancel(user, id, body.reason, ip);
  }

  @Post('enforcement/:id/appeal/:decision')
  @HttpCode(200)
  @RequirePermissions('moderation.manage')
  decideAppeal(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('decision') d: string, @Body(ZodBody(reasonBodySchema)) body: ReasonBody, @Ip() ip: string) {
    const parsed = appealDecisionParam.safeParse(d);
    if (!parsed.success) throw AppError.notFound('Route');
    return this.enforcement.decideAppeal(user, id, parsed.data === 'overturn', body.reason, ip);
  }

  @Get('reports')
  @RequirePermissions('moderation.manage')
  reportsList(@CurrentUser() user: AuthUser, @Query(ZodQuery(adminReportsQuerySchema)) query: AdminReportsQuery) {
    return this.reports.adminList(user, query);
  }

  @Post('reports/:id/assign')
  @HttpCode(200)
  @RequirePermissions('moderation.manage')
  assign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(assignBodySchema)) body: AssignBody) {
    return this.reports.assign(user, id, body.adminId);
  }

  @Post('reports/:id/resolve')
  @HttpCode(200)
  @RequirePermissions('moderation.manage')
  resolve(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(resolveReportBodySchema)) body: ResolveReportBody, @Ip() ip: string) {
    return this.reports.resolve(user, id, body, ip);
  }

  @Get('reviews')
  @RequirePermissions('moderation.manage')
  reviewsList(@Query(ZodQuery(adminReviewsQuerySchema)) query: z.infer<typeof adminReviewsQuerySchema>) {
    return this.reviews.adminList(query);
  }

  @Delete('reviews/:id')
  @HttpCode(200)
  @RequirePermissions('moderation.manage')
  removeReview(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(reasonBodySchema)) body: ReasonBody, @Ip() ip: string) {
    return this.reviews.remove(user, id, body.reason, ip);
  }

  @Get('verification/candidates')
  @RequirePermissions('brand.verify')
  candidates(@Query(ZodQuery(candidatesQuerySchema)) query: CandidatesQuery) {
    return this.verification.candidates(query);
  }

  @Post('verification/candidates/:id/:decision')
  @HttpCode(200)
  @RequirePermissions('brand.verify')
  decideCandidate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('decision') d: string, @Body(ZodBody(decisionBodySchema)) body: DecisionBody, @Ip() ip: string) {
    return this.verification.decide(user, id, decision(d), body.reason, ip);
  }

  @Get('verification/thresholds')
  @RequirePermissions('brand.verify')
  thresholds() {
    return this.verification.thresholds();
  }

  @Put('verification/thresholds')
  @RequirePermissions('brand.verify')
  putThresholds(@CurrentUser() user: AuthUser, @Body(ZodBody(thresholdsSchema)) body: Thresholds) {
    return this.verification.putThresholds(user, body);
  }

  @Post('verification/run')
  @HttpCode(200)
  @RequirePermissions('brand.verify')
  run() {
    return this.verification.enqueueRun();
  }
}
