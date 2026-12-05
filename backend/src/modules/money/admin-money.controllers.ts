import { Body, Controller, Get, HttpCode, Ip, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { RequireStepUp } from '../../common/decorators/step-up.decorator.js';
import { KindsGuard } from '../../common/guards/kinds.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { StepUpGuard } from '../../common/guards/step-up.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { AppError } from '../../common/errors.js';
import { AuditService } from '../core/audit/audit.service.js';
import { UuidParam, ZodBody, ZodParam, ZodQuery } from '../../common/zod.js';
import {
  adminKycListQuerySchema,
  batchCreateSchema,
  batchListQuerySchema,
  capabilitySchema,
  discrepancyCreateSchema,
  discrepancyListQuerySchema,
  discrepancyResolveSchema,
  feeRulesUpdateSchema,
  integrationUpdateSchema,
  kycDecisionSchema,
  kycDocTypeSchema,
  payoutListQuerySchema,
  type FeeRulesUpdateInput,
  type IntegrationUpdateInput,
  type PayoutListQuery,
} from './dto/schemas.js';
import { DiscrepancyService } from './discrepancy/discrepancy.service.js';
import { FeeRulesService } from './fee-rules/fee-rules.service.js';
import { IntegrationSettingsService } from './integrations/integration-settings.service.js';
import { ProviderRouter } from './integrations/provider-router.js';
import { KycService } from './kyc/kyc.service.js';
import { PayoutsService } from './payouts/payouts.service.js';
import { CAPABILITY_PROVIDERS, type Capability, type ProviderKey } from './providers/provider.types.js';

@ApiTags('admin-money')
@Controller('admin')
@Kinds('admin')
@UseGuards(KindsGuard, PermissionsGuard, StepUpGuard)
export class AdminMoneyController {
  constructor(
    private readonly fees: FeeRulesService,
    private readonly payouts: PayoutsService,
    private readonly discrepancies: DiscrepancyService,
    private readonly kyc: KycService,
  ) {}

  @Get('fee-rules')
  @RequirePermissions('fee_rule.manage')
  feeRules(@Query(ZodQuery(z.object({ brandId: z.uuid().optional() }))) q: { brandId?: string }) {
    return this.fees.view(q.brandId);
  }

  @Put('fee-rules')
  @RequirePermissions('fee_rule.manage')
  updateFeeRules(@CurrentUser() user: AuthUser, @Body(ZodBody(feeRulesUpdateSchema)) body: FeeRulesUpdateInput, @Ip() ip: string) {
    return this.fees.update(body, user.userId, ip);
  }

  @Get('payouts')
  @RequirePermissions('payout.read')
  listPayouts(@Query(ZodQuery(payoutListQuerySchema)) q: PayoutListQuery) {
    return this.payouts.adminList(q);
  }

  @Post('payouts/:id/retry')
  @HttpCode(200)
  @RequirePermissions('payout.release')
  @RequireStepUp()
  retryPayout(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string, @Ip() ip: string) {
    return this.payouts.retry(id, user.userId, ip);
  }

  @Get('payout-batches')
  @RequirePermissions('payout.read')
  listBatches(@Query(ZodQuery(batchListQuerySchema)) q: z.infer<typeof batchListQuerySchema>) {
    return this.payouts.listBatches(q);
  }

  @Post('payout-batches')
  @RequirePermissions('payout.batch')
  async createBatch(@CurrentUser() user: AuthUser, @Body(ZodBody(batchCreateSchema)) body: z.infer<typeof batchCreateSchema>) {
    const batch = await this.payouts.createBatch(body, user.userId, 'manual');
    if (!batch) throw new AppError('NO_ELIGIBLE_PAYOUTS', 'No queued payouts are due', 422);
    return batch;
  }

  @Post('payout-batches/:id/release')
  @HttpCode(200)
  @RequirePermissions('payout.release')
  @RequireStepUp()
  release(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string, @Ip() ip: string) {
    return this.payouts.requestRelease(id, user.userId, ip);
  }

  @Get('discrepancies')
  @RequirePermissions('discrepancy.manage')
  listDiscrepancies(@Query(ZodQuery(discrepancyListQuerySchema)) q: z.infer<typeof discrepancyListQuerySchema>) {
    return this.discrepancies.list(q);
  }

  @Post('discrepancies')
  @RequirePermissions('discrepancy.manage')
  createDiscrepancy(@CurrentUser() user: AuthUser, @Body(ZodBody(discrepancyCreateSchema)) body: z.infer<typeof discrepancyCreateSchema>) {
    return this.discrepancies.create(body, user.userId);
  }

  @Post('discrepancies/:id/resolve')
  @HttpCode(200)
  @RequirePermissions('discrepancy.manage')
  resolveDiscrepancy(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string, @Body(ZodBody(discrepancyResolveSchema)) body: z.infer<typeof discrepancyResolveSchema>, @Ip() ip: string) {
    return this.discrepancies.resolve(id, body, user.userId, ip);
  }

  @Post('discrepancies/:id/waive')
  @HttpCode(200)
  @RequirePermissions('discrepancy.manage')
  waiveDiscrepancy(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string, @Body(ZodBody(z.object({ note: z.string().max(2000).optional() }).strict())) body: { note?: string }) {
    return this.discrepancies.waive(id, body.note, user.userId);
  }

  @Get('kyc')
  @RequirePermissions('kyc.read')
  listKyc(@Query(ZodQuery(adminKycListQuerySchema)) q: z.infer<typeof adminKycListQuerySchema>) {
    return this.kyc.adminList(q);
  }

  @Get('kyc/:creatorId')
  @RequirePermissions('kyc.read')
  kycDetail(@Param('creatorId', UuidParam()) creatorId: string) {
    return this.kyc.adminDetail(creatorId);
  }

  @Post('kyc/:creatorId/documents/:type/view-url')
  @HttpCode(200)
  @RequirePermissions('kyc.view_document')
  @RequireStepUp()
  viewUrl(
    @CurrentUser() user: AuthUser,
    @Param('creatorId', UuidParam()) creatorId: string,
    @Param('type', ZodParam(kycDocTypeSchema)) type: z.infer<typeof kycDocTypeSchema>,
    @Ip() ip: string,
  ) {
    return this.kyc.documentViewUrl(creatorId, type, user.userId, ip);
  }

  @Post('kyc/:creatorId/approve')
  @HttpCode(200)
  @RequirePermissions('kyc.decide')
  approveKyc(@CurrentUser() user: AuthUser, @Param('creatorId', UuidParam()) creatorId: string, @Body(ZodBody(kycDecisionSchema)) body: { reason?: string }, @Ip() ip: string) {
    return this.kyc.decide(creatorId, 'approve', user.userId, body.reason, ip);
  }

  @Post('kyc/:creatorId/reject')
  @HttpCode(200)
  @RequirePermissions('kyc.decide')
  rejectKyc(@CurrentUser() user: AuthUser, @Param('creatorId', UuidParam()) creatorId: string, @Body(ZodBody(kycDecisionSchema)) body: { reason?: string }, @Ip() ip: string) {
    return this.kyc.decide(creatorId, 'reject', user.userId, body.reason, ip);
  }
}

@ApiTags('admin-integrations')
@Controller('admin/integrations')
@Kinds('admin')
@UseGuards(KindsGuard, PermissionsGuard, StepUpGuard)
@RequirePermissions('integration.manage')
export class AdminIntegrationsController {
  constructor(
    private readonly settings: IntegrationSettingsService,
    private readonly router: ProviderRouter,
    private readonly audit: AuditService,
  ) {}

  private async view(capability: Capability) {
    const s = await this.settings.get(capability);
    const health = await this.router.healthRows(capability);
    return {
      capability,
      enabled: s.enabled,
      primaryProvider: s.primaryProvider,
      fallbackProvider: s.fallbackProvider,
      mode: s.mode,
      config: s.config,
      updatedAt: s.updatedAt ?? undefined,
      providers: CAPABILITY_PROVIDERS[capability].map((key) => {
        const h = health.get(key);
        return {
          key,
          configured: this.router.configured(capability, key, s.mode),
          healthy: h?.healthy ?? false,
          lastCheckedAt: h?.lastCheckedAt?.toISOString() ?? null,
          lastError: h?.lastError ?? null,
        };
      }),
    };
  }

  @Get()
  async list() {
    const all = await this.settings.all();
    return Promise.all([...all.keys()].map((c) => this.view(c)));
  }

  @Put(':capability')
  @RequireStepUp()
  async update(
    @CurrentUser() user: AuthUser,
    @Param('capability', ZodParam(capabilitySchema)) capability: Capability,
    @Body(ZodBody(integrationUpdateSchema)) body: IntegrationUpdateInput,
    @Ip() ip: string,
  ) {
    const allowed = CAPABILITY_PROVIDERS[capability];
    for (const key of [body.primaryProvider, body.fallbackProvider].filter((k): k is ProviderKey => !!k)) {
      if (!allowed.includes(key)) throw new AppError('PROVIDER_UNSUPPORTED', `${key} does not support ${capability}`, 422, { capability, provider: key });
      if (!this.router.configured(capability, key, body.mode)) {
        throw new AppError('PROVIDER_NOT_CONFIGURED', `${key} has no ${body.mode} credentials for ${capability}`, 422, { capability, provider: key, mode: body.mode });
      }
    }
    const { before, after } = await this.settings.update(capability, body, user.userId);
    await this.audit.record({ actorId: user.userId, action: 'integration.update', entityType: 'integration_setting', entityId: capability, before, after, ip });
    return this.view(capability);
  }

  @Post(':capability/test')
  @HttpCode(200)
  async test(@CurrentUser() user: AuthUser, @Param('capability', ZodParam(capabilitySchema)) capability: Capability) {
    const s = await this.settings.get(capability);
    const keys = CAPABILITY_PROVIDERS[capability];
    const results = await Promise.all(keys.map((k) => this.router.test(capability, k, s.mode)));
    await this.audit.record({ actorId: user.userId, action: 'integration.test', entityType: 'integration_setting', entityId: capability, after: { results: results.map((r) => ({ key: r.key, healthy: r.healthy })) } });
    return { capability, mode: s.mode, results };
  }
}
