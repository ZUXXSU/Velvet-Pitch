import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sleep } from '../exec.js';
import { spinner } from '../ui.js';

export async function withSecretFile<T>(value: string, fn: (path: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'velvet-secret-'));
  const file = join(dir, 'value');
  try {
    await writeFile(file, value, { encoding: 'utf8', mode: 0o600 });
    return await fn(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export interface PollOptions {
  what: string;
  timeoutMs: number;
  intervalMs?: number;
}

export async function poll(
  check: () => Promise<{ state: 'done' | 'failed' | 'pending'; status: string }>,
  opts: PollOptions,
): Promise<void> {
  const s = spinner();
  s.start(`${opts.what}...`);
  const deadline = Date.now() + opts.timeoutMs;
  let last = '';
  try {
    for (;;) {
      const r = await check();
      last = r.status;
      if (r.state === 'done') {
        s.stop(`${opts.what}: ${r.status}`);
        return;
      }
      if (r.state === 'failed') {
        s.stop(`${opts.what}: ${r.status}`);
        throw new Error(`${opts.what} failed: ${r.status}`);
      }
      if (Date.now() > deadline) {
        s.stop(`${opts.what}: timed out (${last})`);
        throw new Error(`${opts.what} timed out after ${Math.round(opts.timeoutMs / 60000)} min (last status: ${last}).`);
      }
      s.message(`${opts.what}: ${r.status}`);
      await sleep(opts.intervalMs ?? 10_000);
    }
  } catch (err) {
    if (!(err instanceof Error && err.message.startsWith(opts.what))) s.stop(`${opts.what}: error`);
    throw err;
  }
}

export function registryHost(registry: string): string {
  const host = registry.split('/')[0];
  if (!host) throw new Error(`Invalid image_registry output: "${registry}"`);
  return host;
}
