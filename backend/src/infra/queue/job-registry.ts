import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import type { QueueName } from './queues.js';

export const EXTERNAL_CRON_JOBS: ReadonlySet<string> = new Set([
  'metrics-poll',
  'token-refresh',
  'trust-nightly',
  'hashtag-refresh',
  'credit-reset',
  'payout-cycle',
  'retention-sweep',
]);

export type JobHandler<T = any> = (data: T, job: Job<T>) => Promise<unknown>;

export interface SchedulerDefinition {
  queue: QueueName;
  id: string;
  name: string;
  data?: Record<string, unknown>;
  pattern?: string;
  every?: number;
  tz?: string;
}

@Injectable()
export class JobRegistry {
  private readonly logger = new Logger(JobRegistry.name);
  private readonly handlers = new Map<QueueName, Map<string, JobHandler>>();
  private readonly schedulers = new Map<string, SchedulerDefinition>();

  register<T = any>(queue: QueueName, name: string, handler: JobHandler<T>): void {
    let byName = this.handlers.get(queue);
    if (!byName) {
      byName = new Map();
      this.handlers.set(queue, byName);
    }
    if (byName.has(name)) this.logger.warn(`Overriding job handler ${queue}:${name}`);
    byName.set(name, handler as JobHandler);
  }

  registerScheduler(def: SchedulerDefinition): void {
    if (!def.pattern && !def.every) throw new Error(`Scheduler ${def.id} needs pattern or every`);
    this.schedulers.set(`${def.queue}:${def.id}`, { tz: 'Asia/Kolkata', ...def });
  }

  resolve(queue: QueueName, name: string): JobHandler | undefined {
    const byName = this.handlers.get(queue);
    return byName?.get(name) ?? byName?.get('*');
  }

  queues(): QueueName[] {
    return [...this.handlers.keys()];
  }

  handlerNames(queue: QueueName): string[] {
    return [...(this.handlers.get(queue)?.keys() ?? [])];
  }

  allSchedulers(): SchedulerDefinition[] {
    return [...this.schedulers.values()];
  }
}
