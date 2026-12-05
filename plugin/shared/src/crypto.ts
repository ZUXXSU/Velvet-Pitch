import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

export function hmacHex(secret: string, payload: string | Buffer, algo: 'sha256' | 'sha1' | 'sha512' = 'sha256'): string {
  return createHmac(algo, secret).update(payload).digest('hex');
}

export function hmacBase64(secret: string, payload: string | Buffer, algo: 'sha256' | 'sha1' | 'sha512' = 'sha256'): string {
  return createHmac(algo, secret).update(payload).digest('base64');
}

export function sha256Hex(payload: string | Buffer): string {
  return createHash('sha256').update(payload).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) {
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

export function verifyHmacHex(secret: string, payload: string | Buffer, signature: string | undefined): boolean {
  if (!signature) return false;
  return safeEqual(hmacHex(secret, payload), signature.trim().replace(/^sha256=/, ''));
}

export function randomHex(bytes = 12): string {
  return randomBytes(bytes).toString('hex');
}

export function randomId(prefix = '', length = 14): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const buf = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += alphabet[buf[i]! % alphabet.length];
  return `${prefix}${out}`;
}

export function randomDigits(length: number): string {
  const buf = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += String(buf[i]! % 10);
  if (out[0] === '0') out = `${(buf[0]! % 9) + 1}${out.slice(1)}`;
  return out;
}

export function uuid(): string {
  return randomUUID();
}

export function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

export function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
