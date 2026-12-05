import { Injectable, type ArgumentMetadata, type PipeTransform } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AppError } from './errors.js';

export function formatZodIssues(error: z.ZodError): { path: string; message: string; code: string }[] {
  return error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message, code: i.code }));
}

@Injectable()
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(
    private readonly schema: T,
    private readonly location: 'body' | 'query' | 'param' = 'body',
  ) {}

  transform(value: unknown, _meta: ArgumentMetadata): z.output<T> {
    const input = this.location === 'body' && (value === undefined || value === '') ? {} : value;
    const parsed = this.schema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('VALIDATION_FAILED', `Invalid request ${this.location}`, 400, {
        location: this.location,
        issues: formatZodIssues(parsed.error),
      });
    }
    return parsed.data;
  }
}

export function ZodBody<T extends z.ZodType>(schema: T): ZodPipe<T> {
  return new ZodPipe(schema, 'body');
}

export function ZodQuery<T extends z.ZodType>(schema: T): ZodPipe<T> {
  return new ZodPipe(schema, 'query');
}

export function ZodParam<T extends z.ZodType>(schema: T): ZodPipe<T> {
  return new ZodPipe(schema, 'param');
}

export const UuidParam = (): ZodPipe<z.ZodUUID> => new ZodPipe(z.uuid(), 'param');

export function zodDto<T extends z.ZodType>(schema: T) {
  return createZodDto(schema as never);
}

export function parseOrThrow<T extends z.ZodType>(schema: T, value: unknown, code = 'VALIDATION_FAILED'): z.output<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new AppError(code, 'Validation failed', 400, { issues: formatZodIssues(parsed.error) });
  return parsed.data;
}
