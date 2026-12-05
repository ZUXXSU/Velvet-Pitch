import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { igClient } from '../config.ts';
import type { App } from '../context.ts';
import { fakeComments } from '../engine/comments.ts';
import { mediaInsights, userInsights } from '../engine/insights.ts';
import { issueToken, isExpired } from '../engine/tokens.ts';
import { activeStories, canOwnerRead, feedFor, isPersonal } from '../engine/visibility.ts';
import { type FieldNode, GE, GraphError, parseFields, pick, qs, type Resolver } from '../lib/http.ts';
import { igToken } from '../lib/ids.ts';
import { DAY, fbExpiryText, graphTime } from '../lib/time.ts';
import type { Media, Persona } from '../types.ts';
import { applyThrottles, type GraphAuth, graphAuth, limitParam, pageByCursor, pagingBlock, rawToken } from './graph-common.ts';
import { imageUrl, mediaResolvers, publicCounts, userResolvers } from './serial.ts';

const LONG_TTL_SEC = 5183944;
const IG_KINDS = ['ig_short', 'ig_long'] as const;

function requireScope(auth: GraphAuth, scope: string): void {
  if (!auth.token.scopes.includes(scope)) {
    throw GE.permission(`(#10) Application does not have permission for this action. Missing permission: ${scope}`);
  }
}

export function registerIgGraph(f: FastifyInstance, app: App): void {
  const { store, scenarios } = app;

  const mediaNode = (m: Media, fields: FieldNode[]) => pick(fields, mediaResolvers(app, m, { context: 'owner' }), 'Media', m.id, ['id']);

  const userNode = (p: Persona, fields: FieldNode[]) => {
    const available: Record<string, Resolver> = {
      ...userResolvers(app, p, true),
      media: (node) => {
        const limit = limitParam(node.mods['limit'], 25, 100);
        const list = feedFor(app, p.id).slice(0, limit);
        return { data: list.map((m) => mediaNode(m, node.children ?? [])) };
      },
      stories: (node) => ({ data: activeStories(app, p.id).map((m) => mediaNode(m, node.children ?? [])) }),
    };
    return pick(fields, available, 'User', p.appScopedId, ['id']);
  };

  const ownMedia = (auth: GraphAuth, id: string): Media => {
    const m = store.media(id);
    if (!m || !canOwnerRead(app, auth.persona.id, m)) throw GE.unsupportedGet(id);
    return m;
  };

  const isSelf = (auth: GraphAuth, id: string) => id === 'me' || id === auth.persona.igUserId || id === auth.persona.appScopedId;

  f.get('/access_token', async (req, reply) => {
    const q = qs(req);
    if (q['grant_type'] !== 'ig_exchange_token') throw GE.param('(#100) Unsupported grant_type. Expected ig_exchange_token.');
    const raw = rawToken(req);
    if (!raw) throw GE.missingToken();
    if (!q['client_secret']) throw GE.param('(#100) Missing client_secret parameter.');
    const t = store.token(raw);
    if (!t || (t.kind !== 'ig_short' && t.kind !== 'ig_long')) throw GE.badToken();
    req.hx.personaId = t.personaId;
    req.hx.tokenKind = t.kind;
    const client = igClient(t.clientId);
    if (!client || client.secret !== q['client_secret']) throw new GraphError(400, 101, 'Error validating client secret.');
    if (t.revoked) throw GE.revoked();
    const now = store.now();
    const expRule = scenarios.take('ig.token_expired', { personaId: t.personaId, token: t.token });
    if (expRule || isExpired(t, now)) throw GE.expired(fbExpiryText(t.expiresAt ?? now), fbExpiryText(now));
    if (t.kind === 'ig_long') throw GE.param('(#100) The access token provided is already a long-lived token.');
    const long = issueToken(store, {
      kind: 'ig_long',
      token: igToken(),
      clientId: t.clientId,
      personaId: t.personaId,
      scopes: t.scopes,
      ttlSec: LONG_TTL_SEC,
      parent: null,
    });
    store.emit('oauth.token', { platform: 'instagram', kind: long.kind, personaId: long.personaId });
    return reply.send({ access_token: long.token, token_type: 'bearer', expires_in: LONG_TTL_SEC });
  });

  f.get('/refresh_access_token', async (req, reply) => {
    const q = qs(req);
    if (q['grant_type'] !== 'ig_refresh_token') throw GE.param('(#100) Unsupported grant_type. Expected ig_refresh_token.');
    const raw = rawToken(req);
    if (!raw) throw GE.missingToken();
    const t = store.token(raw);
    if (!t || (t.kind !== 'ig_long' && t.kind !== 'ig_short')) throw GE.badToken();
    req.hx.personaId = t.personaId;
    req.hx.tokenKind = t.kind;
    if (t.revoked) throw t.revokedReason === 'deauthorized' ? GE.deauthorized(t.clientId) : GE.revoked();
    const now = store.now();
    const ctx = { personaId: t.personaId, token: t.token };
    const expRule = scenarios.take('ig.token_expired', ctx);
    if (expRule || isExpired(t, now)) {
      if (expRule) req.hx.scenario = expRule.preset;
      throw GE.expired(fbExpiryText(t.expiresAt ?? now), fbExpiryText(now));
    }
    if (t.kind === 'ig_short') throw GE.param('(#100) Short-lived tokens cannot be refreshed. Exchange it for a long-lived token first.');
    const earlyRule = scenarios.take('ig.refresh_too_early', ctx);
    if (earlyRule || now - t.issuedAt < DAY) {
      if (earlyRule) req.hx.scenario = earlyRule.preset;
      throw GE.param('(#100) Long-lived tokens can only be refreshed once they are at least 24 hours old.');
    }
    const next = issueToken(store, {
      kind: 'ig_long',
      token: igToken(),
      clientId: t.clientId,
      personaId: t.personaId,
      scopes: t.scopes,
      ttlSec: LONG_TTL_SEC,
      parent: null,
    });
    store.emit('oauth.token', { platform: 'instagram', kind: 'ig_long_refreshed', personaId: next.personaId });
    return reply.send({ access_token: next.token, token_type: 'bearer', expires_in: LONG_TTL_SEC, permissions: t.scopes.join(',') });
  });

  const authorize = (req: FastifyRequest, reply: FastifyReply): GraphAuth => {
    const auth = graphAuth(app, req, [...IG_KINDS]);
    applyThrottles(app, req, reply, auth, 'ig');
    requireScope(auth, 'instagram_business_basic');
    return auth;
  };

  const getNode = async (req: FastifyRequest, reply: FastifyReply, id: string) => {
    const auth = authorize(req, reply);
    const fields = parseFields(qs(req)['fields']);
    if (isSelf(auth, id)) return reply.send(userNode(auth.persona, fields));
    if (store.persona(id)) throw GE.unsupportedGet(id);
    const m = ownMedia(auth, id);
    return reply.send(mediaNode(m, fields));
  };

  f.get('/me', async (req, reply) => getNode(req, reply, 'me'));
  f.get('/:id', async (req, reply) => getNode(req, reply, String((req.params as Record<string, string>)['id'])));

  f.get('/:id/:edge', async (req, reply) => {
    const { id, edge } = req.params as Record<string, string>;
    const auth = authorize(req, reply);
    const q = qs(req);
    const fields = parseFields(q['fields']);
    const now = store.now();
    const p = auth.persona;

    if (isSelf(auth, id as string)) {
      switch (edge) {
        case 'media': {
          const page = pageByCursor(feedFor(app, p.id), q, 25, 100);
          const body: Record<string, unknown> = { data: page.items.map((m) => mediaNode(m, fields)) };
          const paging = pagingBlock(req, 'ig-graph', `/${id}/media`, page);
          if (paging) body['paging'] = paging;
          return reply.send(body);
        }
        case 'stories': {
          const page = pageByCursor(activeStories(app, p.id), q, 25, 100);
          const body: Record<string, unknown> = { data: page.items.map((m) => mediaNode(m, fields)) };
          const paging = pagingBlock(req, 'ig-graph', `/${id}/stories`, page);
          if (paging) body['paging'] = paging;
          return reply.send(body);
        }
        case 'insights': {
          requireScope(auth, 'instagram_business_manage_insights');
          return reply.send({ data: userInsights(app, p, q) });
        }
        case 'tags':
        case 'live_media':
        case 'mentioned_media':
        case 'content_publishing_limit':
          return reply.send({ data: [] });
        default:
          throw GE.nonexistingField(edge as string, 'User');
      }
    }
    if (store.persona(id)) throw GE.unsupportedGet(id as string);
    const m = ownMedia(auth, id as string);
    switch (edge) {
      case 'insights': {
        requireScope(auth, 'instagram_business_manage_insights');
        const owner = store.persona(m.ownerId);
        if (owner && isPersonal(app, owner)) {
          throw new GraphError(400, 10, '(#10) Media insights are not supported for personal accounts. Switch to a professional account.');
        }
        return reply.send({ data: mediaInsights(app, m, q['metric'], q['breakdown']) });
      }
      case 'comments': {
        const limit = limitParam(q['limit'], 25, 50);
        const total = publicCounts(app, m).comments;
        const list = fakeComments(m.id, m.publishedAt, now, total, limit, store.personas('public').slice(0, 60));
        return reply.send({
          data: list.map((c) =>
            pick(
              fields,
              {
                id: () => c.id,
                text: () => c.text,
                timestamp: () => graphTime(c.timestamp),
                username: () => c.authorUsername,
                from: () => ({ id: c.authorId, username: c.authorUsername }),
                like_count: () => c.likeCount,
                hidden: () => false,
                media: () => ({ id: m.id }),
                replies: () => ({ data: [] }),
              },
              'Comment',
              c.id,
              ['timestamp', 'text', 'id'],
            ),
          ),
        });
      }
      case 'children': {
        if (m.mediaType !== 'CAROUSEL_ALBUM') return reply.send({ data: [] });
        return reply.send({
          data: Array.from({ length: m.childrenCount }, (_, i) => {
            const cid = `${m.id.slice(0, -2)}${String(i + 10).slice(-2)}`;
            return pick(
              fields,
              {
                id: () => cid,
                media_type: () => 'IMAGE',
                media_url: () => imageUrl(`${m.shortcode}-${i}`),
                permalink: () => `https://www.instagram.com/p/${m.shortcode}/?img_index=${i + 1}`,
                timestamp: () => graphTime(m.publishedAt),
                username: () => store.persona(m.ownerId)?.igUsername,
              },
              'Media',
              cid,
              ['id'],
            );
          }),
        });
      }
      default:
        throw GE.nonexistingField(edge as string, 'Media');
    }
  });
}
