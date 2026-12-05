import { Injectable } from '@nestjs/common';
import type { Job as JobDto } from '@velvet/shared';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { StorageService } from '../../../infra/cloud/storage/storage.service.js';
import { isQueueName } from '../../../infra/queue/queues.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';

export interface JobResultMeta {
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  [key: string]: unknown;
}

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async create(type: string, ownerUserId: string | null, payload: object = {}, queue?: string): Promise<{ jobId: string }> {
    const prefix = type.split('.')[0] ?? type;
    const job = await this.prisma.job.create({
      data: {
        type,
        queue: queue ?? (isQueueName(prefix) ? prefix : 'misc'),
        status: 'queued',
        ownerId: ownerUserId,
        payload: payload as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    return { jobId: job.id };
  }

  async markRunning(jobId: string): Promise<void> {
    await this.prisma.job.updateMany({
      where: { id: jobId, status: { in: ['queued', 'running', 'failed'] } },
      data: { status: 'running', startedAt: new Date(), attempts: { increment: 1 }, error: null },
    });
  }

  async complete(jobId: string, resultKey: string | null, meta?: JobResultMeta): Promise<void> {
    await this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'done',
        resultKey,
        resultMeta: meta ? (meta as Prisma.InputJsonValue) : undefined,
        finishedAt: new Date(),
        error: null,
      },
    });
  }

  async fail(jobId: string, error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    await this.prisma.job.update({
      where: { id: jobId },
      data: { status: 'failed', error: message.slice(0, 1000), finishedAt: new Date() },
    });
  }

  async isFinished(jobId: string): Promise<boolean> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId }, select: { status: true } });
    return !job || job.status === 'done';
  }

  async get(jobId: string, user: AuthUser): Promise<JobDto> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) throw AppError.notFound('Job');
    const isOwner = job.ownerId === user.userId;
    if (!isOwner && user.kind !== 'admin') throw AppError.notFound('Job');
    let resultUrl: string | null = null;
    if (job.status === 'done' && job.resultKey) {
      const meta = (job.resultMeta ?? {}) as JobResultMeta;
      resultUrl = await this.storage.presignGet({ bucket: 'private', key: job.resultKey, ttlSec: 300, downloadName: meta.fileName });
    }
    return {
      id: job.id,
      status: job.status,
      resultUrl,
      error: job.status === 'failed' ? (job.error ?? 'Job failed') : null,
    };
  }
}
