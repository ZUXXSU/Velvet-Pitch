import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../common/decorators/brand-scope.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { MatchService } from './match.service.js';
import { RateCardService } from './rate-card.service.js';
import { SavedSearchesService } from './saved-searches.service.js';
import { ShowcaseService } from './showcase.service.js';
import { TrustSummaryService } from './trust-summary.service.js';
import {
  matchCampaignsBodySchema,
  matchFeedQuerySchema,
  rateCardBodySchema,
  savedSearchCreateSchema,
  savedSearchUpdateSchema,
  showcaseToggleSchema,
  type MatchCampaignsBody,
  type MatchFeedQuery,
  type RateCardBody,
  type SavedSearchCreate,
  type SavedSearchUpdate,
  type ShowcaseToggle,
} from './discovery.schemas.js';

@ApiTags('discovery')
@Kinds('creator')
@Controller('match')
export class MatchController {
  constructor(private readonly match: MatchService) {}

  @Post('campaigns')
  @HttpCode(200)
  campaigns(@CurrentUser() user: AuthUser, @Body(ZodBody(matchCampaignsBodySchema)) body: MatchCampaignsBody) {
    return this.match.forCampaigns(user, body.campaignIds);
  }

  @Get('feed')
  feed(@CurrentUser() user: AuthUser, @Query(ZodQuery(matchFeedQuerySchema)) query: MatchFeedQuery) {
    return this.match.feed(user, query.limit);
  }

  @Get('campaigns/:id')
  one(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.match.forCampaign(user, id);
  }
}

@ApiTags('discovery')
@Kinds('brand_member')
@BrandScoped()
@Controller('brand/campaigns')
export class BrandMatchController {
  constructor(private readonly match: MatchService) {}

  @Get(':id/matches')
  @RequirePermissions('application.read')
  matches(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.match.forApplicants(user, id);
  }
}

@ApiTags('discovery')
@Kinds('creator', 'brand_member')
@Controller('saved-searches')
export class SavedSearchesController {
  constructor(private readonly saved: SavedSearchesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.saved.list(user);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(savedSearchCreateSchema)) body: SavedSearchCreate) {
    return this.saved.create(user, body);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(savedSearchUpdateSchema)) body: SavedSearchUpdate) {
    return this.saved.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(200)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.saved.remove(user, id);
  }

  @Get(':id/results')
  results(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.saved.results(user, id);
  }
}

@ApiTags('discovery')
@Kinds('creator')
@Controller('creator/rate-card')
export class RateCardController {
  constructor(private readonly rates: RateCardService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.rates.get(user);
  }

  @Put()
  put(@CurrentUser() user: AuthUser, @Body(ZodBody(rateCardBodySchema)) body: RateCardBody) {
    return this.rates.put(user, body);
  }

  @Get('suggestions')
  suggestions(@CurrentUser() user: AuthUser) {
    return this.rates.suggestions(user);
  }
}

@ApiTags('discovery')
@Controller('trust')
export class TrustSummaryController {
  constructor(private readonly trust: TrustSummaryService) {}

  @Public()
  @Get('creators/:id')
  creator(@Param('id') id: string) {
    return this.trust.creator(id.slice(0, 80));
  }

  @Public()
  @Get('brands/:id')
  brand(@Param('id', ParseUUIDPipe) id: string) {
    return this.trust.brand(id);
  }

  @Public()
  @Get('pages/:slug')
  page(@Param('slug') slug: string) {
    return this.trust.page(slug.slice(0, 80));
  }
}

@ApiTags('discovery')
@Controller('showcase')
export class ShowcaseController {
  constructor(private readonly showcase: ShowcaseService) {}

  @Public()
  @Get('creators/:id')
  creator(@Param('id') id: string) {
    return this.showcase.forCreator(id.slice(0, 80));
  }

  @Public()
  @Get('pages/:slug')
  page(@Param('slug') slug: string) {
    return this.showcase.forPage(slug.slice(0, 80));
  }

  @Kinds('creator', 'brand_member')
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.showcase.mine(user);
  }

  @Kinds('creator', 'brand_member')
  @Put(':applicationId')
  toggle(@CurrentUser() user: AuthUser, @Param('applicationId', ParseUUIDPipe) applicationId: string, @Body(ZodBody(showcaseToggleSchema)) body: ShowcaseToggle) {
    return this.showcase.toggle(user, applicationId, body.hidden);
  }
}
