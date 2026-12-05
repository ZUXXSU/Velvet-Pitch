import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import { Worker, type Job } from 'bullmq';
import { AppModule } from './app.module.js';
import { ConfigService } from './config/config.service.js';
import { EXTERNAL_CRON_JOBS, JobRegistry, type SchedulerDefinition } from './infra/queue/job-registry.js';
import { QueueService } from './infra/queue/queue.service.js';
import { QUEUE_SETTINGS, type QueueName } from './infra/queue/queues.js';
import { RedisService } from './infra/redis/redis.service.js';
import { JobsService } from './modules/core/jobs/jobs.service.js';

const log = new Logger('Worker');

interface TrackedData {
  jobId?: string;
}

function trackedId(job: Job): string | null {
  const data = job.data as TrackedData | undefined;
  return data && typeof data.jobId === 'string' && /^[0-9a-f-]{36}$/i.test(data.jobId) ? data.jobId : null;
}

async function runOnce(registry: JobRegistry, jobName: string): Promise<number> {
  const schedulers = registry.allSchedulers();
  const def: SchedulerDefinition | undefined =
    schedulers.find((s) => s.id === jobName) ?? schedulers.find((s) => `${s.queue}:${s.id}` === jobName) ?? schedulers.find((s) => s.name === jobName);
  if (!def) {
    log.error(`JOB_NAME=${jobName} does not match any registered scheduler (${schedulers.map((s) => s.id).join(', ')})`);
    return 1;
  }
  const handler = registry.resolve(def.queue, def.name);
  if (!handler) {
    log.error(`No handler for ${def.queue}:${def.name}`);
    return 1;
  }
  const started = Date.now();
  try {
    const fake = { id: `oneshot-${Date.now()}`, name: def.name, data: def.data ?? {}, attemptsMade: 0, queueName: def.queue } as unknown as Job;
    const result = await handler(def.data ?? {}, fake);
    log.log(`Job ${def.queue}:${def.name} finished in ${Date.now() - started} ms ${JSON.stringify(result ?? {}).slice(0, 500)}`);
    return 0;
  } catch (err) {
    log.error(`Job ${def.queue}:${def.name} failed: ${(err as Error).message}`, (err as Error).stack);
    return 1;
  }
}

async function bootstrap(): Promise<void> {
  const config = ConfigService.fromEnv();
  const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoLogger));
  app.flushLogs();
  app.enableShutdownHooks();
  await app.init();

  const registry = app.get(JobRegistry);
  const jobName = config.get('JOB_NAME');
  if (jobName) {
    const code = await runOnce(registry, jobName);
    await app.close();
    process.exit(code);
  }

  const queues = app.get(QueueService);
  const redis = app.get(RedisService);
  const jobs = app.get(JobsService);
  const workers: Worker[] = [];

  for (const queue of registry.queues()) {
    const settings = QUEUE_SETTINGS[queue as QueueName];
    const worker = new Worker(
      queue,
      async (job: Job) => {
        const handler = registry.resolve(queue, job.name);
        if (!handler) throw new Error(`No handler registered for ${queue}:${job.name}`);
        const tracked = trackedId(job);
        if (tracked) await jobs.markRunning(tracked).catch(() => undefined);
        const result = await handler(job.data, job);
        if (tracked && result && typeof result === 'object' && 'resultKey' in result && !(await jobs.isFinished(tracked))) {
          const r = result as { resultKey: string | null; meta?: Record<string, unknown> };
          await jobs.complete(tracked, r.resultKey, r.meta);
        }
        return result ?? null;
      },
      {
        connection: redis.createBullConnection() as never,
        prefix: queues.prefix,
        concurrency: settings.concurrency,
        limiter: settings.limiter,
        autorun: true,
      },
    );
    worker.on('failed', (job, err) => {
      if (!job) return;
      const attempts = job.opts.attempts ?? 1;
      log.warn(`${queue}:${job.name} #${job.id} failed (attempt ${job.attemptsMade}/${attempts}): ${err.message}`);
      const tracked = trackedId(job);
      if (tracked && job.attemptsMade >= attempts) jobs.fail(tracked, err).catch(() => undefined);
    });
    worker.on('error', (err) => log.error(`Worker ${queue} error: ${err.message}`));
    workers.push(worker);
    log.log(`Processing queue "${queue}" (${registry.handlerNames(queue).join(', ')}) concurrency=${settings.concurrency}`);
  }

  const external = config.get('SCHEDULER_MODE') === 'external';
  let active = 0;
  for (const def of registry.allSchedulers()) {
    try {
      if (external && EXTERNAL_CRON_JOBS.has(def.name)) {
        await queues.removeScheduler(def.queue, def.id);
        continue;
      }
      await queues.upsertScheduler(def.queue, def.id, { pattern: def.pattern, every: def.every, tz: def.tz }, def.name, def.data ?? {});
      active += 1;
    } catch (err) {
      log.error(`Failed to sync scheduler ${def.queue}:${def.id}: ${(err as Error).message}`);
    }
  }
  log.log(`Worker started: ${workers.length} queue(s), ${active} scheduler(s), mode=${external ? 'external' : 'internal'}`);

  const stop = async (signal: string) => {
    log.log(`Received ${signal}, draining workers`);
    await Promise.allSettled(workers.map((w) => w.close()));
    await app.close();
    process.exit(0);
  };
  process.once('SIGTERM', () => void stop('SIGTERM'));
  process.once('SIGINT', () => void stop('SIGINT'));
}

bootstrap().catch((err: unknown) => {
  console.error('Fatal worker bootstrap error', err);
  process.exit(1);
});
