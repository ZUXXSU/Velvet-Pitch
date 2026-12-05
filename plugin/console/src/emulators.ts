import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Action, ConsoleConfig, EmulatorDef, Preset } from './config.ts';

export interface CallResult {
  id: string;
  ok: boolean;
  status: number;
  ms: number;
  body?: unknown;
  error?: string;
  skipped?: boolean;
}

export interface HealthResult extends CallResult {
  label: string;
  group: string;
  inspectorUrl: string;
}

export interface SnapshotFile {
  name: string;
  at: string;
  services: Record<string, unknown>;
  errors: Record<string, string>;
}

function urlFor(def: EmulatorDef, action: Action): string {
  return `${def.adminUrl}${action.path}`;
}

async function parse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text.length > 2000 ? `${text.slice(0, 2000)}…` : text;
  }
}

export class Emulators {
  private readonly cfg: ConsoleConfig;

  constructor(cfg: ConsoleConfig) {
    this.cfg = cfg;
  }

  list(): EmulatorDef[] {
    return this.cfg.emulators;
  }

  get(id: string): EmulatorDef | undefined {
    return this.cfg.emulators.find((d) => d.id === id);
  }

  publicView(def: EmulatorDef): Record<string, unknown> {
    return {
      id: def.id,
      label: def.label,
      group: def.group,
      description: def.description,
      services: def.services,
      publicUrl: def.publicUrl,
      inspectorUrl: def.inspectorUrl,
      embeddable: def.embeddable,
      can: {
        reset: Boolean(def.reset),
        snapshot: Boolean(def.snapshot && def.restore),
        scenarios: Boolean(def.scenarios && def.scenarioSet),
        clock: Boolean(def.clock),
      },
    };
  }

  async call(def: EmulatorDef, action: Action | undefined, body?: unknown, query?: Record<string, string>): Promise<CallResult> {
    if (!action) return { id: def.id, ok: false, status: 0, ms: 0, skipped: true, error: 'not supported' };
    const started = performance.now();
    let url = urlFor(def, action);
    if (query && Object.keys(query).length) {
      const qs = new URLSearchParams(query).toString();
      url += url.includes('?') ? `&${qs}` : `?${qs}`;
    }
    try {
      const res = await fetch(url, {
        method: action.method,
        headers: body === undefined ? { accept: 'application/json' } : { accept: 'application/json', 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.cfg.requestTimeoutMs),
      });
      const parsed = await parse(res);
      return { id: def.id, ok: res.ok, status: res.status, ms: Math.round(performance.now() - started), body: parsed };
    } catch (err) {
      const e = err as Error & { cause?: { code?: string; message?: string } };
      return { id: def.id, ok: false, status: 0, ms: Math.round(performance.now() - started), error: e.cause?.code ?? e.cause?.message ?? e.message };
    }
  }

  private async fan<T>(defs: EmulatorDef[], fn: (d: EmulatorDef) => Promise<T>): Promise<T[]> {
    return Promise.all(defs.map(fn));
  }

  async health(): Promise<HealthResult[]> {
    return this.fan(this.cfg.emulators, async (d) => ({
      ...(await this.call(d, d.health)),
      label: d.label,
      group: d.group,
      inspectorUrl: d.inspectorUrl,
    }));
  }

  async resetAll(only?: string[]): Promise<CallResult[]> {
    const defs = this.cfg.emulators.filter((d) => d.reset && (!only || only.includes(d.id)));
    return this.fan(defs, (d) => this.call(d, d.reset));
  }

  async clockAll(body: unknown): Promise<CallResult[]> {
    const defs = this.cfg.emulators.filter((d) => d.clock);
    return this.fan(defs, (d) => this.call(d, d.clock, body));
  }

  async clearScenarios(): Promise<CallResult[]> {
    const defs = this.cfg.emulators.filter((d) => d.scenarioClear);
    return this.fan(defs, (d) => this.call(d, d.scenarioClear));
  }

  async applyPreset(preset: Preset): Promise<{ cleared: CallResult[]; applied: CallResult[] }> {
    const cleared = preset.clearFirst === false ? [] : await this.clearScenarios();
    const byEmulator = new Map<string, Preset['steps'][number]['scenario'][]>();
    for (const step of preset.steps) {
      const arr = byEmulator.get(step.emulator) ?? [];
      arr.push(step.scenario);
      byEmulator.set(step.emulator, arr);
    }
    const applied: CallResult[] = [];
    for (const [id, scenarios] of byEmulator) {
      const def = this.get(id);
      if (!def) {
        applied.push({ id, ok: false, status: 0, ms: 0, error: 'unknown emulator' });
        continue;
      }
      applied.push(await this.call(def, def.scenarioSet, { scenarios }));
    }
    return { cleared, applied };
  }

  private snapDir(): string {
    return join(this.cfg.dataDir, 'snapshots');
  }

  private snapPath(name: string): string {
    return join(this.snapDir(), `${safeName(name)}.json`);
  }

  async snapshot(name: string): Promise<SnapshotFile> {
    const defs = this.cfg.emulators.filter((d) => d.snapshot && d.restore);
    const results = await this.fan(defs, (d) => this.call(d, d.snapshot));
    const file: SnapshotFile = { name: safeName(name), at: new Date().toISOString(), services: {}, errors: {} };
    for (const r of results) {
      if (r.ok) file.services[r.id] = r.body;
      else file.errors[r.id] = r.error ?? `HTTP ${r.status}`;
    }
    await mkdir(this.snapDir(), { recursive: true });
    await writeFile(this.snapPath(name), JSON.stringify(file, null, 2));
    return file;
  }

  async listSnapshots(): Promise<Array<{ name: string; at: string; services: string[]; errors: string[] }>> {
    let names: string[] = [];
    try {
      names = (await readdir(this.snapDir())).filter((f) => f.endsWith('.json'));
    } catch {
      return [];
    }
    const out: Array<{ name: string; at: string; services: string[]; errors: string[] }> = [];
    for (const f of names) {
      try {
        const s = JSON.parse(await readFile(join(this.snapDir(), f), 'utf8')) as SnapshotFile;
        out.push({ name: s.name, at: s.at, services: Object.keys(s.services ?? {}), errors: Object.keys(s.errors ?? {}) });
      } catch {
        continue;
      }
    }
    return out.sort((a, b) => b.at.localeCompare(a.at));
  }

  async readSnapshot(name: string): Promise<SnapshotFile | undefined> {
    try {
      return JSON.parse(await readFile(this.snapPath(name), 'utf8')) as SnapshotFile;
    } catch {
      return undefined;
    }
  }

  async saveSnapshot(file: SnapshotFile): Promise<SnapshotFile> {
    const clean: SnapshotFile = { name: safeName(file.name), at: file.at ?? new Date().toISOString(), services: file.services ?? {}, errors: file.errors ?? {} };
    await mkdir(this.snapDir(), { recursive: true });
    await writeFile(this.snapPath(clean.name), JSON.stringify(clean, null, 2));
    return clean;
  }

  async deleteSnapshot(name: string): Promise<boolean> {
    try {
      await rm(this.snapPath(name));
      return true;
    } catch {
      return false;
    }
  }

  async restore(file: SnapshotFile): Promise<CallResult[]> {
    const tasks: Promise<CallResult>[] = [];
    for (const [id, body] of Object.entries(file.services ?? {})) {
      const def = this.get(id);
      if (!def || !def.restore) {
        tasks.push(Promise.resolve({ id, ok: false, status: 0, ms: 0, skipped: true, error: 'emulator not available' }));
        continue;
      }
      tasks.push(this.call(def, def.restore, body));
    }
    return Promise.all(tasks);
  }
}

export function safeName(name: string): string {
  const s = String(name ?? '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return s.slice(0, 80) || `snapshot-${Date.now()}`;
}
