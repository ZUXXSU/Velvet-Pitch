import { SetMetadata } from '@nestjs/common';

export const AUDIT_KEY = 'velvet:audit';

export interface AuditMeta {
  action: string;
  entityType: string;
  entityIdParam?: string;
}

export const Audit = (action: string, entityType: string, entityIdParam = 'id'): MethodDecorator =>
  SetMetadata(AUDIT_KEY, { action, entityType, entityIdParam } satisfies AuditMeta);
