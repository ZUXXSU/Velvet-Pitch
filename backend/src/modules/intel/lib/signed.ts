import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

function b64url(buf: Buffer): string {
  return buf.toString('base64url');
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface OAuthStatePayload {

  p: 'instagram' | 'youtube';

  c: string;

  u: string;

  r: 'app' | 'web';

  exp: number;

  n: string;
}

export function signState(
  payload: Omit<OAuthStatePayload, 'exp' | 'n'>,
  secret: string,
  ttlSec = 600,
  nowMs = Date.now(),
): string {
  const full: OAuthStatePayload = { ...payload, exp: Math.floor(nowMs / 1000) + ttlSec, n: b64url(randomBytes(12)) };
  const body = b64url(Buffer.from(JSON.stringify(full), 'utf8'));
  const sig = b64url(createHmac('sha256', secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyState(state: string, secret: string, nowMs = Date.now()): OAuthStatePayload | null {
  const [body, sig] = state.split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', secret).update(body).digest();
  let given: Buffer;
  try {
    given = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (!safeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as OAuthStatePayload;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 < nowMs) return null;
    if (payload.p !== 'instagram' && payload.p !== 'youtube') return null;
    if (typeof payload.c !== 'string' || typeof payload.u !== 'string') return null;
    return payload;
  } catch {
    return null;
  }
}

const META_SIGNED_REQUEST_MAX_AGE_SEC = 48 * 3600;

export interface MetaSignedRequest {
  algorithm: string;
  issued_at?: number;
  user_id: string;
  [k: string]: unknown;
}

export function parseMetaSignedRequest(signedRequest: string, secrets: ReadonlyArray<string>): MetaSignedRequest | null {
  const [encodedSig, payload] = signedRequest.split('.', 2);
  if (!encodedSig || !payload) return null;
  let sig: Buffer;
  let data: MetaSignedRequest;
  try {
    sig = Buffer.from(encodedSig, 'base64url');
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as MetaSignedRequest;
  } catch {
    return null;
  }
  if (!data || typeof data.algorithm !== 'string' || data.algorithm.toUpperCase() !== 'HMAC-SHA256') return null;
  const ok = secrets.some((s) => s && safeEqual(createHmac('sha256', s).update(payload).digest(), sig));
  if (!ok) return null;
  if (data.user_id === undefined || data.user_id === null) return null;
  const nowSec = Date.now() / 1000;
  if (typeof data.expires === 'number' && data.expires < nowSec) return null;
  if (typeof data.issued_at === 'number' && data.issued_at < nowSec - META_SIGNED_REQUEST_MAX_AGE_SEC) return null;
  return { ...data, user_id: String(data.user_id) };
}

export function randomCode(bytes = 12): string {
  return randomBytes(bytes).toString('hex');
}

export function hashIdentifier(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value.toLowerCase()).digest('hex').slice(0, 32);
}
