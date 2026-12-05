import type { JobsOptions } from 'bullmq';

export const QUEUE_NAMES = [
  'metrics',
  'pdf',
  'export',
  'notify',
  'payouts',
  'trust',
  'hashtags',
  'retention',
  'reconcile',
  'email',
  'credits',
] as const;

export type QueueName = (typeof QUEUE_NAMES)[number];

export function isQueueName(value: string): value is QueueName {
  return (QUEUE_NAMES as readonly string[]).includes(value);
}

export interface QueueSettings {
  concurrency: number;
  defaultJobOptions: JobsOptions;
  limiter?: { max: number; duration: number };
}

const base: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: { age: 24 * 3600, count: 5_000 },
  removeOnFail: { age: 14 * 24 * 3600 },
};

export const QUEUE_SETTINGS: Record<QueueName, QueueSettings> = {
  metrics: { concurrency: 5, defaultJobOptions: base, limiter: { max: 150, duration: 60_000 } },
  pdf: { concurrency: 2, defaultJobOptions: { ...base, attempts: 3 } },
  export: { concurrency: 2, defaultJobOptions: { ...base, attempts: 3 } },
  notify: { concurrency: 20, defaultJobOptions: { ...base, attempts: 4 } },
  payouts: { concurrency: 1, defaultJobOptions: { ...base, attempts: 8, backoff: { type: 'exponential', delay: 30_000 } } },
  trust: { concurrency: 2, defaultJobOptions: base },
  hashtags: { concurrency: 1, defaultJobOptions: base, limiter: { max: 30, duration: 60_000 } },
  retention: { concurrency: 1, defaultJobOptions: { ...base, attempts: 3 } },
  reconcile: { concurrency: 1, defaultJobOptions: base },
  email: { concurrency: 10, defaultJobOptions: { ...base, attempts: 6 } },
  credits: { concurrency: 2, defaultJobOptions: base },
};
