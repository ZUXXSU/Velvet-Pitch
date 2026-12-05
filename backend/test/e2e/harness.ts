import { execSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import path from 'node:path';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';

export interface Harness {
  app: NestFastifyApplication;
  stop: () => Promise<void>;
  inject: NestFastifyApplication['inject'];
  get<T>(token: abstract new (...args: never[]) => T): T;
}

const backendRoot = path.resolve(import.meta.dirname, '..', '..');

export async function startHarness(): Promise<Harness> {
  let pg: StartedPostgreSqlContainer | null = null;
  let redis: StartedRedisContainer | null = null;
  let databaseUrl = process.env.TEST_DATABASE_URL;
  let redisUrl = process.env.TEST_REDIS_URL;
  if (databaseUrl && new URL(databaseUrl).pathname.replace(/^\//, '') === 'velvetpitch') {
    throw new Error('TEST_DATABASE_URL must not point at the velvetpitch database; use velvet_test');
  }
  if (!databaseUrl) {
    pg = await new PostgreSqlContainer('postgres:17').withDatabase('velvet').withUsername('velvet').withPassword('velvet').start();
    databaseUrl = pg.getConnectionUri();
  }
  if (!redisUrl) {
    redis = await new RedisContainer('valkey/valkey:8').start();
    redisUrl = redis.getConnectionUrl();
  }
  const { privateKey } = generateKeyPairSync('ed25519');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    APP_ENV: 'test',
    CLOUD_PROVIDER: 'aws',
    HIDE_TEST_DATA: 'false',
    AWS_REGION: 'ap-south-1',
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID ?? 'test',
    AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY ?? 'test',
    KMS_KEY_ID: process.env.KMS_KEY_ID ?? 'alias/velvet-pii',
    DATABASE_URL: databaseUrl,
    DIRECT_DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    BLIND_INDEX_KEY: randomBytes(32).toString('base64'),
    JWT_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    LOG_LEVEL: 'warn',
    SWAGGER_ENABLED: 'false',
    OTP_PROVIDER: 'email',
    EMAIL_PROVIDER: 'smtp',
    SMTP_HOST: process.env.SMTP_HOST ?? '127.0.0.1',
  });
  execSync('pnpm exec prisma migrate deploy', { cwd: backendRoot, stdio: 'inherit', env: process.env });
  execSync('pnpm exec prisma db execute --file prisma/sql/core_guards.sql', { cwd: backendRoot, stdio: 'inherit', env: process.env });
  if (!pg) execSync('pnpm exec prisma db execute --stdin', { cwd: backendRoot, stdio: ['pipe', 'inherit', 'inherit'], env: process.env, input: "UPDATE boosts SET status = 'ended' WHERE status IN ('active', 'queued', 'scheduled');" });
  const { createApp } = await import('../../src/main.js');
  const app = await createApp();
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {
    app,
    inject: app.inject.bind(app),
    get: <T>(token: abstract new (...args: never[]) => T) => app.get(token as never) as T,
    stop: async () => {
      await app.close();
      await Promise.allSettled([pg?.stop(), redis?.stop()]);
    },
  };
}
