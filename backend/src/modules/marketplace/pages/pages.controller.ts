import { Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { EntitlementGuard, RequiresEntitlement } from '../../money/commerce/entitlement.guard.js';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../../common/decorators/brand-scope.decorator.js';
import { CurrentUser, OptionalUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import {
  cursorQuerySchema,
  feedQuerySchema,
  pageAccountBodySchema,
  pageCreateBodySchema,
  pageSlugSchema,
  pageUpdateBodySchema,
  searchQuerySchema,
  type CursorQuery,
  type FeedQuery,
  type PageAccountBody,
  type PageCreateBody,
  type PageUpdateBody,
  type SearchQuery,
} from './pages.schemas.js';
import { PagesService } from './pages.service.js';
import { AnalyticsService, analyticsQuerySchema, type AnalyticsQuery } from './analytics.service.js';
import { AppError } from '../../../common/errors.js';

function slugParam(slug: string): string {
  const parsed = pageSlugSchema.safeParse(slug);
  if (!parsed.success) throw AppError.notFound('Page');
  return parsed.data;
}

@ApiTags('feed')
@Controller('feed')
export class FeedController {
  constructor(private readonly pages: PagesService) {}

  @Public()
  @Get()
  list(@OptionalUser() user: AuthUser | undefined, @Query(ZodQuery(feedQuerySchema)) query: FeedQuery) {
    return this.pages.feed(user, query);
  }

  @Kinds('creator')
  @Get('saved')
  saved(@CurrentUser() user: AuthUser, @Query(ZodQuery(cursorQuerySchema)) query: CursorQuery) {
    return this.pages.saved(user, query);
  }

  @Kinds('creator')
  @Post(':campaignId/save')
  @HttpCode(200)
  save(@CurrentUser() user: AuthUser, @Param('campaignId', ParseUUIDPipe) campaignId: string) {
    return this.pages.save(user, campaignId);
  }

  @Kinds('creator')
  @Delete(':campaignId/save')
  @HttpCode(200)
  unsave(@CurrentUser() user: AuthUser, @Param('campaignId', ParseUUIDPipe) campaignId: string) {
    return this.pages.unsave(user, campaignId);
  }
}

@ApiTags('feed')
@Controller('search')
export class SearchController {
  constructor(private readonly pages: PagesService) {}

  @Public()
  @Get()
  search(@OptionalUser() user: AuthUser | undefined, @Query(ZodQuery(searchQuerySchema)) query: SearchQuery) {
    return this.pages.search(user, query);
  }
}

@ApiTags('pages')
@Controller('pages')
export class PagesController {
  constructor(
    private readonly pages: PagesService,
    private readonly analytics: AnalyticsService,
  ) {}

  @Public()
  @Get('suggested')
  suggested(@OptionalUser() user: AuthUser | undefined, @Query(ZodQuery(cursorQuerySchema)) query: CursorQuery) {
    return this.pages.suggested(user, query.limit);
  }

  @Public()
  @Get(':slug')
  async get(@OptionalUser() user: AuthUser | undefined, @Param('slug') slug: string) {
    const page = await this.pages.getPage(user, slugParam(slug));
    if (user?.kind !== 'brand_member') await this.analytics.recordView(page.id);
    return page;
  }

  @Public()
  @Get(':slug/campaigns')
  campaigns(@OptionalUser() user: AuthUser | undefined, @Param('slug') slug: string, @Query(ZodQuery(cursorQuerySchema)) query: CursorQuery) {
    return this.pages.pageCampaigns(user, slugParam(slug), query);
  }

  @Kinds('creator')
  @Post(':slug/follow')
  @HttpCode(200)
  follow(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.pages.follow(user, slugParam(slug));
  }

  @Kinds('creator')
  @Delete(':slug/follow')
  @HttpCode(200)
  unfollow(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.pages.unfollow(user, slugParam(slug));
  }
}

@ApiTags('creator')
@Kinds('creator')
@Controller('creator/following')
export class CreatorFollowingController {
  constructor(private readonly pages: PagesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string }) {
    return this.pages.following(user, query);
  }
}

@ApiTags('creator')
@Kinds('creator')
@UseGuards(EntitlementGuard)
@Controller('creator/analytics')
export class CreatorAnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  @RequiresEntitlement('analyticsDepthDays', { type: 'queryRangeDays', param: 'range' })
  get(@CurrentUser() user: AuthUser, @Query(ZodQuery(analyticsQuerySchema)) query: AnalyticsQuery) {
    return this.analytics.creator(user, query);
  }
}

@ApiTags('brand')
@Kinds('brand_member')
@BrandScoped()
@UseGuards(EntitlementGuard)
@Controller('brand/pages')
export class BrandPagesController {
  constructor(
    private readonly pages: PagesService,
    private readonly analytics: AnalyticsService,
  ) {}

  @Get(':id/analytics')
  @RequirePermissions('report.read')
  @RequiresEntitlement('analyticsDepthDays', { type: 'queryRangeDays', param: 'range' })
  analyticsFor(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query(ZodQuery(analyticsQuerySchema)) query: AnalyticsQuery) {
    return this.analytics.page(user, id, query);
  }

  @Get()
  @RequirePermissions('brand.read')
  list(@CurrentUser() user: AuthUser) {
    return this.pages.listManaged(user);
  }

  @Post()
  @RequirePermissions('brand.update')
  @RequiresEntitlement('pageCount', { type: 'count', current: 'pageCount' })
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(pageCreateBodySchema)) body: PageCreateBody, @Ip() ip: string) {
    return this.pages.create(user, body, ip);
  }

  @Get(':id')
  @RequirePermissions('brand.read')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.pages.managedPage(user, id);
  }

  @Patch(':id')
  @RequirePermissions('brand.update')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(pageUpdateBodySchema)) body: PageUpdateBody, @Ip() ip: string) {
    return this.pages.update(user, id, body, ip);
  }

  @Post(':id/accounts')
  @HttpCode(200)
  @RequirePermissions('brand.update')
  addAccount(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(pageAccountBodySchema)) body: PageAccountBody, @Ip() ip: string) {
    return this.pages.addAccount(user, id, body, ip);
  }

  @Delete(':id/accounts/:accountBrandId')
  @HttpCode(200)
  @RequirePermissions('brand.update')
  removeAccount(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('accountBrandId', ParseUUIDPipe) brandId: string,
    @Ip() ip: string,
  ) {
    return this.pages.removeAccount(user, id, brandId, ip);
  }
}
