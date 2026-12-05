import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser, OptionalUser } from '../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import {
  commentCreateSchema,
  cursorSchema,
  mentionQuerySchema,
  postCreateSchema,
  postListQuerySchema,
  postUpdateSchema,
  reactionSchema,
  type CommentCreateBody,
  type MentionQuery,
  type PostCreateBody,
  type PostListQuery,
  type PostUpdateBody,
  type ReactionBody,
  type SocialCursor,
} from './social.schemas.js';
import { SocialService } from './social.service.js';

const PostWrite = () => Throttle({ default: { limit: 10, ttl: 60_000 } });
const CommentWrite = () => Throttle({ default: { limit: 20, ttl: 60_000 } });
const ReactWrite = () => Throttle({ default: { limit: 60, ttl: 60_000 } });

@ApiTags('posts')
@Controller('posts')
export class PostsController {
  constructor(private readonly svc: SocialService) {}

  @Public()
  @Get('feed')
  feed(@OptionalUser() user: AuthUser | undefined, @Query(ZodQuery(cursorSchema)) query: SocialCursor) {
    return this.svc.feed(user, query);
  }

  @Public()
  @Get()
  list(@OptionalUser() user: AuthUser | undefined, @Query(ZodQuery(postListQuerySchema)) query: PostListQuery) {
    return this.svc.list(user, query);
  }

  @Public()
  @Get(':id')
  get(@OptionalUser() user: AuthUser | undefined, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.get(user, id);
  }

  @Kinds('creator', 'brand_member')
  @PostWrite()
  @Post()
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(postCreateSchema)) body: PostCreateBody) {
    return this.svc.create(user, body);
  }

  @Kinds('creator', 'brand_member')
  @PostWrite()
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(postUpdateSchema)) body: PostUpdateBody) {
    return this.svc.update(user, id, body);
  }

  @Kinds('creator', 'brand_member')
  @PostWrite()
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.remove(user, id);
  }

  @Kinds('creator', 'brand_member')
  @ReactWrite()
  @Put(':id/reaction')
  react(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(reactionSchema)) body: ReactionBody) {
    return this.svc.react(user, id, body.type);
  }

  @Kinds('creator', 'brand_member')
  @ReactWrite()
  @Delete(':id/reaction')
  unreact(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.unreact(user, id);
  }

  @Public()
  @Get(':id/comments')
  comments(@OptionalUser() user: AuthUser | undefined, @Param('id', ParseUUIDPipe) id: string, @Query(ZodQuery(cursorSchema)) query: SocialCursor) {
    return this.svc.comments(user, id, query);
  }

  @Kinds('creator', 'brand_member')
  @CommentWrite()
  @Post(':id/comments')
  comment(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(commentCreateSchema)) body: CommentCreateBody) {
    return this.svc.comment(user, id, body);
  }
}

@ApiTags('posts')
@Controller('comments')
export class CommentsController {
  constructor(private readonly svc: SocialService) {}

  @Public()
  @Get(':id/replies')
  replies(@OptionalUser() user: AuthUser | undefined, @Param('id', ParseUUIDPipe) id: string, @Query(ZodQuery(cursorSchema)) query: SocialCursor) {
    return this.svc.replies(user, id, query);
  }

  @Kinds('creator', 'brand_member')
  @CommentWrite()
  @Delete(':id')
  @HttpCode(200)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.removeComment(user, id);
  }
}

@ApiTags('posts')
@Controller('mentions')
export class MentionsController {
  constructor(private readonly svc: SocialService) {}

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Kinds('creator', 'brand_member')
  @Get('suggest')
  suggest(@Query(ZodQuery(mentionQuerySchema)) query: MentionQuery) {
    return this.svc.suggest(query);
  }
}
