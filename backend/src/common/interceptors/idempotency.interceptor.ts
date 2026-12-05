import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { from, type Observable, lastValueFrom } from 'rxjs';
import { IdempotencyService } from '../idempotency/idempotency.service.js';
import { IDEMPOTENT_KEY } from '../decorators/idempotent.decorator.js';
import { AppError } from '../errors.js';
import type { VelvetReply, VelvetRequest } from '../types/request.js';

interface IdempotentMeta {
  scope: string;
  required: boolean;
  ttlSec: number;
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly idempotency: IdempotencyService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<IdempotentMeta | undefined>(IDEMPOTENT_KEY, context.getHandler());
    if (!meta || context.getType() !== 'http') return next.handle();
    const http = context.switchToHttp();
    const req = http.getRequest<VelvetRequest>();
    const reply = http.getResponse<VelvetReply>();
    const header = req.headers['idempotency-key'];
    const key = Array.isArray(header) ? header[0] : header;
    if (!key) {
      if (meta.required) throw new AppError('VALIDATION_FAILED', 'Idempotency-Key header is required', 400);
      return next.handle();
    }
    if (!/^[A-Za-z0-9_\-:.]{8,128}$/.test(key)) throw new AppError('VALIDATION_FAILED', 'Invalid Idempotency-Key', 400);
    const requestHash = this.idempotency.hashRequest(req.method, req.url, req.body);
    return from(
      (async () => {
        const outcome = await this.idempotency.run(
          { scope: meta.scope, key, userId: req.user?.userId ?? null, requestHash, ttlSec: meta.ttlSec },
          async () => ({ statusCode: reply.statusCode, body: await lastValueFrom(next.handle(), { defaultValue: undefined }) }),
        );
        if (outcome.replayed) {
          reply.header('Idempotent-Replayed', 'true');
          reply.status(outcome.statusCode);
        }
        return outcome.body;
      })(),
    );
  }
}
