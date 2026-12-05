import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { Paginated } from '@velvet/shared';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { KindsGuard } from '../../../common/guards/kinds.guard.js';
import { PermissionsGuard } from '../../../common/guards/permissions.guard.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { ReportsService, type AdminOverviewDto, type BrandDashboardDto, type CampaignReportDto } from './reports.service.js';

function brandScope(user: AuthUser): string {
  if (!user.brandId) throw new AppError('BRAND_SCOPE_REQUIRED', 'No brand associated with this account', 403);
  return user.brandId;
}

@Controller('brand/reports')
@Kinds('brand_member')
@RequirePermissions('report.read')
@UseGuards(KindsGuard, PermissionsGuard)
export class BrandReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthUser, @Query('range') range?: string): Promise<BrandDashboardDto> {
    return this.reports.brandDashboard(brandScope(user), this.reports.parseRange(range));
  }

  @Get('campaigns')
  campaigns(
    @CurrentUser() user: AuthUser,
    @Query() query: { range?: string; page?: string; pageSize?: string; sort?: string },
  ): Promise<Paginated<CampaignReportDto>> {
    return this.reports.brandCampaignsPage(brandScope(user), this.reports.parseRange(query.range ?? 'all'), query);
  }
}

@Controller('admin/reports')
@Kinds('admin')
@UseGuards(KindsGuard, PermissionsGuard)
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('overview')
  @RequirePermissions('report.read')
  overview(): Promise<AdminOverviewDto> {
    return this.reports.adminOverview();
  }
}
