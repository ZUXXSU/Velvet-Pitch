import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { googleClient } from '../config.ts';
import type { App } from '../context.ts';
import { issueToken, isExpired, revokeToken } from '../engine/tokens.ts';
import { basicAuth, params } from '../lib/http.ts';
import { googleAccessToken, googleRefreshToken, googleServiceAccessToken } from '../lib/ids.ts';
import { decodeJwt } from '../lib/jwt.ts';
import { DAY } from '../lib/time.ts';
import type { Token } from '../types.ts';
import { mintIdToken, normalizeScopes, oauthError } from './google-common.ts';

const ACCESS_TTL = 3599;
const JWT_BEARER = 'urn:ietf:params:oauth:grant-type:jwt-bearer';

function pkceOk(challenge: string, method: string | null, verifier: string): boolean {
  if (method === 'S256') return createHash('sha256').update(verifier).digest('base64url') === challenge;
  return verifier === challenge;
}

export function tokenInfoHandler(app: App) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const p = params(req);
    const { store } = app;
    const now = store.now();
    if (p['id_token']) {
      const decoded = decodeJwt(p['id_token']);
      const kid = decoded?.header['kid'];
      const known = store.state.signingKeys.some((k) => k.kid === kid);
      const exp = Number(decoded?.payload['exp'] ?? 0);
      if (!decoded || !known || exp * 1000 < Date.now()) return oauthError(reply, 400, 'invalid_token', 'Invalid Value');
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(decoded.payload)) out[k] = String(v);
      out['alg'] = String(decoded.header['alg']);
      out['kid'] = String(kid);
      out['typ'] = 'JWT';
      return reply.send(out);
    }
    const raw = p['access_token'];
    const t = raw ? store.token(raw) : undefined;
    if (!t || (t.kind !== 'google_access' && t.kind !== 'google_service') || t.revoked || isExpired(t, now)) {
      return oauthError(reply, 400, 'invalid_token', 'Invalid Value');
    }
    const persona = store.persona(t.personaId);
    const expiresIn = Math.max(0, Math.floor(((t.expiresAt ?? now) - now) / 1000));
    const body: Record<string, string> = {
      azp: t.kind === 'google_service' ? (t.subject ?? t.clientId) : t.clientId,
      aud: t.kind === 'google_service' ? (t.subject ?? t.clientId) : t.clientId,
      scope: normalizeScopes(t.scopes).join(' '),
      exp: String(Math.floor(Date.now() / 1000) + expiresIn),
      expires_in: String(expiresIn),
      access_type: t.kind === 'google_service' ? 'online' : 'offline',
    };
    if (persona) {
      body['sub'] = persona.googleSub;
      if (t.scopes.some((s) => s === 'email' || s.endsWith('userinfo.email'))) {
        body['email'] = persona.email;
        body['email_verified'] = 'true';
      }
    }
    return reply.send(body);
  };
}

export function registerGoogleOauth2(f: FastifyInstance, app: App): void {
  const { store, scenarios } = app;

  const clientAuth = (req: FastifyRequest, p: Record<string, string>) => {
    const basic = basicAuth(req);
    const id = basic?.user ?? p['client_id'];
    const secret = basic?.pass ?? p['client_secret'];
    const client = googleClient(id);
    return { id, secret, client };
  };

  const issueAccess = (clientId: string, personaId: string, scopes: string[], parent: string | null): Token =>
    issueToken(store, { kind: 'google_access', token: googleAccessToken(), clientId, personaId, scopes, ttlSec: ACCESS_TTL, parent });

  f.post('/token', async (req, reply) => {
    const p = params(req);
    const grant = p['grant_type'] ?? '';
    reply.header('cache-control', 'no-cache, no-store, max-age=0, must-revalidate').header('pragma', 'no-cache');

    if (grant === JWT_BEARER) {
      const assertion = p['assertion'];
      const decoded = assertion ? decodeJwt(assertion) : null;
      if (!decoded) return oauthError(reply, 400, 'invalid_grant', 'Invalid JWT Signature.');
      const claims = decoded.payload;
      const exp = Number(claims['exp'] ?? 0);
      const iat = Number(claims['iat'] ?? 0);
      const nowSec = Math.floor(Date.now() / 1000);
      if (!claims['iss']) return oauthError(reply, 400, 'invalid_grant', 'Invalid JWT: Token must contain an issuer.');
      if (exp <= nowSec - 300 || iat > nowSec + 300 || exp - iat > 3600 + 60) {
        return oauthError(reply, 400, 'invalid_grant', 'Invalid JWT: Token must be a short-lived token (60 minutes) and in a reasonable timeframe. Check your iat and exp values in the JWT claim.');
      }
      const subject = String(claims['sub'] ?? claims['iss']);
      if (typeof claims['target_audience'] === 'string') {
        const persona = store.personas('house')[0];
        if (!persona) return oauthError(reply, 400, 'invalid_grant', 'No identity available');
        const idToken = mintIdToken(app, { ...persona, email: subject, googleSub: String(claims['iss']) }, claims['target_audience'] as string, { azp: String(claims['iss']) });
        return reply.send({ id_token: idToken });
      }
      const scopes = String(claims['scope'] ?? '').split(/\s+/).filter(Boolean);
      const t = issueToken(store, {
        kind: 'google_service',
        token: googleServiceAccessToken(),
        clientId: String(claims['iss']),
        personaId: null,
        scopes,
        ttlSec: ACCESS_TTL,
        subject,
      });
      store.emit('oauth.token', { platform: 'google', kind: 'google_service', subject });
      return reply.send({ access_token: t.token, expires_in: ACCESS_TTL, token_type: 'Bearer' });
    }

    const { id, secret, client } = clientAuth(req, p);
    if (!id || !client) return oauthError(reply, 401, 'invalid_client', 'The OAuth client was not found.');
    if (client.secret !== secret) return oauthError(reply, 401, 'invalid_client', 'Unauthorized');

    if (grant === 'authorization_code') {
      const codeValue = p['code'];
      if (!codeValue) return oauthError(reply, 400, 'invalid_request', 'Missing required parameter: code');
      const code = store.state.codes[codeValue];
      if (!code || code.kind !== 'google') return oauthError(reply, 400, 'invalid_grant', 'Malformed auth code.');
      if (code.used || code.expiresAt <= store.now()) return oauthError(reply, 400, 'invalid_grant', 'Bad Request');
      if (code.clientId !== client.id) return oauthError(reply, 400, 'invalid_grant', 'Bad Request');
      if (code.redirectUri !== p['redirect_uri']) return oauthError(reply, 400, 'redirect_uri_mismatch', 'Bad Request');
      if (code.codeChallenge) {
        const verifier = p['code_verifier'];
        if (!verifier) return oauthError(reply, 400, 'invalid_grant', 'Missing code verifier.');
        if (!pkceOk(code.codeChallenge, code.codeChallengeMethod, verifier)) return oauthError(reply, 400, 'invalid_grant', 'Invalid code verifier.');
      }
      code.used = true;
      const persona = store.persona(code.personaId);
      if (!persona) return oauthError(reply, 400, 'invalid_grant', 'Bad Request');
      req.hx.personaId = persona.id;
      const existingRefresh = Object.values(store.state.tokens).find(
        (t) => t.kind === 'google_refresh' && t.clientId === client.id && t.personaId === persona.id && !t.revoked,
      );
      let refresh: Token | null = null;
      if (code.accessType === 'offline' && (!existingRefresh || (code.prompt ?? '').split(' ').includes('consent'))) {
        refresh = issueToken(store, { kind: 'google_refresh', token: googleRefreshToken(), clientId: client.id, personaId: persona.id, scopes: code.scopes, ttlSec: null });
      }
      const access = issueAccess(client.id, persona.id, code.scopes, refresh?.token ?? existingRefresh?.token ?? null);
      req.hx.tokenKind = access.kind;
      const body: Record<string, unknown> = {
        access_token: access.token,
        expires_in: ACCESS_TTL,
        scope: normalizeScopes(code.scopes).join(' '),
        token_type: 'Bearer',
      };
      if (refresh) {
        body['refresh_token'] = refresh.token;
        if (scenarios.find('google.testing_mode', { personaId: persona.id })) body['refresh_token_expires_in'] = 604799;
      }
      if (code.scopes.includes('openid')) body['id_token'] = mintIdToken(app, persona, client.id, { nonce: code.nonce, accessToken: access.token });
      store.emit('oauth.token', { platform: 'google', kind: 'authorization_code', personaId: persona.id });
      return reply.send(body);
    }

    if (grant === 'refresh_token') {
      const raw = p['refresh_token'];
      if (!raw) return oauthError(reply, 400, 'invalid_request', 'Missing required parameter: refresh_token');
      const t = store.token(raw);
      if (!t || t.kind !== 'google_refresh' || t.revoked) return oauthError(reply, 400, 'invalid_grant', 'Token has been expired or revoked.');
      if (t.clientId !== client.id) return oauthError(reply, 401, 'unauthorized_client', 'Unauthorized');
      req.hx.personaId = t.personaId;
      req.hx.token = t.token;
      req.hx.tokenKind = t.kind;
      const ctx = { personaId: t.personaId, token: t.token };
      const invalid = scenarios.take('google.invalid_grant', ctx);
      if (invalid) {
        req.hx.scenario = invalid.preset;
        return oauthError(reply, 400, 'invalid_grant', 'Token has been expired or revoked.');
      }
      const testing = scenarios.find('google.testing_mode', { personaId: t.personaId });
      if (testing && store.now() - t.issuedAt > 7 * DAY) {
        req.hx.scenario = testing.preset;
        revokeToken(store, t, 'testing_mode_expiry');
        return oauthError(reply, 400, 'invalid_grant', 'Token has been expired or revoked.');
      }
      let scopes = t.scopes;
      if (p['scope']) {
        const requested = p['scope'].split(/\s+/).filter(Boolean);
        const normalizedOwned = normalizeScopes(t.scopes);
        if (!requested.every((s) => t.scopes.includes(s) || normalizedOwned.includes(s))) return oauthError(reply, 400, 'invalid_scope', 'Bad Request');
        scopes = requested;
      }
      const persona = store.persona(t.personaId);
      const access = issueAccess(client.id, t.personaId as string, scopes, t.token);
      const body: Record<string, unknown> = { access_token: access.token, expires_in: ACCESS_TTL, scope: normalizeScopes(scopes).join(' '), token_type: 'Bearer' };
      if (persona && scopes.includes('openid')) body['id_token'] = mintIdToken(app, persona, client.id, { accessToken: access.token });
      if (testing) body['refresh_token_expires_in'] = Math.max(0, Math.floor((t.issuedAt + 7 * DAY - store.now()) / 1000));
      return reply.send(body);
    }

    return oauthError(reply, 400, 'unsupported_grant_type', `Invalid grant_type: ${grant}`);
  });

  const revoke = async (req: FastifyRequest, reply: FastifyReply) => {
    const p = params(req);
    const raw = p['token'];
    const t = raw ? store.token(raw) : undefined;
    if (!t || !t.kind.startsWith('google') || t.revoked) return oauthError(reply, 400, 'invalid_token', 'Token expired or revoked');
    req.hx.personaId = t.personaId;
    if (t.kind === 'google_access' && t.parent) {
      const parent = store.token(t.parent);
      if (parent && !parent.revoked) revokeToken(store, parent, 'revoked');
    }
    revokeToken(store, t, 'revoked');
    if (t.personaId) {
      for (const key of Object.keys(store.state.googleConsents)) if (key === `${t.clientId}:${t.personaId}`) delete store.state.googleConsents[key];
    }
    return reply.header('content-type', 'application/json; charset=utf-8').send('{}');
  };

  f.post('/revoke', revoke);
  f.get('/revoke', revoke);
  f.get('/tokeninfo', tokenInfoHandler(app));
  f.post('/tokeninfo', tokenInfoHandler(app));
}
