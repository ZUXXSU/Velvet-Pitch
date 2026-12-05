import { SetMetadata } from '@nestjs/common';
import type { UserKind } from '@velvet/shared';

export const KINDS_KEY = 'velvet:kinds';

export const Kinds = (...kinds: UserKind[]): MethodDecorator & ClassDecorator => SetMetadata(KINDS_KEY, kinds);
