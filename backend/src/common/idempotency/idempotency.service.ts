import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../errors.js';
import { toJsonSafe } from '../interceptors/serializer.interceptor.js';

export interface IdempotencyInput {
  scope: string;
  key: string;
  userId: string | null;
  requestHash: string;
  ttlSec?: number;
  lockSec?: number;
}

export interface IdempotencyOutcome<T> {
  replayed: boolean;
  statusCode: number;
  body: T;
}

@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  hashRequest(method: string, url: string, body: unknown): string {
    return createHash('sha256')
      .update(`${method} ${url}\n${JSON.stringify(toJsonSafe(body) ?? null)}`)
      .digest('hex');
  }

  async run<T>(input: IdempotencyInput, fn: () => Promise<{ statusCode: number; body: T }>): Promise<IdempotencyOutcome<T>> {
    const id = `${input.scope}:${input.userId ?? '-'}:${input.key}`;
    const now = Date.now();
    try {
      await this.prisma.idempotencyKey.create({
        data: {
          id,
          scope: input.scope,
          userId: input.userId,
          requestHash: input.requestHash,
          lockedUntil: new Date(now + (input.lockSec ?? 60) * 1000),
          expiresAt: new Date(now + (input.ttlSec ?? 86_400) * 1000),
        },
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') throw err;
      const existing = await this.prisma.idempotencyKey.findUnique({ where: { id } });
      if (!existing) return this.run(input, fn);
      if (existing.expiresAt.getTime() < now) {
        await this.prisma.idempotencyKey.delete({ where: { id } }).catch(() => undefined);
        return this.run(input, fn);
      }
      if (existing.requestHash !== input.requestHash) {
        throw new AppError('IDEMPOTENCY_CONFLICT', 'Idempotency-Key was already used with a different request', 422);
      }
      if (existing.statusCode !== null) {
        return { replayed: true, statusCode: existing.statusCode, body: existing.response as T };
      }
      throw new AppError('IDEMPOTENCY_CONFLICT', 'A request with this Idempotency-Key is still in progress', 409);
    }
    try {
      const result = await fn();
      await this.prisma.idempotencyKey.update({
        where: { id },
        data: {
          statusCode: result.statusCode,
          response: (toJsonSafe(result.body) ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          lockedUntil: null,
        },
      });
      return { replayed: false, ...result };
    } catch (err) {
      await this.prisma.idempotencyKey.delete({ where: { id } }).catch(() => undefined);
      throw err;
    }
  }

  async purgeExpired(): Promise<number> {
    const res = await this.prisma.idempotencyKey.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    return res.count;
  }
}
