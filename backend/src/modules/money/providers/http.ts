import { ProviderError } from './provider.types.js';

export interface HttpRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string | undefined>;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  timeoutMs?: number;
  allowStatus?: number[];
}

export async function providerFetch<T = Record<string, unknown>>(provider: string, req: HttpRequest): Promise<T | null> {
  const url = new URL(req.url);
  for (const [k, v] of Object.entries(req.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { accept: 'application/json' };
  for (const [k, v] of Object.entries(req.headers ?? {})) if (v !== undefined) headers[k] = v;
  let body: string | undefined;
  if (req.body !== undefined) {
    headers['content-type'] ??= 'application/json';
    body = JSON.stringify(req.body);
  }
  let res: Response;
  try {
    res = await fetch(url, {
      method: req.method ?? (body ? 'POST' : 'GET'),
      headers,
      body,
      signal: AbortSignal.timeout(req.timeoutMs ?? 20_000),
    });
  } catch (err) {
    const name = (err as Error).name;
    throw new ProviderError(provider, name === 'TimeoutError' ? 'request timed out' : `network error: ${(err as Error).message}`, undefined, true);
  }
  const text = await res.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text.slice(0, 500) };
    }
  }
  if (res.ok) return (parsed ?? {}) as T;
  if (req.allowStatus?.includes(res.status)) return null;
  const msg = extractMessage(parsed) ?? `HTTP ${res.status}`;
  const code = extractCode(parsed);
  throw new ProviderError(provider, msg, res.status, res.status === 429 || res.status >= 500, code, parsed);
}

function extractMessage(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  const err = b.error as Record<string, unknown> | undefined;
  if (err && typeof err.description === 'string') return err.description;
  if (typeof b.message === 'string') return b.message;
  if (typeof b.error_description === 'string') return b.error_description;
  return undefined;
}

function extractCode(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  const err = b.error as Record<string, unknown> | undefined;
  if (err && typeof err.code === 'string') return err.code;
  if (typeof b.code === 'string') return b.code;
  if (typeof b.type === 'string') return b.type;
  return undefined;
}

export function basicAuth(user: string, pass: string): string {
  return `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
}

export function paiseToRupeeNumber(paise: bigint): number {
  return Number(paise) / 100;
}

export function rupeesToPaiseBig(value: unknown): bigint | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  return BigInt(Math.round(n * 100));
}

export function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : typeof v === 'number' ? String(v) : undefined;
}

export function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export function narration(s: string, max = 30): string {
  return s.replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) || 'Velvet Pitch payout';
}
