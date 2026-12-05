import { createHash, createHmac, randomInt } from 'node:crypto';

export type Json = Record<string, unknown>;

const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

let seeded: (() => number) | null = null;

function mulberry32(a: number): () => number {
  let s = a >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function initRandom(seed?: string): void {
  if (!seed) {
    seeded = null;
    return;
  }
  const h = createHash('sha256').update(seed).digest();
  seeded = mulberry32(h.readUInt32BE(0));
}

function rnd(max: number): number {
  if (seeded) return Math.floor(seeded() * max);
  return randomInt(max);
}

export function randomFrom(alphabet: string, len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[rnd(alphabet.length)];
  return out;
}

export function rid(prefix: string, len = 14): string {
  return `${prefix}_${randomFrom(B62, len)}`;
}

export function digits(len: number): string {
  let out = String(1 + rnd(9));
  for (let i = 1; i < len; i++) out += String(rnd(10));
  return out;
}

export function alnumUpper(len: number): string {
  return randomFrom('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', len);
}

export function hexString(len: number): string {
  return randomFrom('0123456789abcdef', len);
}

export function hmacHex(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function hmacBase64(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64');
}

export function sha256(payload: string): string {
  return createHash('sha256').update(payload).digest('hex');
}

export const CASHFREE_MONEY_KEYS = new Set([
  'order_amount',
  'payment_amount',
  'refund_amount',
  'refund_charge',
  'link_amount',
  'link_amount_paid',
  'link_minimum_partial_amount',
  'transfer_amount',
  'transfer_service_charge',
  'transfer_service_tax',
  'balance',
  'availableBalance',
  'amountDeposited',
]);

export function toJson(value: unknown, moneyKeys?: Set<string>, key?: string): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'null';
    if (moneyKeys && key && moneyKeys.has(key)) return value.toFixed(2);
    return JSON.stringify(value);
  }
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map((v) => toJson(v, moneyKeys, key)).join(',')}]`;
  if (typeof value === 'object') {
    const parts: string[] = [];
    for (const [k, v] of Object.entries(value as Json)) {
      if (v === undefined || typeof v === 'function') continue;
      parts.push(`${JSON.stringify(k)}:${toJson(v, moneyKeys, k)}`);
    }
    return `{${parts.join(',')}}`;
  }
  return 'null';
}

export function cfJson(value: unknown): string {
  return toJson(value, CASHFREE_MONEY_KEYS);
}

export function clone<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

export function obj(v: unknown): Json {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {};
}

export function str(v: unknown): string | undefined {
  if (typeof v === 'string' && v.length > 0) return v;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

export function int(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isInteger(v)) return v;
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) return Number(v.trim());
  return undefined;
}

export function numeric(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function toRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function lastTwo(paise: number): number {
  return Math.abs(Math.round(paise)) % 100;
}

export function unix(ms: number): number {
  return Math.floor(ms / 1000);
}

export function istIso(ms: number): string {
  const d = new Date(ms + 330 * 60_000);
  return `${d.toISOString().slice(0, 19)}+05:30`;
}

export function utcIso(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

export function istDate(ms: number): string {
  return new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
}

export function inr(paise: number): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100).toString();
  const p = (abs % 100).toString().padStart(2, '0');
  const last3 = rupees.slice(-3);
  const rest = rupees.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
  return `${neg ? '-' : ''}₹${grouped}.${p}`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'));
}

export function stableHash(v: unknown): string {
  return sha256(toJson(sortKeys(v)));
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    const out: Json = {};
    for (const k of Object.keys(v as Json).sort()) out[k] = sortKeys((v as Json)[k]);
    return out;
  }
  return v;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function upperName(s: string | undefined, fallback = 'TEST ACCOUNT HOLDER'): string {
  const v = (s ?? '').replace(/\s+/g, ' ').trim();
  return v ? v.toUpperCase() : fallback;
}

export function maskTail(v: string, keep = 4): string {
  if (v.length <= keep) return v;
  return `${'X'.repeat(v.length - keep)}${v.slice(-keep)}`;
}

export function pub<T>(v: T): T {
  if (Array.isArray(v)) return v.map((x) => pub(x)) as unknown as T;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    const out: Json = {};
    for (const [k, val] of Object.entries(v as Json)) if (!k.startsWith('_')) out[k] = pub(val);
    return out as T;
  }
  return v;
}
