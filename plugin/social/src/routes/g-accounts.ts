import type { FastifyInstance, FastifyReply } from 'fastify';
import { config, googleClient, redirectAllowed } from '../config.ts';
import type { App } from '../context.ts';
import { PRESETS } from '../engine/scenarios.ts';
import { form, multi, qs } from '../lib/http.ts';
import { googleCode } from '../lib/ids.ts';
import { MIN } from '../lib/time.ts';
import { layout } from '../pages/velvet.ts';
import { GOOGLE_SCOPE_INFO, renderConsent, renderErrorPage } from '../pages/consent.ts';
import type { Persona } from '../types.ts';
import { originFor } from '../vhost.ts';
import { normalizeScopes } from './google-common.ts';

function appendQuery(uri: string, params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as Array<[string, string]>;
  const q = entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  const hashIdx = uri.indexOf('#');
  const base = hashIdx >= 0 ? uri.slice(0, hashIdx) : uri;
  const sep = base.includes('?') ? '&' : '?';
  return q ? `${base}${sep}${q}` : base;
}

interface AuthRequest {
  clientId: string;
  redirectUri: string;
  scopes: string[];
  state?: string;
  accessType?: string;
  prompt?: string;
  includeGranted: boolean;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  nonce?: string;
  loginHint?: string;
  responseMode?: string;
}

type Check = { ok: true; req: AuthRequest } | { ok: false; status: number; title: string; message: string; redirect?: string };

function validate(p: Record<string, string>): Check {
  const clientId = p['client_id'];
  if (!clientId || !googleClient(clientId)) {
    return { ok: false, status: 401, title: 'Error 401: invalid_client', message: 'The OAuth client was not found.' };
  }
  const redirectUri = p['redirect_uri'];
  if (!redirectUri || !redirectAllowed(redirectUri)) {
    return {
      ok: false,
      status: 400,
      title: 'Error 400: redirect_uri_mismatch',
      message: `You can't sign in to this app because it doesn't comply with Google's OAuth 2.0 policy. If you're the app developer, register the redirect URI in the Google Cloud Console. Request details: redirect_uri=${redirectUri ?? ''}`,
    };
  }
  const responseType = p['response_type'] ?? '';
  if (!responseType.split(' ').includes('code')) {
    return { ok: false, status: 400, title: 'Error 400: unsupported_response_type', message: `Unsupported response type: ${responseType}`, redirect: appendQuery(redirectUri, { error: 'unsupported_response_type', state: p['state'] }) };
  }
  const scopes = (p['scope'] ?? '').split(/\s+/).filter(Boolean);
  if (scopes.length === 0) return { ok: false, status: 400, title: 'Error 400: invalid_request', message: 'Missing required parameter: scope' };
  const invalid = scopes.filter((s) => !GOOGLE_SCOPE_INFO[s]);
  if (invalid.length > 0) {
    return { ok: false, status: 400, title: 'Error 400: invalid_scope', message: `Some requested scopes were invalid. {invalid=[${invalid.join(', ')}]}`, redirect: appendQuery(redirectUri, { error: 'invalid_scope', state: p['state'] }) };
  }
  const method = p['code_challenge_method'];
  if (p['code_challenge'] && method && method !== 'S256' && method !== 'plain') {
    return { ok: false, status: 400, title: 'Error 400: invalid_request', message: `Invalid code_challenge_method: ${method}` };
  }
  return {
    ok: true,
    req: {
      clientId,
      redirectUri,
      scopes,
      state: p['state'],
      accessType: p['access_type'],
      prompt: p['prompt'],
      includeGranted: p['include_granted_scopes'] === 'true',
      codeChallenge: p['code_challenge'],
      codeChallengeMethod: p['code_challenge'] ? (method ?? 'plain') : undefined,
      nonce: p['nonce'],
      loginHint: p['login_hint'],
      responseMode: p['response_mode'],
    },
  };
}

export function registerGoogleAccounts(f: FastifyInstance, app: App): void {
  const { store, scenarios } = app;

  const consentKey = (clientId: string, personaId: string) => `${clientId}:${personaId}`;

  const issueCode = (r: AuthRequest, persona: Persona, granted: string[]): string => {
    const code = googleCode();
    store.state.codes[code] = {
      code,
      kind: 'google',
      clientId: r.clientId,
      personaId: persona.id,
      scopes: granted,
      redirectUri: r.redirectUri,
      codeChallenge: r.codeChallenge ?? null,
      codeChallengeMethod: r.codeChallengeMethod ?? null,
      nonce: r.nonce ?? null,
      accessType: r.accessType ?? null,
      prompt: r.prompt ?? null,
      expiresAt: store.now() + 10 * MIN,
      used: false,
    };
    store.state.googleConsents[consentKey(r.clientId, persona.id)] = granted;
    store.touch();
    store.emit('oauth.code', { platform: 'google', personaId: persona.id, scopes: granted });
    return code;
  };

  const success = (reply: FastifyReply, r: AuthRequest, code: string, granted: string[]) =>
    reply.redirect(appendQuery(r.redirectUri, { state: r.state, code, scope: normalizeScopes(granted).join(' '), authuser: '0', prompt: 'consent' }), 302);

  const authorize = async (p: Record<string, string>, reply: FastifyReply) => {
    const v = validate(p);
    if (!v.ok) {
      if (v.redirect) return reply.redirect(v.redirect, 302);
      return reply.code(v.status).type('text/html; charset=utf-8').send(renderErrorPage('google', v.title, v.message));
    }
    const r = v.req;
    const creators = store.personas('creator').sort((a, b) => a.id.localeCompare(b.id));
    if (r.prompt === 'none') {
      const hinted = r.loginHint ? creators.find((c) => c.email === r.loginHint || c.googleSub === r.loginHint) : undefined;
      const prior = hinted ? store.state.googleConsents[consentKey(r.clientId, hinted.id)] : undefined;
      if (!hinted || !prior || !r.scopes.every((s) => prior.includes(s))) {
        return reply.redirect(appendQuery(r.redirectUri, { error: hinted ? 'consent_required' : 'login_required', state: r.state }), 302);
      }
      return success(reply, r, issueCode(r, hinted, r.scopes), r.scopes);
    }
    const html = renderConsent({
      platform: 'google',
      action: '/signin/oauth/consent',
      clientId: r.clientId,
      redirectHost: (() => {
        try {
          return new URL(r.redirectUri).host || r.redirectUri;
        } catch {
          return r.redirectUri;
        }
      })(),
      hiddenFields: {
        client_id: r.clientId,
        redirect_uri: r.redirectUri,
        response_type: 'code',
        scope: r.scopes.join(' '),
        state: r.state,
        access_type: r.accessType,
        prompt: r.prompt,
        include_granted_scopes: r.includeGranted ? 'true' : undefined,
        code_challenge: r.codeChallenge,
        code_challenge_method: r.codeChallengeMethod,
        nonce: r.nonce,
        login_hint: r.loginHint,
      },
      personas: creators.map((c) => ({
        id: c.id,
        name: c.name,
        subtitle: c.email,
        avatar: c.avatar,
        tag: c.yt ? `YouTube ${c.yt.handle}` : 'No YouTube channel',
      })),
      scopes: r.scopes.map((s) => ({
        scope: s,
        title: GOOGLE_SCOPE_INFO[s]?.title ?? s,
        description: GOOGLE_SCOPE_INFO[s]?.description ?? '',
        required: GOOGLE_SCOPE_INFO[s]?.required === true,
      })),
      scenarios: PRESETS.filter((s) => (s.platform === 'google' || s.platform === 'youtube') && s.scopes.includes('personaId')).map((s) => ({ id: s.id, title: s.title })),
      loginHint: r.loginHint ?? null,
    });
    return reply.type('text/html; charset=utf-8').header('cache-control', 'no-store').send(html);
  };

  f.get('/o/oauth2/v2/auth', async (req, reply) => authorize(qs(req), reply));
  f.get('/o/oauth2/auth', async (req, reply) => authorize(qs(req), reply));
  f.post('/o/oauth2/v2/auth', async (req, reply) => authorize({ ...qs(req), ...form(req) }, reply));

  f.post('/signin/oauth/consent', async (req, reply) => {
    const p = form(req);
    const granted = multi(req, 'granted');
    const v = validate(p);
    if (!v.ok) return reply.code(v.status).type('text/html; charset=utf-8').send(renderErrorPage('google', v.title, v.message));
    const r = v.req;
    if (p['decision'] !== 'allow') return reply.redirect(appendQuery(r.redirectUri, { error: 'access_denied', state: r.state }), 302);
    const persona = store.persona(p['persona']);
    if (!persona || persona.kind !== 'creator') {
      return reply.code(400).type('text/html; charset=utf-8').send(renderErrorPage('google', 'Choose an account', 'No account was selected.'));
    }
    const scenario = p['scenario'];
    if (scenario && PRESETS.some((s) => s.id === scenario)) scenarios.activate({ preset: scenario, scope: { personaId: persona.id } });
    let scopes = r.scopes.filter((s) => granted.includes(s) || GOOGLE_SCOPE_INFO[s]?.required === true);
    if (r.includeGranted) {
      const prior = store.state.googleConsents[consentKey(r.clientId, persona.id)] ?? [];
      scopes = [...new Set([...prior, ...scopes])];
    }
    return success(reply, r, issueCode(r, persona, scopes), scopes);
  });

  f.get('/.well-known/openid-configuration', async (req, reply) => {
    const accounts = originFor(req.hx.vh, 'g-accounts');
    const oauth2 = originFor(req.hx.vh, 'g-oauth2');
    const apis = originFor(req.hx.vh, 'g-apis');
    return reply.header('cache-control', 'public, max-age=3600').send({
      issuer: config.googleIssuer,
      authorization_endpoint: `${accounts}/o/oauth2/v2/auth`,
      device_authorization_endpoint: `${oauth2}/device/code`,
      token_endpoint: `${oauth2}/token`,
      userinfo_endpoint: `${apis}/oauth2/v3/userinfo`,
      revocation_endpoint: `${oauth2}/revoke`,
      jwks_uri: `${apis}/oauth2/v3/certs`,
      response_types_supported: ['code', 'token', 'id_token', 'code token', 'code id_token', 'token id_token', 'code token id_token', 'none'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
      scopes_supported: ['openid', 'email', 'profile'],
      token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
      claims_supported: ['aud', 'email', 'email_verified', 'exp', 'family_name', 'given_name', 'iat', 'iss', 'name', 'picture', 'sub'],
      code_challenge_methods_supported: ['plain', 'S256'],
      grant_types_supported: ['authorization_code', 'refresh_token', 'urn:ietf:params:oauth:grant-type:device_code', 'urn:ietf:params:oauth:grant-type:jwt-bearer'],
    });
  });

  f.get('/', async (_req, reply) =>
    reply
      .type('text/html; charset=utf-8')
      .send(
        layout(
          'Google Accounts',
          `<div class="header"><div class="brand"><span class="brand-mark">G</span>Google Account</div><span class="badge-emu">Local emulator</span></div><section class="card xl"><p class="display">Google <em>OAuth</em> emulator</p><p class="muted">Consent at <span class="mono">/o/oauth2/v2/auth</span>, discovery at <span class="mono">/.well-known/openid-configuration</span>.</p></section>`,
        ),
      ),
  );
}
