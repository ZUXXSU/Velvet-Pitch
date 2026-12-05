import { Body, Controller, HttpCode, Ip, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { KindsGuard } from '../../../common/guards/kinds.guard.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { ZodBody } from '../../../common/zod.js';
import { exportSchema, type ExportInput } from '../dto/schemas.js';
import { ExportsService } from './exports.service.js';
import { EntitlementGuard, RequiresEntitlement } from '../commerce/entitlement.guard.js';

@ApiTags('exports')
@Controller('exports')
@Kinds('brand_member', 'admin')
@UseGuards(KindsGuard, EntitlementGuard)
export class ExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Post()
  @HttpCode(202)
  @RequiresEntitlement('exportCsv', { type: 'bodyFormat' })
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(exportSchema)) body: ExportInput, @Ip() ip: string) {
    return this.exports.request(user, body, ip);
  }
}
