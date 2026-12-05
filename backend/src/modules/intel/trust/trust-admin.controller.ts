import { Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { KindsGuard } from '../../../common/guards/kinds.guard.js';
import { PermissionsGuard } from '../../../common/guards/permissions.guard.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { parseInput } from '../lib/validate.js';
import { BenchmarksService } from './benchmarks.service.js';
import { TrustService, type TrustBreakdownDto } from './trust.service.js';

const overrideSchema = z.object({
  score: z.number().int().min(0).max(100),
  reason: z.string().trim().min(5).max(1000),
});

@Controller('admin')
@Kinds('admin')
@UseGuards(KindsGuard, PermissionsGuard)
export class TrustAdminController {
  constructor(
    private readonly trust: TrustService,
    private readonly benchmarks: BenchmarksService,
  ) {}

  @Get('creators/:id/trust')
  @RequirePermissions('creator.read')
  breakdown(@Param('id', new ParseUUIDPipe()) id: string): Promise<TrustBreakdownDto> {
    return this.trust.getBreakdown(id);
  }

  @Post('creators/:id/trust/override')
  @HttpCode(200)
  @RequirePermissions('trust.override')
  override(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ): Promise<TrustBreakdownDto> {
    const input = parseInput(overrideSchema, body);
    return this.trust.override(id, input.score, input.reason, { userId: user.userId, ip });
  }

  @Delete('creators/:id/trust/override')
  @RequirePermissions('trust.override')
  clearOverride(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() user: AuthUser, @Ip() ip: string): Promise<TrustBreakdownDto> {
    return this.trust.clearOverride(id, { userId: user.userId, ip });
  }

  @Post('creators/:id/trust/recompute')
  @HttpCode(200)
  @RequirePermissions('trust.override')
  async recompute(@Param('id', new ParseUUIDPipe()) id: string): Promise<TrustBreakdownDto> {
    await this.trust.computeForCreator(id);
    return this.trust.getBreakdown(id);
  }

  @Get('intel/tier-benchmarks')
  @RequirePermissions('report.read')
  tierBenchmarks(): ReturnType<BenchmarksService['list']> {
    return this.benchmarks.list();
  }
}
