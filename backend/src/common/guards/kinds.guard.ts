import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserKind } from '@velvet/shared';
import { KINDS_KEY } from '../decorators/roles.decorator.js';
import { AppError } from '../errors.js';
import type { VelvetRequest } from '../types/request.js';

@Injectable()
export class KindsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const kinds = this.reflector.getAllAndOverride<UserKind[] | undefined>(KINDS_KEY, [context.getHandler(), context.getClass()]);
    if (!kinds?.length) return true;
    const user = context.switchToHttp().getRequest<VelvetRequest>().user;
    if (!user) throw AppError.unauthenticated();
    if (!kinds.includes(user.kind)) throw AppError.forbidden('This endpoint is not available for your account type');
    return true;
  }
}
