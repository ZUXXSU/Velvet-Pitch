import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { fbClient } from '../config.ts';
import type { App } from '../context.ts';
import { normalizeTag, registerHashtag, touchHashtag, windowFor } from '../engine/hashtags.ts';
import { userInsights } from '../engine/insights.ts';
import { issueToken, isExpired } from '../engine/tokens.ts';
import { canOwnerRead, feedFor, isPersonal, publiclyVisible } from '../engine/visibility.ts';
import { type FieldNode, GE, GraphError, parseFields, pick, qs, type Resolver } from '../lib/http.ts';
import { cursor, fbToken } from '../lib/ids.ts';
import { HOUR } from '../lib/time.ts';
import type { Media, Persona, Token } from '../types.ts';
import { applyThrottles, type GraphAuth, graphAuth, limitParam, pageByCursor, pagingBlock, rawToken } from './graph-common.ts';
import { mediaResolvers, publicCounts, userResolvers } from './serial.ts';

const FB_KINDS = ['fb_user', 'fb_page'] as const;

function discoveryNotFound(username: string): GraphError {
  return new GraphError(400, 110, 'Invalid user id', 2207013, 'OAuthException', {
    is_transient: false,
    error_user_title: 'Cannot find User',
    error_user_msg: `The user with username: ${username} cannot be found.`,
  });
}

function parseAppToken(raw: string): { id: string; secret: string } | null {
  const idx = raw.indexOf('|');
  if (idx <= 0) return null;
  const id = raw.slice(0, idx);
  const secret = raw.slice(idx + 1);
  const client = fbClient(id);
  return client && client.secret === secret ? { id, secret } : null;
}

export function registerFbGraph(f: FastifyInstance, app: App): void {
  const { store } = app;

  const pageTokenFor = (p: Persona, parent: Token): Token => {
    const existing = Object.values(store.state.tokens).find((t) => t.kind === 'fb_page' && t.personaId === p.id && !t.revoked);
    if (existing) return existing;
    return issueToken(store, { kind: 'fb_page', token: fbToken(), clientId: parent.clientId, personaId: p.id, scopes: parent.scopes, ttlSec: null, parent: parent.token });
  };

  const authorize = (req: FastifyRequest, reply: FastifyReply): GraphAuth => {
    const auth = graphAuth(app, req, [...FB_KINDS]);
    applyThrottles(app, req, reply, auth, 'fb');
    return auth;
  };

  const requireUserId = (auth: GraphAuth, userId: string | undefined): void => {
    if (!userId) throw GE.param('(#100) The parameter user_id is required');
    if (userId !== auth.persona.igUserId) throw GE.permission('(#10) The user must be an admin of the Page connected to this Instagram professional account.');
  };

  const hashtagMediaNode = (m: Media, fields: FieldNode[]) => {
    const r = mediaResolvers(app, m, { context: 'hashtag' });
    delete r['username'];
    return pick(fields, r, 'ShadowIGMedia', m.id, ['id']);
  };

  const discoveryMediaNode = (m: Media, fields: FieldNode[]) => pick(fields, mediaResolvers(app, m, { context: 'discovery' }), 'ShadowIGMedia', m.id, ['id']);

  const businessDiscovery = (node: FieldNode) => {
    const username = node.mods['username'];
    if (!username) throw GE.param('(#100) business_discovery requires the username() modifier');
    const target = store.personaByUsername(username);
    if (!target || target.ageGated || isPersonal(app, target) || target.kind === 'house') throw discoveryNotFound(username);
    const base = userResolvers(app, target, false);
    delete base['user_id'];
    delete base['account_type'];
    const available: Record<string, Resolver> = {
      ...base,
      media: (mediaNode) => {
        const list = feedFor(app, target.id).filter((m) => publiclyVisible(app, m));
        const page = pageByCursor(list, { limit: mediaNode.mods['limit'] ?? '', after: mediaNode.mods['after'] ?? '', before: mediaNode.mods['before'] ?? '' }, 25, 100);
        const out: Record<string, unknown> = { data: page.items.map((m) => discoveryMediaNode(m, mediaNode.children ?? [])) };
        if (page.before || page.after) out['paging'] = { cursors: { before: page.before, after: page.after } };
        return out;
      },
    };
    store.emit('business_discovery', { username: target.igUsername });
    return pick(node.children ?? [], available, 'IGUser', target.igUserId, ['id']);
  };

  const igUserNode = (p: Persona, fields: FieldNode[]) => {
    const available: Record<string, Resolver> = {
      ...userResolvers(app, p, false),
      business_discovery: (node) => businessDiscovery(node),
      media: (node) => {
        const limit = limitParam(node.mods['limit'], 25, 100);
        return { data: feedFor(app, p.id).slice(0, limit).map((m) => pick(node.children ?? [], mediaResolvers(app, m, { context: 'owner' }), 'IGMedia', m.id, ['id'])) };
      },
    };
    delete available['user_id'];
    return pick(fields, available, 'IGUser', p.igUserId, ['id']);
  };

  const pageNode = (p: Persona, fields: FieldNode[]) =>
    pick(
      fields,
      {
        id: () => p.pageId,
        name: () => `${p.name} Page`,
        category: () => 'Media',
        fan_count: () => Math.round(p.followersBase * 0.4),
        followers_count: () => Math.round(p.followersBase * 0.42),
        link: () => `https://www.facebook.com/${p.pageId}`,
        instagram_business_account: (node) => igUserNode(p, node.children ?? [{ name: 'id', mods: {}, children: null }]),
        connected_instagram_account: (node) => igUserNode(p, node.children ?? [{ name: 'id', mods: {}, children: null }]),
      },
      'Page',
      p.pageId ?? '',
      ['id', 'name'],
    );

  f.get('/oauth/access_token', async (req, reply) => {
    const q = qs(req);
    const client = fbClient(q['client_id']);
    if (!client) throw new GraphError(400, 101, 'Error validating application. Invalid application ID.');
    if (client.secret !== q['client_secret']) throw new GraphError(400, 1, 'Error validating client secret.');
    const grant = q['grant_type'] ?? (q['code'] ? 'authorization_code' : '');
    if (grant === 'client_credentials') return reply.send({ access_token: `${client.id}|${client.secret}`, token_type: 'bearer' });
    if (grant === 'fb_exchange_token') {
      const t = store.token(q['fb_exchange_token']);
      if (!t || t.kind !== 'fb_user') throw GE.badToken();
      if (t.revoked) throw GE.revoked();
      if (isExpired(t, store.now())) throw GE.expired('the past', 'now');
      const long = issueToken(store, { kind: 'fb_user', token: fbToken(), clientId: client.id, personaId: t.personaId, scopes: t.scopes, ttlSec: 5183999, subject: t.subject });
      return reply.send({ access_token: long.token, token_type: 'bearer', expires_in: 5183999 });
    }
    if (grant === 'authorization_code') throw new GraphError(400, 100, 'Invalid verification code format.', 36008);
    throw GE.param('(#100) Unsupported grant_type');
  });

  f.get('/debug_token', async (req, reply) => {
    const q = qs(req);
    const access = rawToken(req);
    if (!access) throw GE.missingToken();
    const appTok = parseAppToken(access);
    const userTok = appTok ? null : store.token(access);
    if (!appTok && (!userTok || userTok.revoked || isExpired(userTok, store.now()))) {
      throw new GraphError(400, 100, '(#100) You must provide an app access token, or a user access token that is an owner or developer of the app');
    }
    const input = q['input_token'];
    if (!input) throw GE.param('(#100) The parameter input_token is required');
    const t = store.token(input);
    const now = store.now();
    if (!t) {
      return reply.send({ data: { is_valid: false, error: { code: 190, message: 'Invalid OAuth access token.' }, scopes: [] } });
    }
    const persona = store.persona(t.personaId);
    const valid = !t.revoked && !isExpired(t, now);
    const data: Record<string, unknown> = {
      app_id: t.clientId,
      type: t.kind === 'fb_page' ? 'PAGE' : t.kind === 'fb_app' ? 'APP' : 'USER',
      application: t.clientId,
      data_access_expires_at: Math.floor((t.issuedAt + 90 * 24 * HOUR) / 1000),
      expires_at: t.expiresAt === null ? 0 : Math.floor(t.expiresAt / 1000),
      is_valid: valid,
      issued_at: Math.floor(t.issuedAt / 1000),
      scopes: t.scopes,
      granular_scopes: t.scopes
        .filter((s) => s.startsWith('instagram') || s.startsWith('pages'))
        .map((scope) => ({ scope, target_ids: [scope.startsWith('pages') ? persona?.pageId : persona?.igUserId].filter(Boolean) })),
      user_id: t.kind.startsWith('ig') ? persona?.igUserId : persona?.fbUserId,
    };
    if (t.kind === 'fb_page' && persona?.pageId) data['profile_id'] = persona.pageId;
    if (!valid) {
      data['error'] = t.revoked
        ? { code: 190, subcode: t.revokedReason === 'deauthorized' ? 458 : 460, message: 'Error validating access token: The session has been invalidated.' }
        : { code: 190, subcode: 463, message: 'Error validating access token: Session has expired.' };
    }
    return reply.send({ data });
  });

  f.get('/ig_hashtag_search', async (req, reply) => {
    const auth = authorize(req, reply);
    const q = qs(req);
    requireUserId(auth, q['user_id']);
    const tag = normalizeTag(q['q']);
    if (!tag) throw new GraphError(400, 100, '(#100) Param q must be a valid hashtag (no spaces, no emoji, no special characters).');
    const err = touchHashtag(store, auth.persona.igUserId, tag);
    if (err) {
      req.hx.scenario = 'hashtag_cap';
      throw err;
    }
    return reply.send({ data: [{ id: registerHashtag(store, tag) }] });
  });

  const meNode = (auth: GraphAuth, fields: FieldNode[]) =>
    pick(
      fields,
      {
        id: () => auth.persona.fbUserId,
        name: () => auth.persona.name,
        email: () => auth.persona.email,
        accounts: () => ({ data: auth.persona.pageId ? [{ id: auth.persona.pageId, name: `${auth.persona.name} Page` }] : [] }),
      },
      'User',
      auth.persona.fbUserId,
      ['id', 'name'],
    );

  const getNode = async (req: FastifyRequest, reply: FastifyReply, id: string) => {
    const auth = authorize(req, reply);
    const fields = parseFields(qs(req)['fields']);
    const p = auth.persona;
    if (id === 'me' || id === p.fbUserId) {
      if (auth.token.kind === 'fb_page' && p.pageId) return reply.send(pageNode(p, fields));
      return reply.send(meNode(auth, fields));
    }
    if (id === p.igUserId) return reply.send(igUserNode(p, fields));
    if (p.pageId && id === p.pageId) return reply.send(pageNode(p, fields));
    const tag = store.state.hashtagNames[id];
    if (tag) return reply.send(pick(fields, { id: () => id, name: () => tag }, 'IGHashtag', id, ['id', 'name']));
    const m = store.media(id);
    if (m && canOwnerRead(app, p.id, m)) return reply.send(pick(fields, mediaResolvers(app, m, { context: 'owner' }), 'IGMedia', m.id, ['id']));
    throw GE.unsupportedGet(id);
  };

  f.get('/me', async (req, reply) => getNode(req, reply, 'me'));
  f.get('/:id', async (req, reply) => getNode(req, reply, String((req.params as Record<string, string>)['id'])));

  f.get('/:id/:edge', async (req, reply) => {
    const { id, edge } = req.params as Record<string, string>;
    const nodeId = id as string;
    const auth = authorize(req, reply);
    const q = qs(req);
    const fields = parseFields(q['fields']);
    const p = auth.persona;

    if ((nodeId === 'me' || nodeId === p.fbUserId) && edge === 'accounts') {
      if (!p.pageId) return reply.send({ data: [] });
      const pt = pageTokenFor(p, auth.token);
      const entry = {
        access_token: pt.token,
        category: 'Media',
        category_list: [{ id: '2211', name: 'Media' }],
        name: `${p.name} Page`,
        id: p.pageId,
        tasks: ['ADVERTISE', 'ANALYZE', 'CREATE_CONTENT', 'MESSAGING', 'MODERATE', 'MANAGE'],
      };
      const base = fields.length > 0 ? { ...pageNode(p, fields), access_token: pt.token } : entry;
      return reply.send({ data: [base], paging: { cursors: { before: cursor(p.pageId), after: cursor(p.pageId) } } });
    }

    const tag = store.state.hashtagNames[nodeId];
    if (tag && (edge === 'top_media' || edge === 'recent_media')) {
      requireUserId(auth, q['user_id']);
      const err = touchHashtag(store, p.igUserId, tag);
      if (err) throw err;
      store.materializePublicPosts();
      const now = store.now();
      let list = store.mediaByTag(tag).filter((m) => {
        if (!publiclyVisible(app, m)) return false;
        const owner = store.persona(m.ownerId);
        return owner !== undefined && !isPersonal(app, owner);
      });
      if (edge === 'recent_media') {
        list = list.filter((m) => now - m.publishedAt <= 24 * HOUR).sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 50);
      } else {
        list = list
          .map((m) => ({ m, score: (() => {
            const c = publicCounts(app, m);
            return c.likes + c.comments * 3;
          })() }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 50)
          .map((x) => x.m);
      }
      const page = pageByCursor(list, q, 25, 50);
      const body: Record<string, unknown> = { data: page.items.map((m) => hashtagMediaNode(m, fields)) };
      const paging = pagingBlock(req, 'fb-graph', `/${nodeId}/${edge}`, page);
      if (paging) body['paging'] = paging;
      return reply.send(body);
    }

    if (nodeId === p.igUserId) {
      switch (edge) {
        case 'recently_searched_hashtags': {
          const limit = limitParam(q['limit'], 25, 30);
          return reply.send({ data: windowFor(store, p.igUserId).slice(0, limit).map((h) => ({ id: h.hashtagId, name: h.tag })) });
        }
        case 'media': {
          const page = pageByCursor(feedFor(app, p.id), q, 25, 100);
          const body: Record<string, unknown> = {
            data: page.items.map((m) => pick(fields, mediaResolvers(app, m, { context: 'owner' }), 'IGMedia', m.id, ['id'])),
          };
          const paging = pagingBlock(req, 'fb-graph', `/${nodeId}/media`, page);
          if (paging) body['paging'] = paging;
          return reply.send(body);
        }
        case 'insights':
          return reply.send({ data: userInsights(app, p, q) });
        case 'tags':
        case 'stories':
        case 'live_media':
        case 'mentioned_media':
          return reply.send({ data: [] });
        default:
          throw GE.nonexistingField(edge as string, 'IGUser');
      }
    }
    if (tag) throw GE.nonexistingField(edge as string, 'IGHashtag');
    throw GE.unsupportedGet(nodeId);
  });
}
