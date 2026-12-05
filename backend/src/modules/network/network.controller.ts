import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser, OptionalUser } from '../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { AppError } from '../../common/errors.js';
import {
  authorKindSchema,
  highlightCreateSchema,
  highlightUpdateSchema,
  limitQuerySchema,
  mineQuerySchema,
  networkCursorSchema,
  storyCreateSchema,
  trendingQuerySchema,
  type AuthorKind,
  type HighlightCreateBody,
  type HighlightUpdateBody,
  type LimitQuery,
  type MineQuery,
  type NetworkCursor,
  type StoryCreateBody,
  type TrendingQuery,
} from './network.schemas.js';
import { NetworkService } from './network.service.js';
import { StoriesService } from './stories.service.js';
import { TrendingService } from './trending.service.js';

const PublicThrottle = () => Throttle({ default: { limit: 60, ttl: 60_000 } });

function kindParam(kind: string): AuthorKind {
  const parsed = authorKindSchema.safeParse(kind);
  if (!parsed.success) throw AppError.notFound('Author');
  return parsed.data;
}

@ApiTags('network')
@Controller('creators')
export class CreatorFollowController {
  constructor(private readonly network: NetworkService) {}

  @Kinds('creator', 'brand_member')
  @Post(':handle/follow')
  @HttpCode(200)
  follow(@CurrentUser() user: AuthUser, @Param('handle') handle: string) {
    return this.network.follow(user, handle);
  }

  @Kinds('creator', 'brand_member')
  @Delete(':handle/follow')
  @HttpCode(200)
  unfollow(@CurrentUser() user: AuthUser, @Param('handle') handle: string) {
    return this.network.unfollow(user, handle);
  }
}

@ApiTags('network')
@Controller('creators/public')
export class PublicNetworkController {
  constructor(private readonly network: NetworkService) {}

  @Public()
  @PublicThrottle()
  @Get(':handle/network')
  summary(@OptionalUser() user: AuthUser | undefined, @Param('handle') handle: string) {
    return this.network.network(user, handle);
  }

  @Public()
  @PublicThrottle()
  @Get(':handle/followers')
  followers(@Param('handle') handle: string, @Query(ZodQuery(networkCursorSchema)) q: NetworkCursor) {
    return this.network.followers(handle, q);
  }

  @Public()
  @PublicThrottle()
  @Get(':handle/following')
  following(@Param('handle') handle: string, @Query(ZodQuery(networkCursorSchema)) q: NetworkCursor) {
    return this.network.following(handle, q);
  }

  @Public()
  @PublicThrottle()
  @Get(':handle/similar')
  similar(@OptionalUser() user: AuthUser | undefined, @Param('handle') handle: string, @Query(ZodQuery(limitQuerySchema)) q: LimitQuery) {
    return this.network.similarCreators(user, handle, q.limit);
  }
}

@ApiTags('network')
@Controller('pages')
export class PageSimilarController {
  constructor(private readonly network: NetworkService) {}

  @Public()
  @Get(':slug/similar')
  similar(@OptionalUser() user: AuthUser | undefined, @Param('slug') slug: string, @Query(ZodQuery(limitQuerySchema)) q: LimitQuery) {
    return this.network.similarPages(user, slug, q.limit);
  }
}

@ApiTags('network')
@Controller('network')
export class SuggestionsController {
  constructor(private readonly network: NetworkService) {}

  @Kinds('creator', 'brand_member')
  @Get('suggestions')
  suggestions(@CurrentUser() user: AuthUser, @Query(ZodQuery(limitQuerySchema)) q: LimitQuery) {
    return this.network.suggestions(user, q.limit);
  }
}

@ApiTags('stories')
@Controller('stories')
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Public()
  @Get('strip')
  strip(@OptionalUser() user: AuthUser | undefined) {
    return this.stories.strip(user);
  }

  @Kinds('creator', 'brand_member')
  @Get('mine')
  mine(@CurrentUser() user: AuthUser, @Query(ZodQuery(mineQuerySchema)) q: MineQuery) {
    return this.stories.mine(user, q.pageId);
  }

  @Public()
  @Get('author/:kind/:key')
  byAuthor(@OptionalUser() user: AuthUser | undefined, @Param('kind') kind: string, @Param('key') key: string) {
    return this.stories.byAuthor(user, kindParam(kind), key);
  }

  @Kinds('creator', 'brand_member')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(storyCreateSchema)) body: StoryCreateBody) {
    return this.stories.create(user, body);
  }

  @Kinds('creator', 'brand_member')
  @Delete(':id')
  @HttpCode(200)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.stories.remove(user, id);
  }

  @Kinds('creator', 'brand_member')
  @Post(':id/view')
  @HttpCode(200)
  view(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.stories.view(user, id);
  }

  @Kinds('creator', 'brand_member')
  @Get(':id/viewers')
  viewers(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query(ZodQuery(networkCursorSchema)) q: NetworkCursor) {
    return this.stories.viewers(user, id, q);
  }
}

@ApiTags('stories')
@Controller('highlights')
export class HighlightsController {
  constructor(private readonly stories: StoriesService) {}

  @Public()
  @Get(':kind/:key')
  list(@OptionalUser() user: AuthUser | undefined, @Param('kind') kind: string, @Param('key') key: string) {
    return this.stories.highlights(user, kindParam(kind), key);
  }

  @Kinds('creator', 'brand_member')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(highlightCreateSchema)) body: HighlightCreateBody) {
    return this.stories.createHighlight(user, body);
  }

  @Kinds('creator', 'brand_member')
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(highlightUpdateSchema)) body: HighlightUpdateBody) {
    return this.stories.updateHighlight(user, id, body);
  }

  @Kinds('creator', 'brand_member')
  @Delete(':id')
  @HttpCode(200)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.stories.deleteHighlight(user, id);
  }
}

@ApiTags('trending')
@Controller('trending')
export class TrendingController {
  constructor(private readonly trending: TrendingService) {}

  @Public()
  @PublicThrottle()
  @Get()
  list(@Query(ZodQuery(trendingQuerySchema)) q: TrendingQuery) {
    return this.trending.trending(q);
  }

  @Public()
  @PublicThrottle()
  @Get('cities')
  cities() {
    return this.trending.cities();
  }

  @Public()
  @PublicThrottle()
  @Get('city/:city')
  city(@Param('city') city: string, @Query(ZodQuery(limitQuerySchema)) q: LimitQuery) {
    return this.trending.city(city, q.limit);
  }
}
