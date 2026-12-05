import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(private readonly redis: RedisService) {}

  private k(key: string): string {
    return this.redis.key('cache', key);
  }

  async get<T>(key: string): Promise<T | undefined> {
    try {
      const raw = await this.redis.client.get(this.k(key));
      return raw === null ? undefined : (JSON.parse(raw, reviveBigInt) as T);
    } catch (err) {
      this.logger.warn(`cache get failed for ${key}: ${(err as Error).message}`);
      return undefined;
    }
  }

  async set(key: string, value: unknown, ttlSec: number): Promise<void> {
    try {
      await this.redis.client.set(this.k(key), JSON.stringify(value, replaceBigInt), 'EX', Math.max(1, Math.floor(ttlSec)));
    } catch (err) {
      this.logger.warn(`cache set failed for ${key}: ${(err as Error).message}`);
    }
  }

  async del(...keys: string[]): Promise<void> {
    if (!keys.length) return;
    try {
      await Promise.all(keys.map((key) => this.redis.client.del(this.k(key))));
    } catch (err) {
      this.logger.warn(`cache del failed: ${(err as Error).message}`);
    }
  }

  async wrap<T>(key: string, ttlSec: number, loader: () => Promise<T>): Promise<T> {
    const hit = await this.get<T>(key);
    if (hit !== undefined) return hit;
    const existing = this.inflight.get(key) as Promise<T> | undefined;
    if (existing) return existing;
    const p = (async () => {
      const value = await loader();
      await this.set(key, value, ttlSec);
      return value;
    })().finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  async bumpVersion(namespace: string): Promise<number> {
    return this.redis.client.incr(this.k(`ver:${namespace}`));
  }

  async version(namespace: string): Promise<number> {
    const raw = await this.redis.client.get(this.k(`ver:${namespace}`));
    return raw ? Number(raw) : 0;
  }
}

function replaceBigInt(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? { __bigint: value.toString() } : value;
}

function reviveBigInt(_key: string, value: unknown): unknown {
  if (value && typeof value === 'object' && '__bigint' in (value as Record<string, unknown>)) {
    return BigInt((value as { __bigint: string }).__bigint);
  }
  return value;
}
