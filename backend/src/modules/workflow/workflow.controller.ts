import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { BrandScoped } from '../../common/decorators/brand-scope.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { ConversationsService } from './conversations.service.js';
import { DraftsService } from './drafts.service.js';
import { BoardService } from './board.service.js';
import {
  blockBodySchema,
  boardMoveBodySchema,
  boardQuerySchema,
  createDraftBodySchema,
  draftCommentBodySchema,
  messagesQuerySchema,
  requestChangesBodySchema,
  sendMessageBodySchema,
  threadReportBodySchema,
  type BlockBody,
  type BoardMoveBody,
  type BoardQuery,
  type CreateDraftBody,
  type DraftCommentBody,
  type MessagesQuery,
  type RequestChangesBody,
  type SendMessageBody,
  type ThreadReportBody,
} from './workflow.schemas.js';

abstract class ConversationEndpoints {
  constructor(protected readonly conversations: ConversationsService) {}

  @Get('conversations')
  list(@CurrentUser() user: AuthUser) {
    return this.conversations.list(user);
  }

  @Get('conversations/unread')
  unread(@CurrentUser() user: AuthUser) {
    return this.conversations.unreadCount(user);
  }

  @Get('conversations/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.get(user, id);
  }

  @Get('conversations/:id/messages')
  messages(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query(ZodQuery(messagesQuerySchema)) query: MessagesQuery) {
    return this.conversations.messages(user, id, query);
  }

  @Post('conversations/:id/messages')
  send(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(sendMessageBodySchema)) body: SendMessageBody) {
    return this.conversations.send(user, id, body);
  }

  @Post('conversations/:id/read')
  @HttpCode(200)
  read(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.markRead(user, id);
  }

  @Post('conversations/:id/typing')
  @HttpCode(200)
  typing(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.typing(user, id);
  }

  @Post('conversations/:id/block')
  @HttpCode(200)
  block(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(blockBodySchema)) body: BlockBody) {
    return this.conversations.block(user, id, body.blocked);
  }

  @Post('conversations/:id/report')
  report(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(threadReportBodySchema)) body: ThreadReportBody,
    @Ip() ip: string,
  ) {
    return this.conversations.report(user, id, body, ip);
  }
}

@ApiTags('creator')
@Kinds('creator')
@Controller('creator')
export class CreatorWorkflowController extends ConversationEndpoints {
  constructor(conversations: ConversationsService, private readonly drafts: DraftsService) {
    super(conversations);
  }

  @Get('applications/:id/drafts')
  listDrafts(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.list(user, id);
  }

  @Post('applications/:id/drafts')
  createDraft(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(createDraftBodySchema)) body: CreateDraftBody) {
    return this.drafts.create(user, id, body);
  }

  @Post('drafts/:draftId/comments')
  comment(@CurrentUser() user: AuthUser, @Param('draftId', ParseUUIDPipe) draftId: string, @Body(ZodBody(draftCommentBodySchema)) body: DraftCommentBody) {
    return this.drafts.comment(user, draftId, body);
  }
}

@ApiTags('brand')
@Kinds('brand_member')
@BrandScoped()
@RequirePermissions('application.read')
@Controller('brand')
export class BrandWorkflowController extends ConversationEndpoints {
  constructor(conversations: ConversationsService, private readonly drafts: DraftsService, private readonly board: BoardService) {
    super(conversations);
  }

  @Post('conversations/:id/brief')
  brief(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.sendBrief(user, id);
  }

  @Get('applications/:id/drafts')
  listDrafts(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.list(user, id);
  }

  @Post('drafts/:draftId/comments')
  comment(@CurrentUser() user: AuthUser, @Param('draftId', ParseUUIDPipe) draftId: string, @Body(ZodBody(draftCommentBodySchema)) body: DraftCommentBody) {
    return this.drafts.comment(user, draftId, body);
  }

  @Post('drafts/:draftId/request-changes')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  requestChanges(
    @CurrentUser() user: AuthUser,
    @Param('draftId', ParseUUIDPipe) draftId: string,
    @Body(ZodBody(requestChangesBodySchema)) body: RequestChangesBody,
  ) {
    return this.drafts.requestChanges(user, draftId, body);
  }

  @Post('drafts/:draftId/approve')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  approve(@CurrentUser() user: AuthUser, @Param('draftId', ParseUUIDPipe) draftId: string) {
    return this.drafts.approve(user, draftId);
  }

  @Get('campaigns/:id/board')
  getBoard(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query(ZodQuery(boardQuerySchema)) query: BoardQuery) {
    return this.board.board(user, id, query);
  }

  @Post('board/move')
  @HttpCode(200)
  @RequirePermissions('application.decide')
  move(@CurrentUser() user: AuthUser, @Body(ZodBody(boardMoveBodySchema)) body: BoardMoveBody, @Ip() ip: string) {
    return this.board.move(user, body, ip);
  }
}
