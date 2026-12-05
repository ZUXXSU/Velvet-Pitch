import { SetMetadata } from '@nestjs/common';

export const STEP_UP_KEY = 'velvet:stepUp';
export const DEFAULT_STEP_UP_MAX_AGE_SEC = 300;

export const RequireStepUp = (maxAgeSec = DEFAULT_STEP_UP_MAX_AGE_SEC): MethodDecorator & ClassDecorator =>
  SetMetadata(STEP_UP_KEY, maxAgeSec);
