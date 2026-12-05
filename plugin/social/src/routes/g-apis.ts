import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.ts';
import type { App } from '../context.ts';
import { fakeComments } from '../engine/comments.ts';
import { observeVideo, rawVideoMetrics, roundSigFigs, subscribersAt, type VideoMetrics } from '../engine/growth.ts';
import { chargeQuota, YT_COSTS } from '../engine/ytquota.ts';
import { GoogleError, qs } from '../lib/http.ts';
import { decodeYtPageToken, etag, ytPageToken } from '../lib/ids.ts';
import { combinedJwks } from '../lib/jwt.ts';
import { rfc3339 } from '../lib/time.ts';
import type { Persona, Video } from '../types.ts';
import { tokenInfoHandler } from './g-oauth2.ts';
import { type GoogleAuth, googleBearer, hasAny, insufficientScopes, YT_READ_SCOPES } from './google-common.ts';

interface YtCaller {
  quotaKey: string;
  auth: GoogleAuth | null;
}

const VIDEO_PARTS = ['id', 'snippet', 'contentDetails', 'statistics', 'status', 'player', 'topicDetails', 'recordingDetails', 'liveStreamingDetails', 'localizations', 'paidProductPlacementDetails'];
const CHANNEL_PARTS = ['id', 'snippet', 'contentDetails', 'statistics', 'status', 'brandingSettings', 'topicDetails', 'localizations', 'contentOwnerDetails', 'auditDetails'];
const PLAYLIST_ITEM_PARTS = ['id', 'snippet', 'contentDetails', 'status'];
const SEARCH_PARTS = ['snippet', 'id'];
const COMMENT_PARTS = ['id', 'snippet', 'replies'];

function requiredParam(name: string): GoogleError {
  return new GoogleError(400, 'required', `Required parameter: ${name}`, 'global', 'INVALID_ARGUMENT', { location: name, locationType: 'parameter' });
}

function parseParts(raw: string | undefined, allowed: string[]): string[] {
  if (!raw) throw requiredParam('part');
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
  for (const p of parts) {
    if (!allowed.includes(p)) throw new GoogleError(400, 'unknownPart', `'${p}'`, 'youtube.part', 'INVALID_ARGUMENT', { location: 'part', locationType: 'parameter' });
  }
  return parts;
}

function maxResults(raw: string | undefined, def: number, max: number): number {
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > max) {
    throw new GoogleError(400, 'invalidParameter', `Invalid value '${raw}'. Values must be within the range: [0, ${max}]`, 'global', 'INVALID_ARGUMENT', {
      location: 'maxResults',
      locationType: 'parameter',
    });
  }
  return n;
}

function isoDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s || (!h && !m) ? `${s}S` : ''}`;
}

function thumbs(seed: string, channel = false): Record<string, { url: string; width: number; height: number }> {
  if (channel) {
    return {
      default: { url: `https://i.pravatar.cc/88?u=${encodeURIComponent(seed)}`, width: 88, height: 88 },
      medium: { url: `https://i.pravatar.cc/240?u=${encodeURIComponent(seed)}`, width: 240, height: 240 },
      high: { url: `https://i.pravatar.cc/800?u=${encodeURIComponent(seed)}`, width: 800, height: 800 },
    };
  }
  return {
    default: { url: `https://picsum.photos/seed/${encodeURIComponent(seed)}/120/90`, width: 120, height: 90 },
    medium: { url: `https://picsum.photos/seed/${encodeURIComponent(seed)}/320/180`, width: 320, height: 180 },
    high: { url: `https://picsum.photos/seed/${encodeURIComponent(seed)}/480/360`, width: 480, height: 360 },
  };
}

export function registerGoogleApis(f: FastifyInstance, app: App): void {
  const { store, scenarios } = app;

  const caller = (req: FastifyRequest): YtCaller => {
    const auth = googleBearer(app, req);
    if (auth) {
      if (!hasAny(auth.token.scopes, YT_READ_SCOPES)) throw insufficientScopes();
      return { quotaKey: `oauth:${auth.token.clientId}`, auth };
    }
    const key = qs(req)['key'];
    if (!key) {
      throw new GoogleError(
        403,
        'forbidden',
        "Method doesn't allow unregistered callers (callers without established identity). Please use API Key or other form of API consumer identity to call this API.",
        'global',
        'PERMISSION_DENIED',
      );
    }
    if (config.strict && !config.ytKeys.includes(key)) {
      throw new GoogleError(400, 'keyInvalid', 'API key not valid. Please pass a valid API key.', 'usageLimits', 'INVALID_ARGUMENT');
    }
    return { quotaKey: `key:${key}`, auth: null };
  };

  const charge = (req: FastifyRequest, c: YtCaller, endpoint: string) => {
    const route = `/youtube/v3/${endpoint}`;
    const rule = scenarios.find('yt.quota_exceeded', { route, personaId: c.auth?.persona.id ?? null });
    const units = YT_COSTS[endpoint] ?? 1;
    if (rule || !chargeQuota(store, c.quotaKey, units)) {
      if (rule) {
        scenarios.hit(rule);
        req.hx.scenario = rule.preset;
      }
      throw new GoogleError(403, 'quotaExceeded', 'The request cannot be completed because you have exceeded your <a href="/youtube/v3/getting-started#quota">quota</a>.', 'youtube.quota', 'PERMISSION_DENIED');
    }
  };

  const visible = (v: Video, c: YtCaller): boolean => {
    const owner = c.auth?.persona.id === v.channelPersonaId;
    if (v.privacy === 'deleted' || v.publishedAt > store.now()) return false;
    if (scenarios.find('yt.video_deleted', { videoId: v.id, personaId: v.channelPersonaId })) return false;
    const priv = v.privacy === 'private' || scenarios.find('yt.video_private', { videoId: v.id, personaId: v.channelPersonaId }) !== null;
    return !priv || owner;
  };

  const stats = (v: Video): VideoMetrics => {
    const frozen = scenarios.find('yt.views_frozen', { videoId: v.id, personaId: v.channelPersonaId });
    if (frozen) {
      const at = rawVideoMetrics(v, frozen.createdAt);
      const live = observeVideo(v, store.now());
      return { ...live, views: Math.min(live.views, Math.round(at.views)) };
    }
    return observeVideo(v, store.now());
  };

  const videoItem = (v: Video, parts: string[], requestedId: string) => {
    const p = store.persona(v.channelPersonaId);
    const item: Record<string, unknown> = { kind: 'youtube#video', etag: etag('video', v.id, Math.floor(store.now() / 60000)), id: requestedId };
    if (parts.includes('snippet')) {
      item['snippet'] = {
        publishedAt: rfc3339(v.publishedAt),
        channelId: p?.yt?.channelId,
        title: v.title,
        description: v.description,
        thumbnails: thumbs(v.id),
        channelTitle: p?.yt?.title,
        tags: v.tags,
        categoryId: '22',
        liveBroadcastContent: 'none',
        defaultAudioLanguage: 'en-IN',
        localized: { title: v.title, description: v.description },
      };
    }
    if (parts.includes('contentDetails')) {
      item['contentDetails'] = {
        duration: isoDuration(v.durationSec),
        dimension: '2d',
        definition: 'hd',
        caption: 'false',
        licensedContent: true,
        contentRating: {},
        projection: 'rectangular',
      };
    }
    if (parts.includes('statistics')) {
      const s = stats(v);
      item['statistics'] = { viewCount: String(s.views), likeCount: String(s.likes), favoriteCount: '0', commentCount: String(s.comments) };
    }
    if (parts.includes('status')) {
      item['status'] = {
        uploadStatus: 'processed',
        privacyStatus: v.privacy === 'deleted' ? 'private' : v.privacy,
        license: 'youtube',
        embeddable: true,
        publicStatsViewable: true,
        madeForKids: false,
      };
    }
    if (parts.includes('player')) {
      item['player'] = { embedHtml: `<iframe width="480" height="270" src="//www.youtube.com/embed/${v.id}" frameborder="0" allowfullscreen></iframe>` };
    }
    if (parts.includes('paidProductPlacementDetails')) item['paidProductPlacementDetails'] = { hasPaidProductPlacement: v.sponsored };
    return item;
  };

  const channelItem = (p: Persona, parts: string[]) => {
    const yt = p.yt;
    if (!yt) return null;
    const item: Record<string, unknown> = { kind: 'youtube#channel', etag: etag('channel', yt.channelId, Math.floor(store.now() / 60000)), id: yt.channelId };
    const vids = store.videosOf(p.id).filter((v) => v.privacy === 'public' && v.publishedAt <= store.now());
    if (parts.includes('snippet')) {
      item['snippet'] = {
        title: yt.title,
        description: yt.description,
        customUrl: yt.handle.toLowerCase(),
        publishedAt: rfc3339(yt.createdAt),
        thumbnails: thumbs(p.igUsername, true),
        localized: { title: yt.title, description: yt.description },
        country: yt.country,
      };
    }
    if (parts.includes('contentDetails')) item['contentDetails'] = { relatedPlaylists: { likes: '', uploads: yt.uploadsPlaylistId } };
    if (parts.includes('statistics')) {
      const hidden = yt.hiddenSubs || scenarios.find('yt.hidden_subscribers', { personaId: p.id }) !== null;
      item['statistics'] = {
        viewCount: String(vids.reduce((sum, v) => sum + stats(v).views, 0)),
        ...(hidden ? {} : { subscriberCount: String(roundSigFigs(subscribersAt(p, store.now()))) }),
        hiddenSubscriberCount: hidden,
        videoCount: String(vids.length),
      };
    }
    if (parts.includes('status')) item['status'] = { privacyStatus: 'public', isLinked: true, longUploadsStatus: 'longUploadsUnspecified', madeForKids: false };
    if (parts.includes('brandingSettings')) item['brandingSettings'] = { channel: { title: yt.title, description: yt.description, country: yt.country } };
    return item;
  };

  const listResponse = (kind: string, items: unknown[], extra: Record<string, unknown> = {}, total?: number) => {
    const body: Record<string, unknown> = { kind, etag: etag(kind, items.length, Math.floor(store.now() / 60000)), ...extra };
    body['pageInfo'] = { totalResults: total ?? items.length, resultsPerPage: items.length };
    if (items.length > 0 || kind !== 'youtube#channelListResponse') body['items'] = items;
    return body;
  };

  const send = (reply: FastifyReply, body: unknown) => reply.header('content-type', 'application/json; charset=UTF-8').header('vary', 'Origin, X-Origin, Referer').send(body);

  f.get('/youtube/v3/videos', async (req, reply) => {
    const c = caller(req);
    const q = qs(req);
    const parts = parseParts(q['part'], VIDEO_PARTS);
    if (!q['id'] && !q['chart'] && !q['myRating']) {
      throw new GoogleError(400, 'missingRequiredParameter', 'No filter selected. Expected one of: chart, id, myRating', 'youtube.parameter', 'INVALID_ARGUMENT', {
        location: 'parameters.',
        locationType: 'other',
      });
    }
    charge(req, c, 'videos');
    if (q['id']) {
      const ids = q['id'].split(',').map((s) => s.trim()).filter(Boolean);
      if (ids.length > 50) {
        throw new GoogleError(400, 'invalidFilters', 'The request specifies too many video IDs. A maximum of 50 IDs is allowed.', 'youtube.parameter', 'INVALID_ARGUMENT');
      }
      const items: unknown[] = [];
      for (const id of ids) {
        const v = store.video(id);
        if (v && visible(v, c)) items.push(videoItem(v, parts, id));
      }
      return send(reply, listResponse('youtube#videoListResponse', items));
    }
    if (q['myRating']) {
      if (!c.auth) throw new GoogleError(401, 'required', 'Login Required.', 'global', 'UNAUTHENTICATED', { location: 'Authorization', locationType: 'header' });
      return send(reply, listResponse('youtube#videoListResponse', []));
    }
    const limit = maxResults(q['maxResults'], 5, 50);
    const offset = decodeYtPageToken(q['pageToken']) ?? 0;
    const all = store
      .allVideos()
      .filter((v) => visible(v, c) && v.privacy === 'public' && store.now() - v.publishedAt < 14 * 86_400_000)
      .sort((a, b) => stats(b).views - stats(a).views)
      .slice(0, 200);
    const items = all.slice(offset, offset + limit).map((v) => videoItem(v, parts, v.id));
    const extra: Record<string, unknown> = {};
    if (offset + limit < all.length) extra['nextPageToken'] = ytPageToken(offset + limit);
    if (offset > 0) extra['prevPageToken'] = ytPageToken(Math.max(0, offset - limit));
    return send(reply, listResponse('youtube#videoListResponse', items, extra, all.length));
  });

  f.get('/youtube/v3/channels', async (req, reply) => {
    const c = caller(req);
    const q = qs(req);
    const parts = parseParts(q['part'], CHANNEL_PARTS);
    const filters = ['id', 'forHandle', 'forUsername', 'mine', 'managedByMe', 'categoryId'].filter((k) => q[k] !== undefined && q[k] !== '');
    if (filters.length === 0) {
      throw new GoogleError(400, 'missingRequiredParameter', 'No filter selected. Expected one of: forUsername, managedByMe, categoryId, mine, mySubscribers, forHandle, id, idParam', 'youtube.parameter', 'INVALID_ARGUMENT', {
        location: 'parameters.',
        locationType: 'other',
      });
    }
    if (filters.length > 1) {
      throw new GoogleError(400, 'incompatibleParameters', `Incompatible parameters specified in the request: ${filters.join(', ')}`, 'youtube.parameter', 'INVALID_ARGUMENT');
    }
    if (q['mine'] === 'true' && !c.auth) {
      throw new GoogleError(401, 'required', 'Login Required.', 'global', 'UNAUTHENTICATED', { location: 'Authorization', locationType: 'header' });
    }
    charge(req, c, 'channels');
    let personas: Persona[] = [];
    if (q['mine'] === 'true' && c.auth) personas = c.auth.persona.yt ? [c.auth.persona] : [];
    else if (q['id']) {
      personas = q['id']
        .split(',')
        .map((s) => store.personaByChannelRef(s.trim()))
        .filter((p): p is Persona => p !== undefined);
    } else if (q['forHandle'] || q['forUsername']) {
      const h = (q['forHandle'] ?? q['forUsername'] ?? '').trim();
      const handle = h.startsWith('@') ? h : `@${h}`;
      const p = store.personaByChannelRef(handle.toLowerCase());
      personas = p ? [p] : [];
    }
    const items = personas.map((p) => channelItem(p, parts)).filter((i) => i !== null);
    return send(reply, listResponse('youtube#channelListResponse', items));
  });

  f.get('/youtube/v3/playlistItems', async (req, reply) => {
    const c = caller(req);
    const q = qs(req);
    const parts = parseParts(q['part'], PLAYLIST_ITEM_PARTS);
    if (!q['playlistId'] && !q['id']) {
      throw new GoogleError(400, 'missingRequiredParameter', 'No filter selected. Expected one of: playlistId, id', 'youtube.parameter', 'INVALID_ARGUMENT');
    }
    const limit = maxResults(q['maxResults'], 5, 50);
    charge(req, c, 'playlistItems');
    const owner = q['playlistId'] ? store.personaByChannelRef(q['playlistId']) : undefined;
    if (!owner || !owner.yt || owner.yt.uploadsPlaylistId !== q['playlistId']) {
      throw new GoogleError(404, 'playlistNotFound', "The playlist identified with the request's <code>playlistId</code> parameter cannot be found.", 'youtube.playlistItem', 'NOT_FOUND', {
        location: 'playlistId',
        locationType: 'parameter',
      });
    }
    const all = store.videosOf(owner.id).filter((v) => visible(v, c));
    const offset = decodeYtPageToken(q['pageToken']) ?? 0;
    const slice = all.slice(offset, offset + limit);
    const items = slice.map((v, i) => {
      const item: Record<string, unknown> = {
        kind: 'youtube#playlistItem',
        etag: etag('pli', v.id),
        id: Buffer.from(`${owner.yt?.uploadsPlaylistId}.${v.id}`).toString('base64url'),
      };
      if (parts.includes('snippet')) {
        item['snippet'] = {
          publishedAt: rfc3339(v.publishedAt),
          channelId: owner.yt?.channelId,
          title: v.title,
          description: v.description,
          thumbnails: thumbs(v.id),
          channelTitle: owner.yt?.title,
          playlistId: owner.yt?.uploadsPlaylistId,
          position: offset + i,
          resourceId: { kind: 'youtube#video', videoId: v.id },
          videoOwnerChannelTitle: owner.yt?.title,
          videoOwnerChannelId: owner.yt?.channelId,
        };
      }
      if (parts.includes('contentDetails')) item['contentDetails'] = { videoId: v.id, videoPublishedAt: rfc3339(v.publishedAt) };
      if (parts.includes('status')) item['status'] = { privacyStatus: v.privacy === 'deleted' ? 'private' : v.privacy };
      return item;
    });
    const extra: Record<string, unknown> = {};
    if (offset + limit < all.length) extra['nextPageToken'] = ytPageToken(offset + limit);
    if (offset > 0) extra['prevPageToken'] = ytPageToken(Math.max(0, offset - limit));
    return send(reply, listResponse('youtube#playlistItemListResponse', items, extra, all.length));
  });

  f.get('/youtube/v3/search', async (req, reply) => {
    const c = caller(req);
    const q = qs(req);
    parseParts(q['part'], SEARCH_PARTS);
    const limit = maxResults(q['maxResults'], 5, 50);
    charge(req, c, 'search');
    const type = q['type'] ?? 'video';
    const now = store.now();
    const after = q['publishedAfter'] ? Date.parse(q['publishedAfter']) : NaN;
    const before = q['publishedBefore'] ? Date.parse(q['publishedBefore']) : NaN;
    const terms = (q['q'] ?? '').toLowerCase().split(/\s+/).filter((t) => t && !t.startsWith('-'));
    const channelFilter = q['channelId'] ? store.personaByChannelRef(q['channelId'])?.id : undefined;
    if (q['channelId'] && !channelFilter) return send(reply, listResponse('youtube#searchListResponse', [], { regionCode: 'IN' }, 0));
    if (type === 'channel') {
      const channels = store
        .personas()
        .filter((p) => p.yt && (terms.length === 0 || terms.some((t) => `${p.name} ${p.yt?.handle} ${p.category}`.toLowerCase().includes(t))))
        .slice(0, 200);
      const offset = decodeYtPageToken(q['pageToken']) ?? 0;
      const items = channels.slice(offset, offset + limit).map((p) => ({
        kind: 'youtube#searchResult',
        etag: etag('sr', p.id),
        id: { kind: 'youtube#channel', channelId: p.yt?.channelId },
        snippet: {
          publishedAt: rfc3339(p.yt?.createdAt ?? now),
          channelId: p.yt?.channelId,
          title: p.yt?.title,
          description: p.yt?.description,
          thumbnails: thumbs(p.igUsername, true),
          channelTitle: p.yt?.title,
          liveBroadcastContent: 'none',
          publishTime: rfc3339(p.yt?.createdAt ?? now),
        },
      }));
      const extra: Record<string, unknown> = { regionCode: 'IN' };
      if (offset + limit < channels.length) extra['nextPageToken'] = ytPageToken(offset + limit);
      return send(reply, listResponse('youtube#searchListResponse', items, extra, channels.length));
    }
    let list = store.allVideos().filter((v) => {
      if (!visible(v, c) || v.privacy !== 'public') return false;
      if (channelFilter && v.channelPersonaId !== channelFilter) return false;
      if (Number.isFinite(after) && v.publishedAt < after) return false;
      if (Number.isFinite(before) && v.publishedAt > before) return false;
      if (q['videoDuration'] === 'short' && v.durationSec >= 240) return false;
      if (q['videoDuration'] === 'long' && v.durationSec <= 1200) return false;
      if (terms.length === 0) return true;
      const hay = `${v.title} ${v.description} ${v.tags.join(' ')}`.toLowerCase();
      return terms.some((t) => hay.includes(t));
    });
    const order = q['order'] ?? 'relevance';
    if (order === 'date') list.sort((a, b) => b.publishedAt - a.publishedAt);
    else if (order === 'viewCount') list.sort((a, b) => stats(b).views - stats(a).views);
    else if (order === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    else list.sort((a, b) => stats(b).likes / Math.max(1, (now - b.publishedAt) / 86_400_000) - stats(a).likes / Math.max(1, (now - a.publishedAt) / 86_400_000));
    list = list.slice(0, 500);
    const offset = decodeYtPageToken(q['pageToken']) ?? 0;
    const items = list.slice(offset, offset + limit).map((v) => {
      const p = store.persona(v.channelPersonaId);
      return {
        kind: 'youtube#searchResult',
        etag: etag('sr', v.id),
        id: { kind: 'youtube#video', videoId: v.id },
        snippet: {
          publishedAt: rfc3339(v.publishedAt),
          channelId: p?.yt?.channelId,
          title: v.title,
          description: v.description.slice(0, 160),
          thumbnails: thumbs(v.id),
          channelTitle: p?.yt?.title,
          liveBroadcastContent: 'none',
          publishTime: rfc3339(v.publishedAt),
        },
      };
    });
    const extra: Record<string, unknown> = { regionCode: q['regionCode'] ?? 'IN' };
    if (offset + limit < list.length) extra['nextPageToken'] = ytPageToken(offset + limit);
    if (offset > 0) extra['prevPageToken'] = ytPageToken(Math.max(0, offset - limit));
    return send(reply, listResponse('youtube#searchListResponse', items, extra, Math.min(1_000_000, list.length)));
  });

  f.get('/youtube/v3/commentThreads', async (req, reply) => {
    const c = caller(req);
    const q = qs(req);
    parseParts(q['part'], COMMENT_PARTS);
    if (!q['videoId'] && !q['allThreadsRelatedToChannelId'] && !q['id']) {
      throw new GoogleError(400, 'missingRequiredParameter', 'No filter selected. Expected one of: allThreadsRelatedToChannelId, videoId, id', 'youtube.parameter', 'INVALID_ARGUMENT');
    }
    const limit = maxResults(q['maxResults'], 20, 100);
    charge(req, c, 'commentThreads');
    const videos: Video[] = [];
    if (q['videoId']) {
      const v = store.video(q['videoId']);
      if (!v || !visible(v, c)) {
        throw new GoogleError(404, 'videoNotFound', "The video identified by the <code><a href=\"/youtube/v3/docs/commentThreads/list#videoId\">videoId</a></code> parameter could not be found.", 'youtube.commentThread', 'NOT_FOUND', {
          location: 'videoId',
          locationType: 'parameter',
        });
      }
      videos.push(v);
    } else if (q['allThreadsRelatedToChannelId']) {
      const p = store.personaByChannelRef(q['allThreadsRelatedToChannelId']);
      if (p) videos.push(...store.videosOf(p.id).filter((v) => visible(v, c)).slice(0, 5));
    }
    const pool = store.personas('public').filter((p) => p.yt).slice(0, 60);
    const now = store.now();
    const items = videos
      .flatMap((v) =>
        fakeComments(v.id, v.publishedAt, now, stats(v).comments, limit, pool).map((cm) => {
          const channelId = store.persona(v.channelPersonaId)?.yt?.channelId;
          const author = pool.find((p) => p.igUserId === cm.authorId);
          const authorChannelId = author?.yt?.channelId ?? `UC${cm.id.slice(0, 22)}`;
          const snippet = {
            channelId,
            videoId: v.id,
            textDisplay: cm.text,
            textOriginal: cm.text,
            authorDisplayName: `@${cm.authorUsername.replace(/[._]/g, '')}`,
            authorProfileImageUrl: cm.authorAvatar,
            authorChannelUrl: `http://www.youtube.com/@${cm.authorUsername.replace(/[._]/g, '')}`,
            authorChannelId: { value: authorChannelId },
            canRate: true,
            viewerRating: 'none',
            likeCount: cm.likeCount,
            publishedAt: rfc3339(cm.timestamp),
            updatedAt: rfc3339(cm.timestamp),
          };
          return {
            kind: 'youtube#commentThread',
            etag: etag('ct', cm.id),
            id: `Ug${cm.id}`,
            snippet: {
              channelId,
              videoId: v.id,
              topLevelComment: { kind: 'youtube#comment', etag: etag('c', cm.id), id: `Ug${cm.id}`, snippet },
              canReply: true,
              totalReplyCount: 0,
              isPublic: true,
            },
          };
        }),
      )
      .slice(0, limit);
    return send(reply, listResponse('youtube#commentThreadListResponse', items));
  });

  f.get('/oauth2/v3/certs', async (_req, reply) => {
    const jwks = await combinedJwks(store.state.signingKeys, config.upstreamJwks);
    return reply.header('cache-control', 'public, max-age=21600, must-revalidate, no-transform').send(jwks);
  });

  const userinfo = (version: 'v2' | 'v3') => async (req: FastifyRequest, reply: FastifyReply) => {
    const auth = googleBearer(app, req);
    if (!auth) {
      return reply.code(401).header('www-authenticate', 'Bearer realm="https://accounts.google.com/"').send({ error: 'invalid_request', error_description: 'Invalid Credentials' });
    }
    const p = auth.persona;
    const [given, ...rest] = p.name.split(' ');
    const hasEmail = auth.token.scopes.some((s) => s === 'email' || s.endsWith('userinfo.email'));
    if (version === 'v3') {
      return reply.send({
        sub: p.googleSub,
        name: p.name,
        given_name: given,
        family_name: rest.join(' '),
        picture: p.avatar,
        ...(hasEmail ? { email: p.email, email_verified: true } : {}),
        locale: 'en-IN',
      });
    }
    return reply.send({
      id: p.googleSub,
      ...(hasEmail ? { email: p.email, verified_email: true } : {}),
      name: p.name,
      given_name: given,
      family_name: rest.join(' '),
      picture: p.avatar,
      locale: 'en-IN',
    });
  };

  f.get('/oauth2/v3/userinfo', userinfo('v3'));
  f.post('/oauth2/v3/userinfo', userinfo('v3'));
  f.get('/oauth2/v2/userinfo', userinfo('v2'));
  f.get('/userinfo/v2/me', userinfo('v2'));
  f.get('/oauth2/v3/tokeninfo', tokenInfoHandler(app));
  f.get('/oauth2/v1/tokeninfo', tokenInfoHandler(app));
}
