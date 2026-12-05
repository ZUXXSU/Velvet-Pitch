import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Cluster, Redis, type ClusterOptions, type RedisOptions } from 'ioredis';
import { ConfigService } from '../../config/config.service.js';

export type RedisClient = Redis | Cluster;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: RedisClient;
  readonly keyPrefix = 'velvet:';
  private readonly extra: RedisClient[] = [];

  constructor(private readonly config: ConfigService) {
    this.client = this.createConnection({ lazyConnect: true });
  }

  get isCluster(): boolean {
    return this.config.get('REDIS_CLUSTER');
  }

  key(...parts: (string | number)[]): string {
    return `${this.keyPrefix}${parts.join(':')}`;
  }

  createConnection(overrides: RedisOptions = {}): RedisClient {
    const url = new URL(this.config.get('REDIS_URL'));
    const tls = this.config.get('REDIS_TLS') || url.protocol === 'rediss:';
    const base: RedisOptions = {
      username: url.username ? decodeURIComponent(url.username) : undefined,
      password: url.password ? decodeURIComponent(url.password) : undefined,
      db: !this.isCluster && url.pathname.length > 1 ? Number(url.pathname.slice(1)) || 0 : undefined,
      tls: tls ? { servername: url.hostname } : undefined,
      enableReadyCheck: true,
      connectTimeout: 10_000,
      retryStrategy: (times) => Math.min(times * 200, 5_000),
      ...overrides,
    };
    const port = Number(url.port || 6379);
    let conn: RedisClient;
    if (this.isCluster) {
      const clusterOpts: ClusterOptions = {
        redisOptions: base,
        dnsLookup: (address, callback) => callback(null, address),
        slotsRefreshTimeout: 5_000,
        enableReadyCheck: true,
        lazyConnect: overrides.lazyConnect,
        maxRedirections: 16,
      };
      conn = new Cluster([{ host: url.hostname, port }], clusterOpts);
    } else {
      conn = new Redis({ host: url.hostname, port, ...base });
    }
    conn.on('error', (err: Error) => this.logger.error(`Redis error: ${err.message}`));
    if (conn !== this.client) this.extra.push(conn);
    return conn;
  }

  createBullConnection(): RedisClient {
    return this.createConnection({ maxRetriesPerRequest: null, enableReadyCheck: false });
  }

  async ping(): Promise<boolean> {
    try {
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  async incrWithTtl(key: string, ttlSec: number): Promise<number> {
    const results = await this.client.multi().incr(key).expire(key, ttlSec, 'NX').exec();
    const value = results?.[0]?.[1];
    return typeof value === 'number' ? value : Number(value ?? 0);
  }

  async setNx(key: string, value: string, ttlSec: number): Promise<boolean> {
    return (await this.client.set(key, value, 'EX', ttlSec, 'NX')) === 'OK';
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.client, ...this.extra].map((c) => c.quit()));
  }
}
