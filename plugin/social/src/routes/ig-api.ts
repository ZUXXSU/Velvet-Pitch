import type { FastifyInstance, FastifyReply } from 'fastify';
import { igClient } from '../config.ts';
import type { App } from '../context.ts';
import { issueToken } from '../engine/tokens.ts';
import { params } from '../lib/http.ts';
import { igToken } from '../lib/ids.ts';

function legacyError(reply: FastifyReply, message: string, code = 400, type = 'OAuthException'): FastifyReply {
  return reply.code(code).send({ error_type: type, code, error_message: message });
}

export function registerIgApi(f: FastifyInstance, app: App): void {
  const { store } = app;

  f.post('/oauth/access_token', async (req, reply) => {
    const p = params(req);
    for (const k of ['client_id', 'client_secret', 'grant_type', 'redirect_uri', 'code']) {
      if (!p[k]) return legacyError(reply, `Missing required field ${k}`);
    }
    const client = igClient(p['client_id']);
    if (!client) return legacyError(reply, 'Invalid platform app');
    if (client.secret !== p['client_secret']) return legacyError(reply, 'Error validating client secret.');
    if (p['grant_type'] !== 'authorization_code') return legacyError(reply, 'Unsupported grant_type, should be authorization_code');
    const codeValue = (p['code'] as string).replace(/#_$/, '');
    const code = store.state.codes[codeValue];
    if (!code || code.kind !== 'ig' || code.clientId !== client.id) return legacyError(reply, 'Invalid authorization code');
    if (code.used) return legacyError(reply, 'This authorization code has been used.');
    if (code.expiresAt <= store.now()) return legacyError(reply, 'This authorization code has expired.');
    if (code.redirectUri !== p['redirect_uri']) {
      return legacyError(reply, 'Error validating verification code. Please make sure your redirect_uri is identical to the one you used in the OAuth dialog request');
    }
    code.used = true;
    const persona = store.persona(code.personaId);
    if (!persona) return legacyError(reply, 'Invalid authorization code');
    const t = issueToken(store, {
      kind: 'ig_short',
      token: igToken(),
      clientId: client.id,
      personaId: persona.id,
      scopes: code.scopes,
      ttlSec: 3600,
    });
    req.hx.personaId = persona.id;
    req.hx.tokenKind = t.kind;
    store.emit('oauth.token', { platform: 'instagram', kind: t.kind, personaId: persona.id });
    return reply.send({ data: [{ access_token: t.token, user_id: persona.igUserId, permissions: code.scopes.join(',') }] });
  });

  f.get('/oauth/access_token', async (_req, reply) =>
    reply.code(405).send({ error_type: 'OAuthException', code: 405, error_message: 'Unsupported method. Use POST.' }),
  );
}
