import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { ZodQuery } from '../../../common/zod.js';
import { auditQuerySchema, auditVerifyQuerySchema, type AuditQuery, type AuditVerifyQuery } from '../admin.schemas.js';
import { AdminAuditService } from './admin-audit.service.js';

@ApiTags('admin')
@Kinds('admin')
@Controller('admin/audit')
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  @Get()
  @RequirePermissions('audit.read')
  query(@Query(ZodQuery(auditQuerySchema)) query: AuditQuery) {
    return this.audit.query(query);
  }

  @Get('verify')
  @RequirePermissions('audit.read')
  verify(@Query(ZodQuery(auditVerifyQuerySchema)) query: AuditVerifyQuery) {
    return this.audit.verify(query);
  }
}
