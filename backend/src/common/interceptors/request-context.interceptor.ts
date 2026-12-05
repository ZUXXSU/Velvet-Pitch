import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { RequestContext } from '../context/request-context.js';
import type { VelvetRequest } from '../types/request.js';

@Injectable()
export class RequestContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<VelvetRequest>();
    const store = {
      requestId: String(req.id ?? ''),
      ip: req.ip,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
      user: req.user,
      path: req.url,
      method: req.method,
    };
    return new Observable((subscriber) => RequestContext.run(store, () => next.handle().subscribe(subscriber)));
  }
}
