import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { CurrentUser, OptionalUser } from '../../../common/decorators/current-user.decorator.js';
import { AppError } from '../../../common/errors.js';
import { Idempotent } from '../../../common/decorators/idempotent.decorator.js';
import { ZodBody, ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import type { VelvetRequest } from '../../../common/types/request.js';
import { ConfigService } from '../../../config/config.service.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AdminStoreService } from './admin-store.service.js';
import { BoostsService } from './boosts.service.js';
import { CreditPacksService } from './credit-packs.service.js';
import * as S from './commerce.schemas.js';
import { EntitlementGuard, RequiresEntitlement } from './entitlement.guard.js';
import { EntitlementsService } from './entitlements.service.js';
import { GrowthService } from './growth.service.js';
import { IapService } from './iap.service.js';
import { InsightsService } from './insights.service.js';
import { LedgerService } from './ledger.service.js';
import { StoreService } from './store.service.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { subjectOf } from './subject.js';

type Q<T extends z.ZodType> = z.infer<T>;

@ApiTags('store')
@Kinds('creator', 'brand_member')
@Controller()
export class StoreController {
  constructor(
    private readonly store: StoreService,
    private readonly ledger: LedgerService,
    private readonly entitlements: EntitlementsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly boosts: BoostsService,
    private readonly growth: GrowthService,
    private readonly iap: IapService,
    private readonly prisma: PrismaService,
    private readonly creditPacks: CreditPacksService,
  ) {}

  @Public()
  @Kinds()
  @Get('store/catalog')
  async catalog(@OptionalUser() user: AuthUser | undefined, @Query(ZodQuery(S.channelQuerySchema)) q: Q<typeof S.channelQuerySchema>) {
    if (!user || (user.kind !== 'creator' && user.kind !== 'brand_member')) return this.publicCatalog(q.channel);
    const s = subjectOf(user);
    const plans = await this.entitlements.plans(s.audience);
    const priced = await Promise.all(
      plans.map(async (p) => ({
        ...p,
        prices: (await this.subscriptionsPrices(p.key)).filter((x) => q.channel === 'web' || (q.channel === 'ios_iap' ? x.appleProductId : x.googleProductId)),
      })),
    );
    return { channel: q.channel, packs: await this.store.packs(s.audience, q.channel), creditPacks: await this.creditPacks.catalog(s.audience, q.channel), plans: priced, boosts: await this.boosts.products(), offers: await this.growth.offers(user) };
  }

  private async publicCatalog(channel: Q<typeof S.channelQuerySchema>['channel']) {
    const audiences = ['brand', 'creator'] as const;
    const uniq = <T extends { id: string }>(rows: T[]) => [...new Map(rows.map((r) => [r.id, r])).values()];
    const plans = [...new Map((await Promise.all(audiences.map((a) => this.entitlements.plans(a)))).flat().map((p) => [p.key, p])).values()];
    const priced = await Promise.all(plans.map(async (p) => ({ ...p, prices: (await this.subscriptionsPrices(p.key)).filter((x) => channel === 'web' || (channel === 'ios_iap' ? x.appleProductId : x.googleProductId)) })));
    const packs = uniq((await Promise.all(audiences.map((a) => this.store.packs(a, channel)))).flat());
    const creditPacks = uniq((await Promise.all(audiences.map((a) => this.creditPacks.catalog(a, channel)))).flat());
    return { channel, packs, creditPacks, plans: priced, boosts: await this.boosts.products(), offers: [] };
  }

  private async subscriptionsPrices(planKey: string) {
    return this.prisma.planPrice
      .findMany({ where: { plan: { key: planKey }, active: true }, orderBy: { pricePaise: 'asc' } })
      .then((rows) => rows.map((r) => ({ id: r.id, period: r.period, pricePaise: r.pricePaise, listPricePaise: r.listPricePaise, discountPct: r.listPricePaise ? Math.round((1 - r.pricePaise / r.listPricePaise) * 100) : 0, appleProductId: r.appleProductId, googleProductId: r.googleProductId })));
  }

  @Get('wallet')
  async wallet(@CurrentUser() user: AuthUser) {
    const s = subjectOf(user);
    const gems = await this.ledger.balances(s.subjectType, s.subjectId);
    const lots = await this.prisma.gemLot.findMany({ where: { subjectType: s.subjectType, subjectId: s.subjectId, remaining: { gt: 0 }, expiresAt: { gt: new Date() } }, orderBy: { expiresAt: 'asc' }, take: 10, select: { remaining: true, expiresAt: true } });
    const credits = await this.creditPacks.balanceFor(user);
    return { subjectType: s.subjectType, subjectId: s.subjectId, gems, expiring: lots.map((l) => ({ amount: l.remaining, expiresAt: l.expiresAt.toISOString() })), ...(credits ? { credits } : {}) };
  }

  @Post('credits/topup')
  @Kinds('creator')
  @Idempotent('credits.topup', { required: true })
  topupCredits(@CurrentUser() user: AuthUser, @Req() req: VelvetRequest, @Body(ZodBody(S.creditTopupBodySchema)) body: Q<typeof S.creditTopupBodySchema>) {
    const header = req.headers['idempotency-key'];
    return this.creditPacks.topup(user, body, Array.isArray(header) ? header[0] : header);
  }

  @Get('wallet/ledger')
  ledgerHistory(@CurrentUser() user: AuthUser, @Query(ZodQuery(S.cursorSchema)) q: Q<typeof S.cursorSchema>) {
    const s = subjectOf(user);
    return this.ledger.history(s.subjectType, s.subjectId, q);
  }

  @Post('store/checkout')
  checkout(@CurrentUser() user: AuthUser, @Body(ZodBody(S.checkoutBodySchema)) body: Q<typeof S.checkoutBodySchema>) {
    return this.store.checkout(user, body);
  }

  @Post('store/checkout/verify')
  @HttpCode(200)
  verify(@CurrentUser() user: AuthUser, @Body(ZodBody(S.verifyBodySchema)) body: Q<typeof S.verifyBodySchema>) {
    return this.store.verify(user, body);
  }

  @Get('store/orders')
  orders(@CurrentUser() user: AuthUser, @Query(ZodQuery(S.cursorSchema)) q: Q<typeof S.cursorSchema>) {
    return this.store.orders(user, q);
  }

  @Post('store/coupons/validate')
  @HttpCode(200)
  validateCoupon(@CurrentUser() user: AuthUser, @Body(ZodBody(S.couponValidateBodySchema)) body: Q<typeof S.couponValidateBodySchema>) {
    return this.store.validateCouponFor(user, body.code, body.item);
  }

  @Post('store/iap/apple/verify')
  @HttpCode(200)
  apple(@CurrentUser() user: AuthUser, @Body(ZodBody(S.appleVerifyBodySchema)) body: Q<typeof S.appleVerifyBodySchema>) {
    return this.iap.verifyApple(user, body);
  }

  @Post('store/iap/google/verify')
  @HttpCode(200)
  google(@CurrentUser() user: AuthUser, @Body(ZodBody(S.googleVerifyBodySchema)) body: Q<typeof S.googleVerifyBodySchema>) {
    return this.iap.verifyGoogle(user, body);
  }

  @Get('entitlements')
  async entitlementsGet(@CurrentUser() user: AuthUser) {
    const s = subjectOf(user);
    const e = await this.entitlements.forSubject(s);
    return { subjectType: s.subjectType, subjectId: s.subjectId, plan: { key: e.plan.key, name: e.plan.name, rank: e.plan.rank }, subscription: await this.subscriptions.toDto(e.subscription), entitlements: e.entitlements, usage: await this.entitlements.usage(s) };
  }

  @Get('paywall/:feature')
  paywall(@CurrentUser() user: AuthUser, @Param('feature') feature: string) {
    const parsed = S.featureParamSchema.safeParse(feature);
    if (!parsed.success) throw AppError.notFound('Feature');
    return this.entitlements.paywall(user, parsed.data);
  }

  @Get('subscription')
  subscription(@CurrentUser() user: AuthUser) {
    return this.subscriptions.get(user);
  }

  @Post('subscription/checkout')
  subscriptionCheckout(@CurrentUser() user: AuthUser, @Body(ZodBody(S.subscriptionCheckoutBodySchema)) body: Q<typeof S.subscriptionCheckoutBodySchema>) {
    return this.subscriptions.checkout(user, body);
  }

  @Post('subscription/change')
  @HttpCode(200)
  subscriptionChange(@CurrentUser() user: AuthUser, @Body(ZodBody(S.subscriptionChangeBodySchema)) body: Q<typeof S.subscriptionChangeBodySchema>) {
    return this.subscriptions.change(user, body);
  }

  @Post('subscription/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @Body(ZodBody(S.reasonOptionalSchema)) body: Q<typeof S.reasonOptionalSchema>) {
    return this.subscriptions.cancel(user, body.reason);
  }

  @Post('subscription/resume')
  @HttpCode(200)
  resume(@CurrentUser() user: AuthUser) {
    return this.subscriptions.resume(user);
  }

  @Post('subscription/pause')
  @HttpCode(200)
  pause(@CurrentUser() user: AuthUser, @Body(ZodBody(S.pauseBodySchema)) body: Q<typeof S.pauseBodySchema>) {
    return this.subscriptions.pause(user, body.cycles);
  }

  @Get('boosts/products')
  boostProducts() {
    return this.boosts.products();
  }

  @Post('boosts')
  createBoost(@CurrentUser() user: AuthUser, @Body(ZodBody(S.boostBodySchema)) body: Q<typeof S.boostBodySchema>) {
    if (user.kind === 'brand_member' && !user.permissions.includes('campaign.update')) throw AppError.forbidden('Your brand role cannot buy boosts');
    return this.boosts.create(user, body);
  }

  @Get('boosts')
  listBoosts(@CurrentUser() user: AuthUser, @Query(ZodQuery(S.boostListQuerySchema)) q: Q<typeof S.boostListQuerySchema>) {
    return this.boosts.list(user, q.status);
  }

  @Post('boosts/:id/cancel')
  @HttpCode(200)
  cancelBoost(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.boosts.cancel(user, id);
  }

  @Get('boosts/:id/analytics')
  boostAnalytics(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.boosts.analytics(user, id);
  }

  @Get('referrals/me')
  referrals(@CurrentUser() user: AuthUser, @Req() req: VelvetRequest) {
    return this.growth.referrals(user, process.env.PUBLIC_WEB_URL || `${req.protocol}://${req.headers.host}`);
  }

  @Post('referrals/redeem')
  @HttpCode(200)
  redeem(@CurrentUser() user: AuthUser, @Body(ZodBody(S.redeemBodySchema)) body: Q<typeof S.redeemBodySchema>) {
    return this.growth.redeem(user, body.code);
  }

  @Post('streaks/check-in')
  @HttpCode(200)
  checkIn(@CurrentUser() user: AuthUser) {
    return this.growth.checkIn(user);
  }

  @Get('achievements')
  achievements(@CurrentUser() user: AuthUser) {
    return this.growth.achievements(user);
  }

  @Post('achievements/:key/claim')
  @HttpCode(200)
  claim(@CurrentUser() user: AuthUser, @Param('key') key: string) {
    return this.growth.claim(user, key);
  }

  @Get('offers')
  offers(@CurrentUser() user: AuthUser) {
    return this.growth.offers(user);
  }
}

@ApiTags('store')
@Kinds('creator', 'brand_member')
@UseGuards(EntitlementGuard)
@Controller()
export class PremiumToolsController {
  constructor(private readonly insights: InsightsService) {}

  @Post('ai/brief')
  @HttpCode(200)
  @Kinds('brand_member')
  @RequiresEntitlement('aiBriefWriter')
  brief(@Body(ZodBody(S.aiBriefBodySchema)) body: Q<typeof S.aiBriefBodySchema>) {
    return this.insights.brief(body);
  }

  @Get('insights/competitors')
  @RequiresEntitlement('competitorInsights')
  competitors(@CurrentUser() user: AuthUser, @Query(ZodQuery(S.insightsQuerySchema)) q: Q<typeof S.insightsQuerySchema>) {
    return this.insights.competitors(user, q.category);
  }
}

@ApiTags('store')
@Controller()
export class PublicGrowthController {
  constructor(
    private readonly growth: GrowthService,
    private readonly boosts: BoostsService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get('leaderboards/creators')
  leaderboard(@Query(ZodQuery(S.leaderboardQuerySchema)) q: Q<typeof S.leaderboardQuerySchema>) {
    return this.growth.leaderboard(q);
  }

  @Public()
  @Get('carousel')
  carousel() {
    return this.boosts.carousel(this.config.get('PUBLIC_WEB_URL'));
  }

  @Public()
  @Post('boosts/:id/events')
  @HttpCode(200)
  event(@OptionalUser() user: AuthUser | undefined, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(S.boostEventBodySchema)) body: Q<typeof S.boostEventBodySchema>) {
    return this.boosts.recordEvent(id, body.type, user?.userId);
  }
}

@ApiTags('webhooks')
@Controller('webhooks')
export class StoreWebhooksController {
  constructor(private readonly iap: IapService) {}

  @Public()
  @Post('apple/notifications')
  @HttpCode(200)
  apple(@Body() body: { signedPayload?: string }) {
    if (!body?.signedPayload) throw AppError.badRequest('VALIDATION_FAILED', 'signedPayload is required');
    return this.iap.appleNotification(body.signedPayload);
  }

  @Public()
  @Post('google/rtdn')
  @HttpCode(200)
  google(@Query('token') token: string | undefined, @Body() body: { message?: { data?: string } }) {
    return this.iap.googleRtdn(token, body ?? {});
  }
}

@ApiTags('admin')
@Kinds('admin')
@Controller('admin')
export class AdminStoreController {
  constructor(
    private readonly admin: AdminStoreService,
    private readonly store: StoreService,
    private readonly creditPacks: CreditPacksService,
  ) {}

  @Get('store/credit-packs')
  @RequirePermissions('billing.read')
  creditPackList() {
    return this.creditPacks.adminList();
  }

  @Post('store/credit-packs')
  @RequirePermissions('fee_rule.manage')
  createCreditPack(@CurrentUser() u: AuthUser, @Body(ZodBody(S.creditPackSchema)) body: Q<typeof S.creditPackSchema>) {
    return this.creditPacks.adminUpsert(u, null, body);
  }

  @Patch('store/credit-packs/:id')
  @RequirePermissions('fee_rule.manage')
  updateCreditPack(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(S.creditPackUpdateSchema)) body: Q<typeof S.creditPackUpdateSchema>) {
    return this.creditPacks.adminUpsert(u, id, body);
  }

  @Get('store/plans')
  @RequirePermissions('billing.read')
  plans() {
    return this.admin.plans();
  }

  @Post('store/plans')
  @RequirePermissions('fee_rule.manage')
  createPlan(@CurrentUser() u: AuthUser, @Body(ZodBody(S.planCreateSchema)) body: Q<typeof S.planCreateSchema>) {
    return this.admin.createPlan(u, body);
  }

  @Patch('store/plans/:id')
  @RequirePermissions('fee_rule.manage')
  updatePlan(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(S.planUpdateSchema)) body: Q<typeof S.planUpdateSchema>) {
    return this.admin.updatePlan(u, id, body);
  }

  @Put('store/plans/:id/prices')
  @RequirePermissions('fee_rule.manage')
  prices(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(S.pricesSchema)) body: Q<typeof S.pricesSchema>) {
    return this.admin.putPrices(u, id, body);
  }

  @Get('store/packs')
  @RequirePermissions('billing.read')
  packs() {
    return this.admin.packs();
  }

  @Post('store/packs')
  @RequirePermissions('fee_rule.manage')
  createPack(@CurrentUser() u: AuthUser, @Body(ZodBody(S.packSchema)) body: Q<typeof S.packSchema>) {
    return this.admin.upsertPack(u, null, body);
  }

  @Patch('store/packs/:id')
  @RequirePermissions('fee_rule.manage')
  updatePack(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(S.packUpdateSchema)) body: Q<typeof S.packUpdateSchema>) {
    return this.admin.upsertPack(u, id, body);
  }

  @Get('store/coupons')
  @RequirePermissions('billing.read')
  coupons() {
    return this.admin.coupons();
  }

  @Post('store/coupons')
  @RequirePermissions('fee_rule.manage')
  createCoupon(@CurrentUser() u: AuthUser, @Body(ZodBody(S.couponSchema)) body: Q<typeof S.couponSchema>) {
    return this.admin.upsertCoupon(u, null, body);
  }

  @Patch('store/coupons/:id')
  @RequirePermissions('fee_rule.manage')
  updateCoupon(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(S.couponUpdateSchema)) body: Q<typeof S.couponUpdateSchema>) {
    return this.admin.upsertCoupon(u, id, body);
  }

  @Get('store/offers')
  @RequirePermissions('billing.read')
  offers() {
    return this.admin.offers();
  }

  @Post('store/offers')
  @RequirePermissions('fee_rule.manage')
  createOffer(@CurrentUser() u: AuthUser, @Body(ZodBody(S.offerSchema)) body: Q<typeof S.offerSchema>) {
    return this.admin.upsertOffer(u, null, body);
  }

  @Patch('store/offers/:id')
  @RequirePermissions('fee_rule.manage')
  updateOffer(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(S.offerUpdateSchema)) body: Q<typeof S.offerUpdateSchema>) {
    return this.admin.upsertOffer(u, id, body);
  }

  @Get('store/boost-products')
  @RequirePermissions('billing.read')
  boostProducts() {
    return this.admin.boostProducts();
  }

  @Put('store/boost-products/:kind')
  @RequirePermissions('fee_rule.manage')
  putBoostProduct(@CurrentUser() u: AuthUser, @Param('kind') kind: string, @Body(ZodBody(S.boostProductSchema)) body: Q<typeof S.boostProductSchema>) {
    return this.admin.putBoostProduct(u, kind, body);
  }

  @Get('store/orders')
  @RequirePermissions('billing.read')
  orders(@Query(ZodQuery(S.adminOrdersQuerySchema)) q: Q<typeof S.adminOrdersQuerySchema>) {
    return this.admin.orders(q);
  }

  @Post('store/orders/:id/refund')
  @HttpCode(200)
  @RequirePermissions('invoice.manage')
  refund(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(ZodBody(S.refundBodySchema)) body: Q<typeof S.refundBodySchema>) {
    return this.store.refund(u, id, body);
  }

  @Post('store/gems/grant')
  @HttpCode(200)
  @RequirePermissions('fee_rule.manage')
  grant(@CurrentUser() u: AuthUser, @Body(ZodBody(S.grantBodySchema)) body: Q<typeof S.grantBodySchema>) {
    return this.admin.grant(u, body);
  }

  @Get('store/subscriptions')
  @RequirePermissions('billing.read')
  subscriptions(@Query(ZodQuery(S.adminSubsQuerySchema)) q: Q<typeof S.adminSubsQuerySchema>) {
    return this.admin.subscriptionsList(q);
  }

  @Get('revenue')
  @RequirePermissions('billing.read')
  revenue(@Query(ZodQuery(S.revenueQuerySchema)) q: Q<typeof S.revenueQuerySchema>) {
    return this.admin.revenue(q.range);
  }
}
