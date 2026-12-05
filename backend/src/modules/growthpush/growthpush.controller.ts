import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentUser, OptionalUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { UuidParam, ZodBody, ZodPipe, ZodQuery } from '../../common/zod.js';
import { FestiveService } from './festive.service.js';
import * as S from './growthpush.schemas.js';
import { PushCenterService } from './push-center.service.js';
import { monthOf, ReferralBoardService } from './referral-board.service.js';
import { SponsoredService } from './sponsored.service.js';

type Q<T extends z.ZodType> = z.infer<T>;

@ApiTags('push')
@Controller('push')
@Kinds('creator', 'brand_member', 'admin')
export class PushController {
  constructor(private readonly push: PushCenterService) {}

  @Post('devices')
  register(@CurrentUser() u: AuthUser, @Body(ZodBody(S.deviceSchema)) body: Q<typeof S.deviceSchema>) {
    return this.push.register(u.userId, body);
  }

  @Get('devices')
  devices(@CurrentUser() u: AuthUser) {
    return this.push.devices(u.userId);
  }

  @Delete('devices/:id')
  remove(@CurrentUser() u: AuthUser, @Param('id', UuidParam()) id: string) {
    return this.push.removeDevice(u.userId, id);
  }

  @Get('preferences')
  preferences(@CurrentUser() u: AuthUser) {
    return this.push.preferences(u.userId);
  }

  @Put('preferences')
  update(@CurrentUser() u: AuthUser, @Body(ZodBody(S.preferencesSchema)) body: Q<typeof S.preferencesSchema>) {
    return this.push.updatePreferences(u.userId, body);
  }

  @Post('test')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  test(@CurrentUser() u: AuthUser) {
    return this.push.test(u.userId);
  }

  @Get('deliveries')
  deliveries(@CurrentUser() u: AuthUser, @Query(ZodQuery(S.limitSchema)) q: Q<typeof S.limitSchema>) {
    return this.push.deliveries(u.userId, q.limit);
  }
}

@ApiTags('sponsored')
@Controller('sponsored')
@Kinds('creator', 'brand_member')
export class SponsoredController {
  constructor(private readonly sponsored: SponsoredService) {}

  @Get('inventory')
  inventory(@Query(ZodQuery(S.inventoryQuerySchema)) q: Q<typeof S.inventoryQuerySchema>) {
    return this.sponsored.inventory(q.kind, q.days);
  }

  @Get('results')
  results(@CurrentUser() u: AuthUser, @Query(ZodQuery(S.resultsQuerySchema)) q: Q<typeof S.resultsQuerySchema>) {
    return this.sponsored.results(u, q.range);
  }

  @Public()
  @Get('search')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  search(@OptionalUser() u: AuthUser | undefined, @Query(ZodQuery(S.searchQuerySchema)) q: Q<typeof S.searchQuerySchema>) {
    return this.sponsored.search(q, u?.userId);
  }

  @Public()
  @Post(':boostId/events')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  event(@OptionalUser() u: AuthUser | undefined, @Param('boostId', UuidParam()) id: string, @Body(ZodBody(S.eventSchema)) body: Q<typeof S.eventSchema>) {
    return this.sponsored.event(id, body.type, body.placement, u?.userId);
  }
}

@ApiTags('growth')
@Controller()
export class SeasonalController {
  constructor(
    private readonly festive: FestiveService,
    private readonly board: ReferralBoardService,
    private readonly push: PushCenterService,
  ) {}

  @Public()
  @Get('push/config')
  pushConfig() {
    return this.push.pushConfig();
  }

  @Public()
  @Get('festive/active')
  active(@OptionalUser() u: AuthUser | undefined) {
    return this.festive.active(u);
  }

  @Public()
  @Get('referrals/leaderboard')
  leaderboard(@OptionalUser() u: AuthUser | undefined, @Query(ZodQuery(S.leaderboardQuerySchema)) q: Q<typeof S.leaderboardQuerySchema>) {
    return this.board.leaderboard(q, u);
  }
}

@ApiTags('admin')
@Kinds('admin')
@Controller('admin')
export class AdminGrowthPushController {
  constructor(
    private readonly push: PushCenterService,
    private readonly sponsored: SponsoredService,
    private readonly festive: FestiveService,
    private readonly board: ReferralBoardService,
  ) {}

  @Get('push/overview')
  @RequirePermissions('billing.read')
  pushOverview() {
    return this.push.adminOverview();
  }

  @Get('sponsored/inventory')
  @RequirePermissions('billing.read')
  inventory() {
    return this.sponsored.adminList();
  }

  @Put('sponsored/inventory/:kind')
  @RequirePermissions('fee_rule.manage')
  putInventory(@Param('kind', new ZodPipe(S.inventoryKindSchema, 'param')) kind: string, @Body(ZodBody(S.inventoryPutSchema)) body: Q<typeof S.inventoryPutSchema>) {
    return this.sponsored.adminPut(kind, body);
  }

  @Get('festive')
  @RequirePermissions('billing.read')
  festiveList() {
    return this.festive.list();
  }

  @Post('festive')
  @RequirePermissions('fee_rule.manage')
  festiveCreate(@Body(ZodBody(S.festiveSchema)) body: Q<typeof S.festiveSchema>) {
    return this.festive.create(body);
  }

  @Patch('festive/:id')
  @RequirePermissions('fee_rule.manage')
  festiveUpdate(@Param('id', UuidParam()) id: string, @Body(ZodBody(S.festiveUpdateSchema)) body: Q<typeof S.festiveUpdateSchema>) {
    return this.festive.update(id, body);
  }

  @Delete('festive/:id')
  @RequirePermissions('fee_rule.manage')
  festiveDelete(@Param('id', UuidParam()) id: string) {
    return this.festive.remove(id);
  }

  @Get('referral-prizes')
  @RequirePermissions('billing.read')
  prizes(@Query(ZodQuery(S.monthQuerySchema)) q: Q<typeof S.monthQuerySchema>) {
    return this.board.adminGet(q.month ?? monthOf());
  }

  @Put('referral-prizes/:month')
  @RequirePermissions('fee_rule.manage')
  setPrizes(@Param('month', new ZodPipe(S.monthParamSchema, 'param')) month: string, @Body(ZodBody(S.prizesSchema)) body: Q<typeof S.prizesSchema>) {
    return this.board.setPrizes(month, body.prizes);
  }

  @Post('referral-prizes/:month/award')
  @HttpCode(200)
  @RequirePermissions('fee_rule.manage')
  award(@Param('month', new ZodPipe(S.monthParamSchema, 'param')) month: string) {
    return this.board.award(month);
  }
}
