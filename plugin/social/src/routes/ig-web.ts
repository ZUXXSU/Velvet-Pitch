import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { igClient, redirectAllowed } from '../config.ts';
import type { App } from '../context.ts';
import { followersAt } from '../engine/growth.ts';
import { PRESETS } from '../engine/scenarios.ts';
import { feedFor, publiclyVisible } from '../engine/visibility.ts';
import { form, multi, qs } from '../lib/http.ts';
import { igCode } from '../lib/ids.ts';
import { HOUR } from '../lib/time.ts';
import { esc, fmtNum, layout } from '../pages/velvet.ts';
import { IG_SCOPE_INFO, personaTag, renderConsent, renderErrorPage } from '../pages/consent.ts';
import type { Media } from '../types.ts';
import { imageUrl, permalink, publicCounts } from './serial.ts';

function parseScopes(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function appendParams(uri: string, params: Record<string, string | undefined>, fragment?: string): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as Array<[string, string]>;
  const q = entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v).replace(/%20/g, '+')}`).join('&');
  const hashIdx = uri.indexOf('#');
  const base = hashIdx >= 0 ? uri.slice(0, hashIdx) : uri;
  const sep = base.includes('?') ? (base.endsWith('?') || base.endsWith('&') ? '' : '&') : '?';
  return `${base}${q ? sep + q : ''}${fragment !== undefined ? `#${fragment}` : ''}`;
}

interface Validated {
  ok: true;
  clientId: string;
  redirectUri: string;
  scopes: string[];
  state: string | undefined;
}

function validate(p: Record<string, string>): Validated | { ok: false; title: string; message: string } {
  const clientId = p['client_id'];
  if (!clientId || !igClient(clientId)) {
    return { ok: false, title: 'Invalid Request', message: 'Invalid Request: Request parameters are invalid: Invalid platform app' };
  }
  const redirectUri = p['redirect_uri'];
  if (!redirectUri || !redirectAllowed(redirectUri)) {
    return { ok: false, title: 'Invalid redirect_uri', message: 'Invalid redirect_uri. Make sure the URI is added to Valid OAuth Redirect URIs for this app.' };
  }
  if ((p['response_type'] ?? 'code') !== 'code') {
    return { ok: false, title: 'Invalid Request', message: `Invalid Request: response_type must be "code", got "${p['response_type']}"` };
  }
  const scopes = parseScopes(p['scope']);
  const unknown = scopes.filter((s) => !IG_SCOPE_INFO[s]);
  if (scopes.length === 0 || unknown.length > 0) {
    return { ok: false, title: 'Invalid Scopes', message: `Invalid Scopes: ${unknown.length > 0 ? unknown.join(', ') : '(none requested)'}` };
  }
  return { ok: true, clientId, redirectUri, scopes, state: p['state'] };
}

function notFoundPage(reply: FastifyReply): FastifyReply {
  const body = `<div class="header"><div class="brand"><span class="brand-mark">IG</span>Instagram</div><span class="badge-emu">Local emulator</span></div>
<section class="card xl"><p class="h1">Sorry, this page isn't available.</p><p class="muted">The link you followed may be broken, or the page may have been removed.</p></section>`;
  return reply.code(404).type('text/html; charset=utf-8').send(layout('Page not found • Instagram', body));
}

export function registerIgWeb(f: FastifyInstance, app: App): void {
  const { store, scenarios } = app;

  f.get('/', async (_req, reply) => {
    const body = `<div class="header"><div class="brand"><span class="brand-mark">IG</span>Instagram</div><span class="badge-emu">Local emulator</span></div>
<section class="card xl"><p class="display">Instagram <em>emulator</em></p><p class="muted">Consent at <span class="mono">/oauth/authorize</span>, public pages at <span class="mono">/p/{shortcode}/</span> and <span class="mono">/reel/{shortcode}/</span>.</p></section>`;
    return reply.type('text/html; charset=utf-8').send(layout('Instagram', body));
  });

  f.get('/oauth/authorize', async (req, reply) => {
    const p = qs(req);
    const v = validate(p);
    if (!v.ok) return reply.code(400).type('text/html; charset=utf-8').send(renderErrorPage('instagram', v.title, v.message));
    const personas = store
      .personas('creator')
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((persona) => ({
        id: persona.id,
        name: persona.name,
        subtitle: `@${persona.igUsername}`,
        avatar: persona.avatar,
        tag: personaTag(followersAt(persona, store.now()), persona.accountType, persona.city),
      }));
    const html = renderConsent({
      platform: 'instagram',
      action: '/oauth/authorize/consent',
      clientId: v.clientId,
      redirectHost: (() => {
        try {
          return new URL(v.redirectUri).host || v.redirectUri;
        } catch {
          return v.redirectUri;
        }
      })(),
      hiddenFields: {
        client_id: v.clientId,
        redirect_uri: v.redirectUri,
        response_type: 'code',
        scope: v.scopes.join(','),
        state: v.state,
      },
      personas,
      scopes: v.scopes.map((s) => ({ scope: s, title: IG_SCOPE_INFO[s]?.title ?? s, description: IG_SCOPE_INFO[s]?.description ?? '', required: s === 'instagram_business_basic' })),
      scenarios: PRESETS.filter((s) => s.platform === 'instagram' && s.scopes.includes('personaId')).map((s) => ({ id: s.id, title: s.title })),
    });
    return reply.type('text/html; charset=utf-8').header('cache-control', 'no-store').send(html);
  });

  f.post('/oauth/authorize/consent', async (req: FastifyRequest, reply) => {
    const p = form(req);
    const granted = multi(req, 'granted');
    const v = validate(p);
    if (!v.ok) return reply.code(400).type('text/html; charset=utf-8').send(renderErrorPage('instagram', v.title, v.message));
    if (p['decision'] !== 'allow') {
      return reply.redirect(
        appendParams(v.redirectUri, { error: 'access_denied', error_reason: 'user_denied', error_description: 'The user denied your request.', state: v.state }, '_'),
        302,
      );
    }
    const persona = store.persona(p['persona']);
    if (!persona || persona.kind !== 'creator') {
      return reply.code(400).type('text/html; charset=utf-8').send(renderErrorPage('instagram', 'Choose an account', 'No persona was selected.'));
    }
    if (persona.accountType === 'PERSONAL') {
      return reply.redirect(
        appendParams(
          v.redirectUri,
          {
            error: 'access_denied',
            error_reason: 'account_type_not_supported',
            error_description: 'Personal accounts cannot be used with Instagram API with Instagram login. Switch to a professional account.',
            state: v.state,
          },
          '_',
        ),
        302,
      );
    }
    const scenario = p['scenario'];
    if (scenario && PRESETS.some((s) => s.id === scenario)) scenarios.activate({ preset: scenario, scope: { personaId: persona.id } });
    const scopes = v.scopes.filter((s) => granted.includes(s) || s === 'instagram_business_basic');
    const code = igCode();
    store.state.codes[code] = {
      code,
      kind: 'ig',
      clientId: v.clientId,
      personaId: persona.id,
      scopes,
      redirectUri: v.redirectUri,
      codeChallenge: null,
      codeChallengeMethod: null,
      nonce: null,
      accessType: null,
      prompt: null,
      expiresAt: store.now() + HOUR,
      used: false,
    };
    store.touch();
    store.emit('oauth.code', { platform: 'instagram', personaId: persona.id, scopes });
    return reply.redirect(appendParams(v.redirectUri, { code, state: v.state }, '_'), 302);
  });

  const postPage = async (req: FastifyRequest, reply: FastifyReply) => {
    const code = String((req.params as Record<string, string>)['code'] ?? '');
    const m: Media | undefined = store.mediaByShortcode(code);
    if (!m || !publiclyVisible(app, m)) return notFoundPage(reply);
    const owner = store.persona(m.ownerId);
    if (!owner) return notFoundPage(reply);
    const counts = publicCounts(app, m);
    const date = new Date(m.publishedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const short = m.caption.split('\n')[0]?.slice(0, 80) ?? '';
    const desc = `${counts.likes.toLocaleString('en-US')} likes, ${counts.comments.toLocaleString('en-US')} comments - ${owner.igUsername} on ${date}: "${m.caption.replace(/\s+/g, ' ').slice(0, 140)}"`;
    const head = `<meta property="og:site_name" content="Instagram">
<meta property="og:type" content="${m.productType === 'REELS' ? 'video.other' : 'article'}">
<meta property="og:title" content="${esc(`${owner.name} on Instagram: "${short}"`)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(imageUrl(m.shortcode, 1080, 1080))}">
<meta property="og:url" content="${esc(permalink(m))}">
<meta property="al:ios:url" content="instagram://media?id=${esc(m.legacyPk)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${esc(permalink(m))}">`;
    const body = `<div class="header"><a class="icon-btn" href="/${esc(owner.igUsername)}/" aria-label="Profile">←</a><h2>${m.productType === 'REELS' ? 'Reel' : 'Post'}</h2><span class="badge-emu">Local emulator</span></div>
<section class="card xl">
<div class="row" style="margin-bottom:12px"><img src="${esc(owner.avatar)}" alt="" style="width:44px;height:44px;border-radius:50%;object-fit:cover"><div><div class="title">${esc(owner.igUsername)}</div><div class="caption">${esc(owner.name)} · ${esc(date)}</div></div></div>
<img class="media-img" src="${esc(imageUrl(m.shortcode, 1080, 1080))}" alt="">
<div class="row" style="margin-top:12px"><span class="stat-pill">♥ ${fmtNum(counts.likes)}</span><span class="stat-pill">💬 ${fmtNum(counts.comments)}</span>${m.productType === 'REELS' ? `<span class="stat-pill">▶ ${fmtNum(counts.views)}</span>` : ''}${m.sponsored ? '<span class="chip">Paid partnership</span>' : ''}</div>
<p style="white-space:pre-wrap">${esc(m.caption)}</p>
<p class="caption mono">shortcode ${esc(m.shortcode)} · media id ${esc(m.id)} · legacy ${esc(m.legacyPk)}</p>
</section>`;
    return reply.type('text/html; charset=utf-8').send(layout(`${owner.name} on Instagram`, body, { head }));
  };

  for (const prefix of ['p', 'reel', 'reels', 'tv']) {
    f.get(`/${prefix}/:code`, postPage);
    f.get(`/${prefix}/:code/*`, postPage);
  }

  f.get('/:username', async (req, reply) => {
    const username = String((req.params as Record<string, string>)['username'] ?? '');
    const p = store.personaByUsername(username);
    if (!p || p.ageGated) return notFoundPage(reply);
    const media = feedFor(app, p.id).filter((m) => publiclyVisible(app, m)).slice(0, 24);
    const head = `<meta property="og:title" content="${esc(`${p.name} (@${p.igUsername}) • Instagram photos and videos`)}">
<meta property="og:description" content="${esc(`${fmtNum(followersAt(p, store.now()))} Followers, ${p.followsCount} Following, ${media.length} Posts - See Instagram photos and videos from ${p.name} (@${p.igUsername})`)}">
<meta property="og:image" content="${esc(p.avatar)}">`;
    const grid = media
      .map((m) => `<a href="/${m.productType === 'REELS' ? 'reel' : 'p'}/${esc(m.shortcode)}/"><img class="media-img" src="${esc(imageUrl(m.shortcode, 400, 400))}" alt="" loading="lazy"></a>`)
      .join('');
    const body = `<div class="header"><div class="brand"><span class="brand-mark">IG</span>Instagram</div><span class="badge-emu">Local emulator</span></div>
<section class="card xl"><div class="row"><img src="${esc(p.avatar)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover"><div><p class="title">${esc(p.igUsername)}</p><p class="caption">${esc(p.name)} · ${esc(p.bio)}</p></div></div>
<div class="row" style="margin-top:12px"><span class="stat-pill">${fmtNum(followersAt(p, store.now()))} followers</span><span class="stat-pill">${p.followsCount} following</span><span class="chip">${esc(p.accountType)}</span></div></section>
<section style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${grid}</section>`;
    return reply.type('text/html; charset=utf-8').send(layout(`${p.name} (@${p.igUsername})`, body, { head }));
  });

}
