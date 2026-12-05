import { createPublicKey, createSign, createVerify, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PluginContext } from './context.js';
import { base64UrlDecode, base64UrlEncode, randomHex } from './crypto.js';
import { envStr } from './env.js';
import { asRecord, asString } from './text.js';

export const JWT_BEARER_GRANT = 'urn:ietf:params:oauth:grant-type:jwt-bearer';

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signingInput: string;
  signature: Buffer;
}

export interface IssuedAccessToken {
  accessToken: string;
  clientEmail: string;
  scope: string;
  expiresAt: number;
}

export interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id?: string;
  token_uri?: string;
  private_key_id?: string;
}

export class TokenError extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly statusCode = 400,
  ) {
    super(description);
  }
}

export function decodeJwt(token: string): DecodedJwt {
  const parts = token.split('.');
  if (parts.length !== 3) throw new TokenError('invalid_grant', 'Invalid JWT: expected three segments');
  try {
    return {
      header: JSON.parse(base64UrlDecode(parts[0]!).toString('utf8')) as Record<string, unknown>,
      payload: JSON.parse(base64UrlDecode(parts[1]!).toString('utf8')) as Record<string, unknown>,
      signingInput: `${parts[0]}.${parts[1]}`,
      signature: base64UrlDecode(parts[2]!),
    };
  } catch {
    throw new TokenError('invalid_grant', 'Invalid JWT: segments are not base64url JSON');
  }
}

export function verifyRs256(jwt: DecodedJwt, key: KeyObject): boolean {
  if (jwt.header.alg !== 'RS256') return false;
  const v = createVerify('RSA-SHA256');
  v.update(jwt.signingInput);
  return v.verify(key, jwt.signature);
}

export function signRs256(payload: Record<string, unknown>, privateKeyPem: string, kid?: string): string {
  const header = { alg: 'RS256', typ: 'JWT', ...(kid ? { kid } : {}) };
  const input = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const s = createSign('RSA-SHA256');
  s.update(input);
  return `${input}.${base64UrlEncode(s.sign(privateKeyPem))}`;
}

export function loadServiceAccount(path: string): ServiceAccount | undefined {
  try {
    const sa = JSON.parse(readFileSync(path, 'utf8')) as ServiceAccount;
    return sa.client_email && sa.private_key ? sa : undefined;
  } catch {
    return undefined;
  }
}

export interface GoogleTokenIssuerOptions {
  strict?: boolean;
  trustedServiceAccounts?: ServiceAccount[];
  ttlSeconds?: number;
  now?: () => number;
}

export class GoogleTokenIssuer {
  private readonly issued = new Map<string, IssuedAccessToken>();
  private readonly trusted = new Map<string, KeyObject>();

  constructor(private readonly opts: GoogleTokenIssuerOptions = {}) {
    for (const sa of opts.trustedServiceAccounts ?? []) {
      try {
        this.trusted.set(sa.client_email, createPublicKey(sa.private_key));
      } catch {
        continue;
      }
    }
  }

  private now(): number {
    return this.opts.now?.() ?? Date.now();
  }

  exchangeJwtBearer(assertion: string | undefined): { access_token: string; expires_in: number; token_type: 'Bearer'; scope?: string } {
    if (!assertion) throw new TokenError('invalid_request', 'Missing required parameter: assertion');
    const jwt = decodeJwt(assertion);
    const iss = asString(jwt.payload.iss);
    if (!iss) throw new TokenError('invalid_grant', 'Invalid JWT: iss claim missing');
    const nowS = Math.floor(this.now() / 1000);
    const exp = Number(jwt.payload.exp);
    const iat = Number(jwt.payload.iat);
    if (this.opts.strict) {
      if (!Number.isFinite(exp) || exp < nowS - 30) throw new TokenError('invalid_grant', 'Invalid JWT: Token must be a short-lived token (60 minutes) and in a reasonable timeframe. Check your iat and exp values in the JWT claim.');
      if (Number.isFinite(iat) && exp - iat > 3600) throw new TokenError('invalid_grant', 'Invalid JWT: Token must be a short-lived token (60 minutes) and in a reasonable timeframe.');
      const key = this.trusted.get(iss);
      if (!key) throw new TokenError('invalid_grant', 'Invalid grant: account not found', 400);
      if (!verifyRs256(jwt, key)) throw new TokenError('invalid_grant', 'Invalid JWT Signature.');
    }
    const ttl = this.opts.ttlSeconds ?? 3599;
    const accessToken = `ya29.local-${randomHex(24)}`;
    const scope = asString(jwt.payload.scope) ?? '';
    this.issued.set(accessToken, { accessToken, clientEmail: iss, scope, expiresAt: this.now() + ttl * 1000 });
    if (this.issued.size > 5000) {
      const first = this.issued.keys().next().value;
      if (first) this.issued.delete(first);
    }
    return { access_token: accessToken, expires_in: ttl, token_type: 'Bearer', ...(scope ? { scope } : {}) };
  }

  lookup(accessToken: string | undefined): IssuedAccessToken | undefined {
    if (!accessToken) return undefined;
    const t = this.issued.get(accessToken);
    if (!t) return undefined;
    if (t.expiresAt < this.now()) {
      this.issued.delete(accessToken);
      return undefined;
    }
    return t;
  }

  reset(): void {
    this.issued.clear();
  }
}

export function defaultTrustedServiceAccounts(): ServiceAccount[] {
  const paths = (envStr('GOOGLE_SA_KEY_FILES') ?? envStr('GOOGLE_SA_KEY_FILE') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return paths.map(loadServiceAccount).filter((s): s is ServiceAccount => !!s);
}

export function sendTokenError(reply: FastifyReply, err: unknown): FastifyReply {
  if (err instanceof TokenError) return reply.status(err.statusCode).send({ error: err.error, error_description: err.description });
  return reply.status(500).send({ error: 'internal_failure', error_description: (err as Error).message });
}

export function registerGoogleTokenRoute(app: FastifyInstance, ctx: PluginContext, issuer: GoogleTokenIssuer, paths: string[] = ['/token']): void {
  for (const path of paths) {
    app.post(path, async (req, reply) => {
      const body = { ...asRecord(req.query), ...asRecord(req.body) };
      const grant = asString(body.grant_type);
      if (grant !== JWT_BEARER_GRANT) {
        return reply.status(400).send({ error: 'unsupported_grant_type', error_description: `Invalid grant_type: ${grant ?? ''}` });
      }
      try {
        const out = issuer.exchangeJwtBearer(asString(body.assertion));
        ctx.hub.publish({ type: 'token', summary: `jwt-bearer access token issued (${out.scope ?? 'no scope'})` });
        return reply.header('cache-control', 'no-store').send(out);
      } catch (err) {
        return sendTokenError(reply, err);
      }
    });
  }
}
