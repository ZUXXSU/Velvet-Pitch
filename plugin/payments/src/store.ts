import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { bus } from './events.js';
import type { Json } from './util.js';

export interface EntityRow {
  type: string;
  id: string;
  provider: string;
  parentId?: string;
  data: Json;
  createdAt: number;
  updatedAt: number;
}

export interface RequestLog {
  id: string;
  ts: number;
  virtualTs: number;
  host: string;
  group: string;
  provider: string;
  method: string;
  url: string;
  path: string;
  status: number;
  latencyMs: number;
  credential?: string;
  requestHeaders: Record<string, string>;
  requestBody?: string;
  responseBody?: string;
  scenario?: string;
}

export interface WebhookAttempt {
  at: number;
  virtualAt: number;
  status: number;
  latencyMs: number;
  response?: string;
  error?: string;
  attempt: number;
}

export type WebhookStatus = 'pending' | 'delivering' | 'delivered' | 'failed' | 'dropped';

export interface WebhookRow {
  id: string;
  channel: string;
  url: string;
  event: string;
  eventId: string;
  body: string;
  contentType: string;
  headers: Record<string, string>;
  dueAt: number;
  attempts: number;
  status: WebhookStatus;
  history: WebhookAttempt[];
  faults: string[];
  entityType?: string;
  entityId?: string;
  createdAt: number;
  deliveredAt?: number;
  lastStatus?: number;
  lastError?: string;
  sourceId?: string;
}

export interface JobRow {
  id: string;
  kind: string;
  dueAt: number;
  data: Json;
  createdAt: number;
}

export interface Snapshot {
  entities: EntityRow[];
  kv: Array<[string, unknown]>;
  requests: RequestLog[];
  webhooks: WebhookRow[];
  jobs: JobRow[];
}

export interface Persistence {
  load(): Snapshot;
  putEntity(row: EntityRow): void;
  deleteEntity(type: string, id: string): void;
  putKv(key: string, value: unknown): void;
  putRequest(row: RequestLog): void;
  deleteRequest(id: string): void;
  putWebhook(row: WebhookRow): void;
  putJob(row: JobRow): void;
  deleteJob(id: string): void;
  clear(): void;
}

export class Store {
  private entities = new Map<string, EntityRow>();
  private kv = new Map<string, unknown>();
  private requests: RequestLog[] = [];
  private webhooks = new Map<string, WebhookRow>();
  private jobs = new Map<string, JobRow>();

  constructor(
    private readonly persistence: Persistence | null,
    private readonly requestLogMax: number,
    private readonly clockNow: () => number,
  ) {
    if (persistence) {
      const snap = persistence.load();
      for (const e of snap.entities) this.entities.set(key(e.type, e.id), e);
      for (const [k, v] of snap.kv) this.kv.set(k, v);
      this.requests = snap.requests.sort((a, b) => a.ts - b.ts);
      for (const w of snap.webhooks) this.webhooks.set(w.id, w.status === 'delivering' ? { ...w, status: 'pending' } : w);
      for (const j of snap.jobs) this.jobs.set(j.id, j);
    }
  }

  get driver(): string {
    return this.persistence ? 'sqlite' : 'memory';
  }

  isEmpty(): boolean {
    return this.entities.size === 0 && this.kv.size === 0;
  }

  get<T extends Json = Json>(type: string, id: string): T | undefined {
    return this.entities.get(key(type, id))?.data as T | undefined;
  }

  row(type: string, id: string): EntityRow | undefined {
    return this.entities.get(key(type, id));
  }

  put<T extends Json>(type: string, id: string, data: T, meta: { provider: string; parentId?: string }): T {
    const now = this.clockNow();
    const existing = this.entities.get(key(type, id));
    const row: EntityRow = {
      type,
      id,
      provider: meta.provider,
      parentId: meta.parentId ?? existing?.parentId,
      data,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.entities.set(key(type, id), row);
    this.persistence?.putEntity(row);
    bus.emit('entity', { type, id, provider: meta.provider, created: !existing });
    return data;
  }

  delete(type: string, id: string): boolean {
    const ok = this.entities.delete(key(type, id));
    if (ok) {
      this.persistence?.deleteEntity(type, id);
      bus.emit('entity', { type, id, deleted: true });
    }
    return ok;
  }

  list<T extends Json = Json>(type: string, pred?: (d: T, row: EntityRow) => boolean): T[] {
    return this.rows(type, pred as ((d: Json, row: EntityRow) => boolean) | undefined).map((r) => r.data as T);
  }

  rows(type?: string, pred?: (d: Json, row: EntityRow) => boolean): EntityRow[] {
    const out: EntityRow[] = [];
    for (const r of this.entities.values()) {
      if (type && r.type !== type) continue;
      if (pred && !pred(r.data, r)) continue;
      out.push(r);
    }
    return out.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
  }

  find<T extends Json = Json>(type: string, pred: (d: T) => boolean): T | undefined {
    for (const r of this.entities.values()) if (r.type === type && pred(r.data as T)) return r.data as T;
    return undefined;
  }

  types(): Array<{ type: string; count: number }> {
    const counts = new Map<string, number>();
    for (const r of this.entities.values()) counts.set(r.type, (counts.get(r.type) ?? 0) + 1);
    return [...counts.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => a.type.localeCompare(b.type));
  }

  kvGet<T>(k: string): T | undefined {
    return this.kv.get(k) as T | undefined;
  }

  kvSet(k: string, v: unknown): void {
    this.kv.set(k, v);
    this.persistence?.putKv(k, v);
  }

  addRequest(r: RequestLog): void {
    this.requests.push(r);
    this.persistence?.putRequest(r);
    while (this.requests.length > this.requestLogMax) {
      const old = this.requests.shift();
      if (old) this.persistence?.deleteRequest(old.id);
    }
    bus.emit('request', r);
  }

  listRequests(filter: { provider?: string; since?: number; limit?: number; status?: number }): RequestLog[] {
    const limit = Math.min(Math.max(filter.limit ?? 200, 1), this.requestLogMax);
    const out: RequestLog[] = [];
    for (let i = this.requests.length - 1; i >= 0 && out.length < limit; i--) {
      const r = this.requests[i];
      if (filter.provider && r.provider !== filter.provider) continue;
      if (filter.since !== undefined && r.ts < filter.since) continue;
      if (filter.status !== undefined && r.status !== filter.status) continue;
      out.push(r);
    }
    return out;
  }

  getRequest(id: string): RequestLog | undefined {
    return this.requests.find((r) => r.id === id);
  }

  putWebhook(w: WebhookRow): WebhookRow {
    this.webhooks.set(w.id, w);
    this.persistence?.putWebhook(w);
    bus.emit('webhook', { id: w.id, channel: w.channel, event: w.event, status: w.status, attempts: w.attempts });
    return w;
  }

  getWebhook(id: string): WebhookRow | undefined {
    return this.webhooks.get(id);
  }

  listWebhooks(filter: { channel?: string; status?: string; entityId?: string; limit?: number } = {}): WebhookRow[] {
    const out = [...this.webhooks.values()].filter(
      (w) =>
        (!filter.channel || w.channel === filter.channel) &&
        (!filter.status || w.status === filter.status) &&
        (!filter.entityId || w.entityId === filter.entityId),
    );
    out.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
    return out.slice(0, Math.min(Math.max(filter.limit ?? 500, 1), 5000));
  }

  dueWebhooks(now: number): WebhookRow[] {
    return [...this.webhooks.values()].filter((w) => w.status === 'pending' && w.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt || a.createdAt - b.createdAt);
  }

  putJob(j: JobRow): void {
    this.jobs.set(j.id, j);
    this.persistence?.putJob(j);
  }

  deleteJob(id: string): void {
    if (this.jobs.delete(id)) this.persistence?.deleteJob(id);
  }

  dueJobs(now: number): JobRow[] {
    return [...this.jobs.values()].filter((j) => j.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt || a.createdAt - b.createdAt);
  }

  listJobs(): JobRow[] {
    return [...this.jobs.values()].sort((a, b) => a.dueAt - b.dueAt);
  }

  snapshot(): Snapshot {
    return {
      entities: [...this.entities.values()],
      kv: [...this.kv.entries()],
      requests: [...this.requests],
      webhooks: [...this.webhooks.values()],
      jobs: [...this.jobs.values()],
    };
  }

  restoreSnapshot(snap: Partial<Snapshot>): void {
    this.entities.clear();
    this.kv.clear();
    this.requests = [];
    this.webhooks.clear();
    this.jobs.clear();
    this.persistence?.clear();
    for (const e of snap.entities ?? []) {
      this.entities.set(key(e.type, e.id), e);
      this.persistence?.putEntity(e);
    }
    for (const [k, v] of snap.kv ?? []) this.kvSet(k, v);
    for (const r of snap.requests ?? []) this.addRequest(r);
    for (const w of snap.webhooks ?? []) {
      this.webhooks.set(w.id, w);
      this.persistence?.putWebhook(w);
    }
    for (const j of snap.jobs ?? []) {
      this.jobs.set(j.id, j);
      this.persistence?.putJob(j);
    }
    bus.emit('reset', {});
  }

  reset(): void {
    this.entities.clear();
    this.kv.clear();
    this.requests = [];
    this.webhooks.clear();
    this.jobs.clear();
    this.persistence?.clear();
    bus.emit('reset', {});
  }
}

function key(type: string, id: string): string {
  return `${type}\u0000${id}`;
}

interface SqliteStatement {
  run(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

export async function createSqlitePersistence(path: string): Promise<Persistence> {
  mkdirSync(dirname(path), { recursive: true });
  const mod = (await import('node:sqlite')) as unknown as { DatabaseSync: new (p: string) => SqliteDatabase };
  const db = new mod.DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = NORMAL');
  db.exec(
    'CREATE TABLE IF NOT EXISTS entities (type TEXT NOT NULL, id TEXT NOT NULL, provider TEXT NOT NULL, parent_id TEXT, data TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (type, id))',
  );
  db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, data TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS webhook_outbox (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, data TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, due_at INTEGER NOT NULL, data TEXT NOT NULL)');
  const upEntity = db.prepare(
    'INSERT INTO entities (type, id, provider, parent_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(type, id) DO UPDATE SET provider = excluded.provider, parent_id = excluded.parent_id, data = excluded.data, updated_at = excluded.updated_at',
  );
  const delEntity = db.prepare('DELETE FROM entities WHERE type = ? AND id = ?');
  const upKv = db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const upReq = db.prepare('INSERT OR REPLACE INTO requests (id, ts, data) VALUES (?, ?, ?)');
  const delReq = db.prepare('DELETE FROM requests WHERE id = ?');
  const upWh = db.prepare('INSERT OR REPLACE INTO webhook_outbox (id, created_at, data) VALUES (?, ?, ?)');
  const upJob = db.prepare('INSERT OR REPLACE INTO jobs (id, due_at, data) VALUES (?, ?, ?)');
  const delJob = db.prepare('DELETE FROM jobs WHERE id = ?');
  return {
    load(): Snapshot {
      const entities = (db.prepare('SELECT type, id, provider, parent_id, data, created_at, updated_at FROM entities').all() as Array<Record<string, unknown>>).map(
        (r) => ({
          type: String(r.type),
          id: String(r.id),
          provider: String(r.provider),
          parentId: r.parent_id === null || r.parent_id === undefined ? undefined : String(r.parent_id),
          data: JSON.parse(String(r.data)) as Json,
          createdAt: Number(r.created_at),
          updatedAt: Number(r.updated_at),
        }),
      );
      const kv = (db.prepare('SELECT key, value FROM kv').all() as Array<Record<string, unknown>>).map(
        (r) => [String(r.key), JSON.parse(String(r.value))] as [string, unknown],
      );
      const requests = (db.prepare('SELECT data FROM requests ORDER BY ts ASC').all() as Array<Record<string, unknown>>).map(
        (r) => JSON.parse(String(r.data)) as RequestLog,
      );
      const webhooks = (db.prepare('SELECT data FROM webhook_outbox').all() as Array<Record<string, unknown>>).map(
        (r) => JSON.parse(String(r.data)) as WebhookRow,
      );
      const jobs = (db.prepare('SELECT data FROM jobs').all() as Array<Record<string, unknown>>).map((r) => JSON.parse(String(r.data)) as JobRow);
      return { entities, kv, requests, webhooks, jobs };
    },
    putEntity(row) {
      upEntity.run(row.type, row.id, row.provider, row.parentId ?? null, JSON.stringify(row.data), row.createdAt, row.updatedAt);
    },
    deleteEntity(type, id) {
      delEntity.run(type, id);
    },
    putKv(k, v) {
      upKv.run(k, JSON.stringify(v ?? null));
    },
    putRequest(r) {
      upReq.run(r.id, r.ts, JSON.stringify(r));
    },
    deleteRequest(id) {
      delReq.run(id);
    },
    putWebhook(w) {
      upWh.run(w.id, w.createdAt, JSON.stringify(w));
    },
    putJob(j) {
      upJob.run(j.id, j.dueAt, JSON.stringify(j));
    },
    deleteJob(id) {
      delJob.run(id);
    },
    clear() {
      db.exec('DELETE FROM entities; DELETE FROM kv; DELETE FROM requests; DELETE FROM webhook_outbox; DELETE FROM jobs;');
    },
  };
}
