import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { KindsGuard } from '../../common/guards/kinds.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { UuidParam, ZodBody, ZodQuery } from '../../common/zod.js';
import { requireCreator } from '../money/dto/mappers.js';
import { BioService } from './bio.service.js';
import { CalendarService } from './calendar.service.js';
import {
  bioAnalyticsSchema,
  bioLinkCreateSchema,
  bioLinkUpdateSchema,
  bioOrderSchema,
  bioThemeSchema,
  calendarCreateSchema,
  calendarRangeSchema,
  calendarUpdateSchema,
  earningsQuerySchema,
  flairQuerySchema,
  type CalendarCreateInput,
  type CalendarUpdateInput,
} from './creatortools.schemas.js';
import { EarningsService } from './earnings.service.js';
import { FlairService } from './flair.service.js';
import { MediaKitService } from './media-kit.service.js';

const PublicThrottle = () => Throttle({ default: { limit: 60, ttl: 60_000 } });

@ApiTags('creator-tools')
@Controller('creator-tools')
@Kinds('creator')
@UseGuards(KindsGuard)
export class CreatorToolsController {
  constructor(
    private readonly mediaKit: MediaKitService,
    private readonly calendar: CalendarService,
    private readonly earnings: EarningsService,
    private readonly bio: BioService,
  ) {}

  @Get('media-kit')
  getMediaKit(@CurrentUser() user: AuthUser) {
    return this.mediaKit.get(requireCreator(user));
  }

  @Post('media-kit/regenerate')
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  regenerate(@CurrentUser() user: AuthUser) {
    return this.mediaKit.regenerate(requireCreator(user));
  }

  @Get('calendar')
  listCalendar(@CurrentUser() user: AuthUser, @Query(ZodQuery(calendarRangeSchema)) q: z.infer<typeof calendarRangeSchema>) {
    return this.calendar.list(requireCreator(user), q);
  }

  @Get('calendar/feed')
  feed(@CurrentUser() user: AuthUser) {
    return this.calendar.feed(requireCreator(user));
  }

  @Post('calendar/feed/rotate')
  @HttpCode(200)
  rotate(@CurrentUser() user: AuthUser) {
    return this.calendar.rotate(requireCreator(user));
  }

  @Post('calendar')
  createEntry(@CurrentUser() user: AuthUser, @Body(ZodBody(calendarCreateSchema)) body: CalendarCreateInput) {
    return this.calendar.create(requireCreator(user), body);
  }

  @Patch('calendar/:id')
  updateEntry(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string, @Body(ZodBody(calendarUpdateSchema)) body: CalendarUpdateInput) {
    return this.calendar.update(requireCreator(user), id, body);
  }

  @Delete('calendar/:id')
  @HttpCode(204)
  async deleteEntry(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string) {
    await this.calendar.remove(requireCreator(user), id);
  }

  @Get('earnings')
  getEarnings(@CurrentUser() user: AuthUser, @Query(ZodQuery(earningsQuerySchema)) q: z.infer<typeof earningsQuerySchema>) {
    return this.earnings.summary(requireCreator(user), q.fy);
  }

  @Get('earnings/export')
  async exportEarnings(@CurrentUser() user: AuthUser, @Query(ZodQuery(earningsQuerySchema)) q: z.infer<typeof earningsQuerySchema>, @Res() reply: FastifyReply) {
    const file = await this.earnings.export(requireCreator(user), q.fy, q.format ?? 'csv');
    return reply.header('Content-Type', file.contentType).header('Content-Disposition', `attachment; filename="${file.filename}"`).header('Cache-Control', 'no-store').send(file.body);
  }

  @Get('bio')
  getBio(@CurrentUser() user: AuthUser) {
    return this.bio.get(user, requireCreator(user));
  }

  @Post('bio/links')
  createLink(@CurrentUser() user: AuthUser, @Body(ZodBody(bioLinkCreateSchema)) body: z.infer<typeof bioLinkCreateSchema>) {
    return this.bio.create(requireCreator(user), body);
  }

  @Put('bio/links/order')
  reorder(@CurrentUser() user: AuthUser, @Body(ZodBody(bioOrderSchema)) body: z.infer<typeof bioOrderSchema>) {
    return this.bio.reorder(requireCreator(user), body.ids);
  }

  @Patch('bio/links/:id')
  updateLink(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string, @Body(ZodBody(bioLinkUpdateSchema)) body: z.infer<typeof bioLinkUpdateSchema>) {
    return this.bio.update(requireCreator(user), id, body);
  }

  @Delete('bio/links/:id')
  @HttpCode(204)
  async deleteLink(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string) {
    await this.bio.remove(requireCreator(user), id);
  }

  @Put('bio/theme')
  setTheme(@CurrentUser() user: AuthUser, @Body(ZodBody(bioThemeSchema)) body: z.infer<typeof bioThemeSchema>) {
    return this.bio.setTheme(user, requireCreator(user), body.theme);
  }

  @Get('bio/analytics')
  analytics(@CurrentUser() user: AuthUser, @Query(ZodQuery(bioAnalyticsSchema)) q: z.infer<typeof bioAnalyticsSchema>) {
    return this.bio.analytics(requireCreator(user), q.days);
  }
}

@ApiTags('creator-tools')
@Controller('creator-tools')
export class CreatorToolsSharedController {
  constructor(
    private readonly flair: FlairService,
    private readonly mediaKit: MediaKitService,
    private readonly calendar: CalendarService,
    private readonly bio: BioService,
  ) {}

  @Public()
  @Get('flair')
  async getFlair(@Query(ZodQuery(flairQuerySchema)) q: z.infer<typeof flairQuerySchema>) {
    return { items: await this.flair.forCreators(q.ids) };
  }

  @Public()
  @PublicThrottle()
  @Get('public/media-kit/:token')
  publicMediaKit(@Param('token') token: string) {
    return this.mediaKit.publicByToken(token);
  }

  @Public()
  @PublicThrottle()
  @Get('public/bio/:handle')
  publicBio(@Param('handle') handle: string) {
    return this.bio.publicBio(handle);
  }

  @Public()
  @PublicThrottle()
  @Post('public/bio/links/:id/click')
  @HttpCode(204)
  async click(@Param('id', UuidParam()) id: string) {
    await this.bio.click(id);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('ics/:token')
  async ics(@Param('token') token: string, @Res() reply: FastifyReply) {
    const body = await this.calendar.ics(token);
    return reply.header('Content-Type', 'text/calendar; charset=utf-8').header('Content-Disposition', 'inline; filename="velvet-pitch.ics"').header('Cache-Control', 'private, max-age=900').send(body);
  }
}
