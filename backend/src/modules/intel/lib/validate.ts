import type { z } from 'zod';
import { AppError } from '../../../common/errors.js';

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new AppError('VALIDATION_FAILED', 'Invalid request', 400, {
      issues: res.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  return res.data as z.infer<S>;
}
