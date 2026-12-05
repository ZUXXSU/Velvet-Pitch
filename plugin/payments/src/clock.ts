import { bus } from './events.js';
import type { JobRow, Store } from './store.js';
import { rid, type Json } from './util.js';

export class Clock {
  private offset = 0;
  private store: Store | null = null;

  attach(store: Store): void {
    this.store = store;
    this.offset = store.kvGet<number>('clock.offset') ?? 0;
  }

  now(): number {
    return Date.now() + this.offset;
  }

  offsetMs(): number {
    return this.offset;
  }

  advance(ms: number): number {
    if (!Number.isFinite(ms) || ms <= 0) return this.now();
    this.offset += Math.round(ms);
    this.store?.kvSet('clock.offset', this.offset);
    bus.emit('clock', { now: this.now(), offset: this.offset });
    return this.now();
  }

  reset(): void {
    this.offset = 0;
    this.store?.kvSet('clock.offset', 0);
    bus.emit('clock', { now: this.now(), offset: 0 });
  }
}

export type JobHandler = (data: Json, job: JobRow) => void | Promise<void>;

export class Jobs {
  private handlers = new Map<string, JobHandler>();
  private running = false;

  constructor(
    private readonly store: Store,
    private readonly clock: Clock,
    private readonly log: (msg: string, err?: unknown) => void,
  ) {}

  register(kind: string, handler: JobHandler): void {
    this.handlers.set(kind, handler);
  }

  schedule(kind: string, delayMs: number, data: Json): string {
    const id = rid('job', 16);
    const now = this.clock.now();
    this.store.putJob({ id, kind, dueAt: now + Math.max(0, Math.round(delayMs)), data, createdAt: now });
    return id;
  }

  cancelWhere(pred: (job: JobRow) => boolean): number {
    let n = 0;
    for (const j of this.store.listJobs()) {
      if (pred(j)) {
        this.store.deleteJob(j.id);
        n++;
      }
    }
    return n;
  }

  list(): JobRow[] {
    return this.store.listJobs();
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (let guard = 0; guard < 1000; guard++) {
        const due = this.store.dueJobs(this.clock.now());
        if (due.length === 0) break;
        for (const job of due) {
          this.store.deleteJob(job.id);
          const h = this.handlers.get(job.kind);
          if (!h) {
            this.log(`no handler for job kind ${job.kind}`);
            continue;
          }
          try {
            await h(job.data, job);
          } catch (err) {
            this.log(`job ${job.kind} failed`, err);
          }
        }
      }
    } finally {
      this.running = false;
    }
  }
}
