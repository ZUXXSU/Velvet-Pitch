import { SetMetadata } from '@nestjs/common';

export const IDEMPOTENT_KEY = 'velvet:idempotent';

export const Idempotent = (scope: string, options: { required?: boolean; ttlSec?: number } = {}): MethodDecorator =>
  SetMetadata(IDEMPOTENT_KEY, { scope, required: options.required ?? false, ttlSec: options.ttlSec ?? 86_400 });
