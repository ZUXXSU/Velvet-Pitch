import { SetMetadata } from '@nestjs/common';
import type { z } from 'zod';

export const SERIALIZE_KEY = 'velvet:serialize';

export const Serialize = (schema: z.ZodType): MethodDecorator & ClassDecorator => SetMetadata(SERIALIZE_KEY, schema);
