import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue, type JobsOptions } from 'bullmq';
import { ConfigService } from '../../config/config.service.js';
import { RedisService } from '../redis/redis.service.js';
import { QUEUE_SETTINGS, type QueueName } from './queues.js';

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly queues = new Map<QueueName, Queue>();

  constructor(
    private readonly config: ConfigService,
    private readonly redis: RedisService,
  ) {}

  get prefix(): string {
    return this.config.get('QUEUE_PREFIX');
  }

  getQueue(name: QueueName): Queue {
    let q = this.queues.get(name);
    if (!q) {
      q = new Queue(name, {
        connection: this.redis.createBullConnection() as never,
        prefix: this.prefix,
        defaultJobOptions: QUEUE_SETTINGS[name].defaultJobOptions,
      });
      q.on('error', (err) => this.logger.error(`Queue ${name} error: ${err.message}`));
      this.queues.set(name, q);
    }
    return q;
  }

  async enqueue(queue: QueueName, name: string, data: object, opts: JobsOptions = {}): Promise<string> {
    const job = await this.getQueue(queue).add(name, data, opts);
    return job.id ?? '';
  }

  async enqueueBulk(queue: QueueName, jobs: { name: string; data: object; opts?: JobsOptions }[]): Promise<string[]> {
    if (!jobs.length) return [];
    const added = await this.getQueue(queue).addBulk(jobs);
    return added.map((j) => j.id ?? '');
  }

  async upsertScheduler(
    queue: QueueName,
    schedulerId: string,
    repeat: { pattern?: string; every?: number; tz?: string },
    name: string,
    data: object = {},
  ): Promise<void> {
    await this.getQueue(queue).upsertJobScheduler(schedulerId, repeat, { name, data });
  }

  async removeScheduler(queue: QueueName, schedulerId: string): Promise<void> {
    await this.getQueue(queue).removeJobScheduler(schedulerId);
  }

  async counts(queue: QueueName): Promise<Record<string, number>> {
    return this.getQueue(queue).getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed');
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([...this.queues.values()].map((q) => q.close()));
  }
}
