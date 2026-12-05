import { createPrivateKey, createSign, generateKeyPairSync, randomBytes } from 'node:crypto';
import type { SigningKey } from '../types.ts';

export function generateSigningKey(nowMs: number): SigningKey {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = randomBytes(20).toString('hex');
  const jwk = publicKey.export({ format: 'jwk' }) as Record<string, unknown>;
  return {
    kid,
    privatePem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
    publicJwk: { kty: 'RSA', alg: 'RS256', use: 'sig', kid, n: jwk['n'], e: jwk['e'] },
    createdAt: nowMs,
  };
}

function b64json(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

export function signJwt(key: SigningKey, claims: Record<string, unknown>): string {
  const header = { alg: 'RS256', kid: key.kid, typ: 'JWT' };
  const input = `${b64json(header)}.${b64json(claims)}`;
  const signer = createSign('RSA-SHA256');
  signer.update(input);
  const sig = signer.sign(createPrivateKey(key.privatePem)).toString('base64url');
  return `${input}.${sig}`;
}

export function decodeJwt(token: string): { header: Record<string, unknown>; payload: Record<string, unknown> } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0] as string, 'base64url').toString('utf8')) as Record<string, unknown>;
    const payload = JSON.parse(Buffer.from(parts[1] as string, 'base64url').toString('utf8')) as Record<string, unknown>;
    return { header, payload };
  } catch {
    return null;
  }
}

interface UpstreamCache {
  keys: Array<Record<string, unknown>>;
  fetchedAt: number;
  pending: Promise<void> | null;
}

const upstream: UpstreamCache = { keys: [], fetchedAt: 0, pending: null };

async function refreshUpstream(url: string): Promise<void> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000), headers: { accept: 'application/json' } });
    if (!res.ok) return;
    const body = (await res.json()) as { keys?: Array<Record<string, unknown>> };
    if (Array.isArray(body.keys)) {
      upstream.keys = body.keys.filter((k) => typeof k['kid'] === 'string');
      upstream.fetchedAt = Date.now();
    }
  } catch {
    upstream.fetchedAt = Date.now() - 50 * 60 * 1000;
  }
}

export async function combinedJwks(local: SigningKey[], upstreamUrl: string): Promise<{ keys: Array<Record<string, unknown>> }> {
  const localKeys = local.map((k) => k.publicJwk);
  if (!upstreamUrl) return { keys: localKeys };
  if (Date.now() - upstream.fetchedAt > 60 * 60 * 1000) {
    upstream.pending ??= refreshUpstream(upstreamUrl).finally(() => {
      upstream.pending = null;
    });
    if (upstream.keys.length === 0) await upstream.pending;
  }
  const localKids = new Set(localKeys.map((k) => k['kid']));
  return { keys: [...localKeys, ...upstream.keys.filter((k) => !localKids.has(k['kid']))] };
}
