import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.ts';
import type { App } from '../context.ts';
import { isExpired } from '../engine/tokens.ts';
import { bearer, GoogleError } from '../lib/http.ts';
import { signJwt } from '../lib/jwt.ts';
import type { Persona, Token } from '../types.ts';

export const SCOPE_ALIASES: Record<string, string> = {
  email: 'https://www.googleapis.com/auth/userinfo.email',
  profile: 'https://www.googleapis.com/auth/userinfo.profile',
};

export const YT_READ_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/youtube',
  'https://www.googleapis.com/auth/youtube.force-ssl',
];

export const YTA_SCOPES = ['https://www.googleapis.com/auth/yt-analytics.readonly', 'https://www.googleapis.com/auth/yt-analytics-monetary.readonly'];

export function normalizeScopes(scopes: string[]): string[] {
  return [...new Set(scopes.map((s) => SCOPE_ALIASES[s] ?? s))];
}

export function hasAny(scopes: string[], wanted: string[]): boolean {
  return scopes.some((s) => wanted.includes(s));
}

export function oauthError(reply: FastifyReply, status: number, error: string, description: string): FastifyReply {
  return reply.code(status).header('cache-control', 'no-store').header('pragma', 'no-cache').send({ error, error_description: description });
}

export interface GoogleAuth {
  token: Token;
  persona: Persona;
}

export function invalidCredentials(): GoogleError {
  return new GoogleError(401, 'authError', 'Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential. See https://developers.google.com/identity/sign-in/web/devconsole-project.', 'global', 'UNAUTHENTICATED', {
    location: 'Authorization',
    locationType: 'header',
  });
}

export function insufficientScopes(): GoogleError {
  return new GoogleError(403, 'insufficientPermissions', 'Request had insufficient authentication scopes.', 'global', 'PERMISSION_DENIED');
}

export function googleBearer(app: App, req: FastifyRequest): GoogleAuth | null {
  const raw = bearer(req) ?? null;
  if (!raw) return null;
  const t = app.store.token(raw);
  if (!t || t.kind !== 'google_access' || t.revoked || isExpired(t, app.store.now())) throw invalidCredentials();
  const persona = app.store.persona(t.personaId);
  if (!persona) throw invalidCredentials();
  req.hx.personaId = persona.id;
  req.hx.token = t.token;
  req.hx.tokenKind = t.kind;
  return { token: t, persona };
}

export function audienceAllowed(aud: string): boolean {
  return config.googleClients.some((c) => c.id === aud) || config.googleAudiences.includes(aud) || !config.strict;
}

export function mintIdToken(app: App, persona: Persona, aud: string, opts: { nonce?: string | null; azp?: string; accessToken?: string } = {}): string {
  const key = app.store.state.signingKeys[0];
  if (!key) throw new Error('No signing key');
  const iat = Math.floor(Date.now() / 1000);
  const [given, ...rest] = persona.name.split(' ');
  const claims: Record<string, unknown> = {
    iss: config.googleIssuer,
    azp: opts.azp ?? aud,
    aud,
    sub: persona.googleSub,
    email: persona.email,
    email_verified: true,
    name: persona.name,
    picture: persona.avatar,
    given_name: given ?? persona.name,
    family_name: rest.join(' ') || undefined,
    locale: 'en-IN',
    iat,
    exp: iat + 3600,
  };
  if (opts.nonce) claims['nonce'] = opts.nonce;
  if (opts.accessToken) {
    claims['at_hash'] = createHash('sha256').update(opts.accessToken).digest().subarray(0, 16).toString('base64url');
  }
  for (const k of Object.keys(claims)) if (claims[k] === undefined) delete claims[k];
  return signJwt(key, claims);
}
