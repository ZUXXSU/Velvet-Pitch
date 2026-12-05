import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { AppError } from '../errors.js';
import type { VelvetRequest } from '../types/request.js';

export const RawBody = createParamDecorator((_: unknown, ctx: ExecutionContext): Buffer => {
  const req = ctx.switchToHttp().getRequest<VelvetRequest>();
  if (!req.rawBody) throw new AppError('WEBHOOK_SIGNATURE_INVALID', 'Raw body unavailable', 400);
  return req.rawBody;
});
