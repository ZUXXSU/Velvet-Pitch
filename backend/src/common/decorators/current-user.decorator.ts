import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { AppError } from '../errors.js';
import type { AuthUser } from '../types/auth-user.js';
import type { VelvetRequest } from '../types/request.js';

export const CurrentUser = createParamDecorator((field: keyof AuthUser | undefined, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<VelvetRequest>();
  const user = req.user;
  if (!user) throw AppError.unauthenticated();
  return field ? user[field] : user;
});

export const OptionalUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser | undefined => {
  return ctx.switchToHttp().getRequest<VelvetRequest>().user;
});
