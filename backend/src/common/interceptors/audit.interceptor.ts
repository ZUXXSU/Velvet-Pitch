import { Injectable, Logger, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { from, mergeMap, type Observable } from 'rxjs';
import { AuditService } from '../../modules/core/audit/audit.service.js';
import { AUDIT_KEY, type AuditMeta } from '../decorators/audit.decorator.js';
import type { VelvetRequest } from '../types/request.js';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const meta = this.reflector.get<AuditMeta | undefined>(AUDIT_KEY, context.getHandler());
    const req = context.switchToHttp().getRequest<VelvetRequest>();
    const path = (req.routeOptions?.url ?? req.url ?? '').split('?')[0] ?? '';
    const autoAdmin = !meta && MUTATING.has(req.method) && /^\/v\d+\/admin\//.test(path);
    if (!meta && !autoAdmin) return next.handle();
    return next.handle().pipe(
      mergeMap((result) =>
        from(
          (async () => {
            const params = (req.params ?? {}) as Record<string, string>;
            try {
              await this.audit.record({
                action: meta?.action ?? `admin.${req.method.toLowerCase()}:${path.replace(/^\/v\d+\/admin\//, '')}`,
                entityType: meta?.entityType ?? path.split('/')[3] ?? 'admin',
                entityId: params[meta?.entityIdParam ?? 'id'] ?? null,
                data: { route: path },
              });
            } catch (err) {
              this.logger.error(`audit interceptor failed: ${(err as Error).message}`);
            }
            return result;
          })(),
        ),
      ),
    );
  }
}
