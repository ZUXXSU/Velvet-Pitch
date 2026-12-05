import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, request as httpRequest, type IncomingHttpHeaders } from 'node:http';
import { createServer as createNet } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

export const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function freePort(): Promise<number> {
  return new Promise((ok, fail) => {
    const s = createNet();
    s.once('error', fail);
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => ok(port));
    });
  });
}

export async function freePorts(n: number): Promise<number[]> {
  const out: number[] = [];
  while (out.length < n) {
    const p = await freePort();
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

export async function freePortRange(n: number): Promise<number> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const base = 20000 + Math.floor(Math.random() * 30000);
    const checks = await Promise.all(
      Array.from({ length: n }, (_, i) => new Promise<boolean>((ok) => {
        const s = createNet();
        s.once('error', () => ok(false));
        s.listen(base + i, '127.0.0.1', () => s.close(() => ok(true)));
      })),
    );
    if (checks.every(Boolean)) return base;
  }
  throw new Error('no free port range');
}

export interface Service {
  proc: ChildProcess;
  logs: () => string;
  stop: () => Promise<void>;
  exit: Promise<number | null>;
}

export interface SpawnOpts {
  cwd: string;
  args: string[];
  env: Record<string, string>;
}

export function spawnNode(opts: SpawnOpts): Service {
  const proc = spawn(process.execPath, opts.args, {
    cwd: resolve(pluginRoot, opts.cwd),
    env: { ...process.env, NODE_NO_WARNINGS: '1', ...opts.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  proc.stdout?.on('data', (d) => (buf += String(d)));
  proc.stderr?.on('data', (d) => (buf += String(d)));
  const exit = new Promise<number | null>((ok) => proc.once('exit', (code) => ok(code)));
  return {
    proc,
    logs: () => buf,
    exit,
    stop: async () => {
      if (proc.exitCode === null && !proc.killed) proc.kill('SIGTERM');
      await Promise.race([exit, sleep(3000).then(() => proc.kill('SIGKILL'))]);
      await exit;
    },
  };
}

export async function waitFor(url: string, ms = 15000): Promise<void> {
  const end = Date.now() + ms;
  let last = '';
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
      last = String(r.status);
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
    await sleep(100);
  }
  throw new Error(`timeout waiting for ${url}: ${last}`);
}

export interface Captured {
  url: string;
  method: string;
  headers: IncomingHttpHeaders;
  body: string;
}

export interface Sink {
  port: number;
  base: string;
  hits: Captured[];
  status: { code: number };
  waitFor: (pred: (c: Captured) => boolean, ms?: number) => Promise<Captured>;
  close: () => Promise<void>;
}

export async function startSink(): Promise<Sink> {
  const hits: Captured[] = [];
  const status = { code: 200 };
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      hits.push({ url: req.url ?? '', method: req.method ?? '', headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
      res.writeHead(status.code, { 'content-type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  const port = await freePort();
  await new Promise<void>((ok) => server.listen(port, '127.0.0.1', ok));
  return {
    port,
    base: `http://127.0.0.1:${port}`,
    hits,
    status,
    waitFor: async (pred, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        const hit = hits.find(pred);
        if (hit) return hit;
        await sleep(50);
      }
      throw new Error(`sink: no matching hit within ${ms}ms, got ${hits.map((h) => h.url).join(',')}`);
    },
    close: () => new Promise<void>((ok) => {
      server.closeAllConnections();
      server.close(() => ok());
    }),
  };
}

export interface Resp<T = unknown> {
  status: number;
  headers: Headers;
  text: string;
  json: T;
}

export async function http<T = any>(url: string, init: { method?: string; headers?: Record<string, string>; json?: unknown; form?: Record<string, string | string[]>; body?: string; redirect?: 'manual' | 'follow' } = {}): Promise<Resp<T>> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  let body: string | undefined = init.body;
  if (init.json !== undefined) {
    headers['content-type'] ??= 'application/json';
    body = JSON.stringify(init.json);
  } else if (init.form) {
    headers['content-type'] ??= 'application/x-www-form-urlencoded';
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(init.form)) for (const item of Array.isArray(v) ? v : [v]) sp.append(k, item);
    body = sp.toString();
  }
  const r = await fetch(url, { method: init.method ?? (body === undefined ? 'GET' : 'POST'), headers, body, redirect: init.redirect ?? 'follow' });
  const text = await r.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: r.status, headers: r.headers, text, json: json as T };
}

export function basic(user: string, pass: string): string {
  return `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
}

export async function expectRefusal(cwd: string, args: string[], env: Record<string, string>): Promise<{ code: number | null; logs: string }> {
  const svc = spawnNode({ cwd, args, env });
  const code = await Promise.race([svc.exit, sleep(8000).then(() => 'timeout' as const)]);
  if (code === 'timeout') {
    await svc.stop();
    return { code: -1, logs: svc.logs() };
  }
  return { code, logs: svc.logs() };
}

export function rawGet(port: number, path: string, host: string): Promise<{ status: number; body: string }> {
  return new Promise((ok, fail) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, headers: { host } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => ok({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', fail);
    req.end();
  });
}
