import type { FastifyReply, FastifyRequest } from 'fastify';
import { cfLegacy, header, newToken, type Ctx } from '../context.js';

export interface LegacyToken {
  scope: string;
  clientId: string;
  expiresAt: number;
}

const TTL_MS = 5 * 60_000;

export function issueToken(ctx: Ctx, req: FastifyRequest, reply: FastifyReply, scope: string, pair: { id: string; secret: string }): FastifyReply {
  const id = header(req, 'x-client-id');
  const secret = header(req, 'x-client-secret');
  if (!id || !secret) return cfLegacy(reply, 401, '401', 'Invalid clientId and clientSecret combination');
  req.credential = id;
  if (ctx.settings.get().strictAuth && (id !== pair.id || secret !== pair.secret)) {
    return cfLegacy(reply, 401, '401', 'Invalid clientId and clientSecret combination');
  }
  const token = newToken();
  const expiresAt = Date.now() + TTL_MS;
  const tokens = ctx.store.kvGet<Record<string, LegacyToken>>('cf.legacy.tokens') ?? {};
  const now = Date.now();
  for (const [k, v] of Object.entries(tokens)) if (v.expiresAt < now) delete tokens[k];
  tokens[token] = { scope, clientId: id, expiresAt };
  ctx.store.kvSet('cf.legacy.tokens', tokens);
  return cfLegacy(reply, 200, '200', 'Token generated', { token, expiry: Math.floor(expiresAt / 1000) });
}

export function checkBearer(ctx: Ctx, req: FastifyRequest, reply: FastifyReply, scope: string): boolean {
  const auth = header(req, 'authorization');
  const token = auth && /^bearer\s+/i.test(auth) ? auth.replace(/^bearer\s+/i, '').trim() : undefined;
  if (!token) {
    cfLegacy(reply, 403, '403', 'Token is not valid');
    return false;
  }
  const t = (ctx.store.kvGet<Record<string, LegacyToken>>('cf.legacy.tokens') ?? {})[token];
  if (!t || t.scope !== scope) {
    cfLegacy(reply, 403, '403', 'Token is not valid');
    return false;
  }
  if (t.expiresAt < Date.now()) {
    cfLegacy(reply, 403, '403', 'Token has expired');
    return false;
  }
  req.credential = t.clientId;
  return true;
}

export function verifyToken(ctx: Ctx, req: FastifyRequest, reply: FastifyReply, scope: string): FastifyReply {
  if (!checkBearer(ctx, req, reply, scope)) return reply;
  return cfLegacy(reply, 200, '200', 'Token is valid');
}
