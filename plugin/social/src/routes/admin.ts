import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.ts';
import type { App } from '../context.ts';
import { followersAt, rawMediaMetrics, rawVideoMetrics, seriesFor, subscribersAt, videoSeries } from '../engine/growth.ts';
import { clearWindow, prefillWindow, windowFor } from '../engine/hashtags.ts';
import { PRESETS } from '../engine/scenarios.ts';
import { issueToken, revokeToken } from '../engine/tokens.ts';
import { resetUsage } from '../engine/usage.ts';
import { activeStories, feedFor, isPersonal, isRemoved } from '../engine/visibility.ts';
import { fireMetaWebhook, type WebhookKind, type WebhookVariant } from '../engine/webhooks.ts';
import { quotaUsed, resetQuota } from '../engine/ytquota.ts';
import { fbToken, googleAccessToken, googleRefreshToken, igToken, pkFromShortcode } from '../lib/ids.ts';
import { DAY, nextPtMidnight, parseDuration, ptDate } from '../lib/time.ts';
import { VELVET_CSS } from '../pages/velvet.ts';
import type { AccountType, Curve, Media, MediaState, Persona, Token, TokenKind, Video, VideoPrivacy } from '../types.ts';
import { originFor, VHOSTS } from '../vhost.ts';
import { mintIdToken } from './google-common.ts';
import { permalink } from './serial.ts';

class AdminError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function body(req: FastifyRequest): Record<string, unknown> {
  return req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
}

function num(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

function iso(ms: number | null | undefined): string | null {
  return ms === null || ms === undefined ? null : new Date(ms).toISOString();
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

export function registerAdmin(f: FastifyInstance, app: App): void {
  const { store, scenarios } = app;

  f.setErrorHandler((err, _req, reply) => {
    if (err instanceof AdminError) return reply.code(err.status).send({ error: { code: err.code, message: err.message } });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.code(status).send({ error: { code: status >= 500 ? 'INTERNAL' : 'BAD_REQUEST', message: err instanceof Error ? err.message : String(err) } });
  });

  const mustPersona = (id: string | undefined): Persona => {
    const p = store.persona(id) ?? (id ? store.personaByUsername(id) : undefined);
    if (!p) throw new AdminError(404, 'PERSONA_NOT_FOUND', `Persona ${id ?? ''} not found`);
    return p;
  };

  const mustMedia = (id: string | undefined): Media => {
    const m = (id ? store.media(id) ?? store.mediaByShortcode(id) : undefined) as Media | undefined;
    if (!m) throw new AdminError(404, 'MEDIA_NOT_FOUND', `Media ${id ?? ''} not found`);
    return m;
  };

  const mustVideo = (id: string | undefined): Video => {
    const v = id ? store.video(id) : undefined;
    if (!v) throw new AdminError(404, 'VIDEO_NOT_FOUND', `Video ${id ?? ''} not found`);
    return v;
  };

  const personaSummary = (p: Persona) => ({
    id: p.id,
    kind: p.kind,
    name: p.name,
    igUsername: p.igUsername,
    igUserId: p.igUserId,
    appScopedId: p.appScopedId,
    fbUserId: p.fbUserId,
    pageId: p.pageId,
    accountType: isPersonal(app, p) ? 'PERSONAL' : p.accountType,
    followers: followersAt(p, store.now()),
    followsCount: p.followsCount,
    followerDailyPct: Math.round(p.followerDailyPct * 1000) / 1000,
    category: p.category,
    tier: p.tier,
    er: p.er,
    avgViews: p.avgViews,
    city: p.city,
    state: p.state,
    avatar: p.avatar,
    email: p.email,
    googleSub: p.googleSub,
    ageGated: p.ageGated,
    yt: p.yt
      ? {
          channelId: p.yt.channelId,
          handle: p.yt.handle,
          uploadsPlaylistId: p.yt.uploadsPlaylistId,
          subscribers: subscribersAt(p, store.now()),
          hiddenSubs: p.yt.hiddenSubs,
        }
      : null,
    mediaCount: feedFor(app, p.id).length,
    storyCount: activeStories(app, p.id).length,
    videoCount: store.videosOf(p.id).length,
  });

  const mediaSummary = (m: Media, req: FastifyRequest) => {
    const now = store.now();
    const r = rawMediaMetrics(m, now);
    const metrics: Record<string, number> = {};
    for (const [k, v] of Object.entries(r)) metrics[k] = Math.round(v);
    return {
      id: m.id,
      ownerId: m.ownerId,
      shortcode: m.shortcode,
      aliases: m.aliases,
      legacyPk: m.legacyPk,
      permalink: permalink(m),
      localUrl: `${originFor(req.hx.vh, 'ig-web')}/${m.productType === 'REELS' ? 'reel' : 'p'}/${m.shortcode}/`,
      mediaType: m.mediaType,
      productType: m.productType,
      caption: m.caption,
      hashtags: m.hashtags,
      collaborators: m.collaborators,
      publishedAt: iso(m.publishedAt),
      ageHours: Math.round(((now - m.publishedAt) / 3_600_000) * 10) / 10,
      state: m.state,
      effectivelyRemoved: isRemoved(app, m),
      sponsored: m.sponsored,
      brand: m.brand,
      mediaUrlOmitted: m.mediaUrlOmitted,
      metrics,
      highWater: m.hw,
      overrides: m.overrides,
      curve: m.curve,
    };
  };

  const videoSummary = (v: Video) => {
    const r = rawVideoMetrics(v, store.now());
    const metrics: Record<string, number> = {};
    for (const [k, val] of Object.entries(r)) metrics[k] = Math.round(val * 100) / 100;
    return {
      id: v.id,
      channelPersonaId: v.channelPersonaId,
      aliases: v.aliases,
      title: v.title,
      isShort: v.isShort,
      privacy: v.privacy,
      sponsored: v.sponsored,
      durationSec: v.durationSec,
      publishedAt: iso(v.publishedAt),
      urls: {
        watch: `https://www.youtube.com/watch?v=${v.id}`,
        short: `https://youtu.be/${v.id}`,
        shorts: v.isShort ? `https://www.youtube.com/shorts/${v.id}` : null,
      },
      metrics,
      overrides: v.overrides,
      curve: v.curve,
    };
  };

  const tokenSummary = (t: Token) => ({
    token: t.token,
    kind: t.kind,
    clientId: t.clientId,
    personaId: t.personaId,
    scopes: t.scopes,
    issuedAt: iso(t.issuedAt),
    expiresAt: iso(t.expiresAt),
    expired: t.expiresAt !== null && t.expiresAt <= store.now(),
    revoked: t.revoked,
    revokedReason: t.revokedReason,
    parent: t.parent,
    subject: t.subject,
  });

  const clockInfo = () => {
    const now = store.now();
    return {
      now: iso(now),
      nowMs: now,
      scale: store.clock.scale,
      mode: config.clockMode,
      realNow: new Date().toISOString(),
      offsetMs: now - Date.now(),
      ptDate: ptDate(now),
      nextPtMidnight: iso(nextPtMidnight(now)),
    };
  };

  const parseWhen = (v: unknown): number => {
    const now = store.now();
    if (v === undefined || v === null || v === '' || v === 'now') return now;
    if (typeof v === 'number') return v;
    const s = String(v).trim();
    if (s.startsWith('-') || s.startsWith('+')) {
      const d = parseDuration(s.slice(1));
      if (d === null) throw new AdminError(400, 'BAD_TIME', `Invalid relative time ${s}`);
      return s.startsWith('-') ? now - d : now + d;
    }
    const t = Date.parse(s);
    if (!Number.isFinite(t)) throw new AdminError(400, 'BAD_TIME', `Invalid time ${s}`);
    return t;
  };

  const applyOverrides = (target: Record<string, number>, patch: unknown) => {
    if (!patch || typeof patch !== 'object') return;
    for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
      if (v === null) delete target[k];
      else {
        const n = num(v);
        if (n !== undefined) target[k] = Math.max(0, Math.round(n));
      }
    }
  };

  const applyCurve = (curve: Curve, patch: unknown) => {
    if (!patch || typeof patch !== 'object') return;
    for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
      if (!(k in curve)) continue;
      if (v === null && k === 'viralAtHours') curve.viralAtHours = null;
      const n = num(v);
      if (n !== undefined) (curve as unknown as Record<string, number>)[k] = n;
    }
  };

  const serveStatic = async (reply: FastifyReply, file: string) => {
    const safe = file.replace(/[^a-zA-Z0-9._-]/g, '');
    const ext = safe.slice(safe.lastIndexOf('.'));
    try {
      const content = await readFile(resolve(config.publicDir, safe));
      return reply.type(CONTENT_TYPES[ext] ?? 'application/octet-stream').header('cache-control', 'no-cache').send(content);
    } catch {
      throw new AdminError(404, 'NOT_FOUND', `No such file ${safe}`);
    }
  };

  f.get('/healthz', async () => ({ status: 'ok', seed: store.state.seed, now: iso(store.now()), personas: Object.keys(store.state.personas).length }));
  f.get('/', async (_req, reply) => reply.redirect('/__admin', 302));
  f.get('/__admin', async (_req, reply) => serveStatic(reply, 'index.html'));
  f.get('/__admin/ui/:file', async (req, reply) => serveStatic(reply, String((req.params as Record<string, string>)['file'])));
  f.get('/__admin/velvet.css', async (_req, reply) => reply.type('text/css; charset=utf-8').send(VELVET_CSS));

  f.get('/__admin/overview', async (req) => ({
    seed: store.state.seed,
    clock: clockInfo(),
    counts: {
      personas: Object.keys(store.state.personas).length,
      creators: store.personas('creator').length,
      publicAccounts: store.personas('public').length,
      media: Object.keys(store.state.media).length,
      videos: Object.keys(store.state.videos).length,
      tokens: Object.keys(store.state.tokens).length,
      scenarios: scenarios.list().length,
      requests: store.requestLog.length,
    },
    hosts: VHOSTS.map((v) => ({ ...v, origin: originFor(req.hx.vh, v.id) })),
    config: {
      strict: config.strict,
      igClients: config.igClients.map((c) => c.id),
      fbClients: config.fbClients.map((c) => c.id),
      googleClients: config.googleClients.map((c) => c.id),
      ytKeys: config.ytKeys,
      ytQuota: config.ytQuota,
      webhookBase: config.webhookBase,
      consoleUrl: config.consoleUrl || null,
      googleIssuer: config.googleIssuer,
      upstreamJwks: config.upstreamJwks || null,
      houseToken: config.houseToken,
      stateMode: config.stateMode,
      insightsLagMin: config.insightsLagMin,
      ytaLagDays: config.ytaLagDays,
    },
    presets: PRESETS,
  }));

  f.get('/__admin/personas', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    const term = (q['q'] ?? '').toLowerCase();
    const limit = Math.min(500, Number(q['limit'] ?? 300) || 300);
    return {
      data: store
        .personas(q['kind'])
        .filter((p) => !term || `${p.id} ${p.name} ${p.igUsername} ${p.category} ${p.yt?.handle ?? ''}`.toLowerCase().includes(term))
        .sort((a, b) => (a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind === 'creator' ? -1 : b.kind === 'creator' ? 1 : a.kind.localeCompare(b.kind)))
        .slice(0, limit)
        .map(personaSummary),
    };
  });

  f.get('/__admin/personas/:id', async (req) => {
    const p = mustPersona((req.params as Record<string, string>)['id']);
    return {
      ...personaSummary(p),
      bio: p.bio,
      website: p.website,
      languages: p.languages,
      demographics: p.demographics,
      tokens: Object.values(store.state.tokens)
        .filter((t) => t.personaId === p.id)
        .sort((a, b) => b.issuedAt - a.issuedAt)
        .map(tokenSummary),
      hashtagWindow: windowFor(store, p.igUserId).map((h) => ({ tag: h.tag, hashtagId: h.hashtagId, firstQueriedAt: iso(h.firstQueriedAt) })),
      scenarios: scenarios.list().filter((s) => !s.scope.personaId || s.scope.personaId === p.id),
    };
  });

  f.patch('/__admin/personas/:id', async (req) => {
    const p = mustPersona((req.params as Record<string, string>)['id']);
    const b = body(req);
    const now = store.now();
    const followers = num(b['followers']);
    if (followers !== undefined) {
      p.followersBase = Math.max(0, Math.round(followers));
      p.followersAnchor = now;
    }
    const followsCount = num(b['followsCount']);
    if (followsCount !== undefined) p.followsCount = Math.max(0, Math.round(followsCount));
    const pct = num(b['followerDailyPct']);
    if (pct !== undefined) {
      p.followersBase = followersAt(p, now);
      p.followersAnchor = now;
      p.followerDailyPct = pct;
    }
    const accountType = str(b['accountType']);
    if (accountType) {
      if (!['MEDIA_CREATOR', 'BUSINESS', 'PERSONAL'].includes(accountType)) throw new AdminError(400, 'BAD_ACCOUNT_TYPE', 'accountType must be MEDIA_CREATOR|BUSINESS|PERSONAL');
      p.accountType = accountType as AccountType;
    }
    const er = num(b['er']);
    if (er !== undefined) p.er = er;
    const avgViews = num(b['avgViews']);
    if (avgViews !== undefined) p.avgViews = Math.max(1, Math.round(avgViews));
    if (str(b['name'])) p.name = str(b['name']) as string;
    if (typeof b['bio'] === 'string') p.bio = b['bio'];
    if (typeof b['ageGated'] === 'boolean') p.ageGated = b['ageGated'];
    if (p.yt) {
      if (typeof b['hiddenSubs'] === 'boolean') p.yt.hiddenSubs = b['hiddenSubs'];
      const subs = num(b['subscribers']);
      if (subs !== undefined) {
        p.yt.subscribersBase = Math.max(0, Math.round(subs));
        if (followers === undefined && pct === undefined) {
          p.followersBase = followersAt(p, now);
          p.followersAnchor = now;
        }
      }
    }
    const demo = b['demographics'];
    if (demo && typeof demo === 'object') {
      for (const key of ['age', 'gender', 'country', 'city'] as const) {
        const v = (demo as Record<string, unknown>)[key];
        if (v && typeof v === 'object') p.demographics[key] = v as Record<string, number>;
      }
    }
    store.indexPersona(p);
    store.touch();
    store.emit('persona.updated', { id: p.id });
    return personaSummary(p);
  });

  f.get('/__admin/personas/:id/media', async (req) => {
    const p = mustPersona((req.params as Record<string, string>)['id']);
    const q = req.query as Record<string, string | undefined>;
    const includeRemoved = q['all'] === 'true';
    const list = includeRemoved ? store.mediaOf(p.id) : [...feedFor(app, p.id), ...activeStories(app, p.id)];
    const limit = Math.min(500, Number(q['limit'] ?? 100) || 100);
    return { data: list.slice(0, limit).map((m) => mediaSummary(m, req)) };
  });

  f.get('/__admin/personas/:id/videos', async (req) => {
    const p = mustPersona((req.params as Record<string, string>)['id']);
    return { data: store.videosOf(p.id).map(videoSummary) };
  });

  f.post('/__admin/personas/:id/media', async (req, reply) => {
    const p = mustPersona((req.params as Record<string, string>)['id']);
    const b = body(req);
    const type = str(b['type']) ?? 'reel';
    const publishedAt = parseWhen(b['publishedAt']);
    const hashtags = Array.isArray(b['hashtags']) ? (b['hashtags'] as unknown[]).map((t) => String(t).replace(/^#/, '').toLowerCase()) : undefined;
    const peakViews = num(b['peakViews']);
    const durationSec = num(b['durationSec']);
    const sponsored = b['sponsored'] === true;
    const brand = str(b['brand']) ?? null;
    if (type === 'video' || type === 'short') {
      if (!p.yt) throw new AdminError(400, 'NO_CHANNEL', `Persona ${p.id} has no YouTube channel`);
      const v = store.addVideo(p, {
        short: type === 'short',
        publishedAt,
        ...(str(b['title']) ? { title: str(b['title']) as string } : {}),
        ...(typeof b['description'] === 'string' ? { description: b['description'] } : {}),
        ...(hashtags ? { tags: hashtags } : {}),
        sponsored,
        brand,
        ...(peakViews !== undefined ? { peakViews } : {}),
        ...(durationSec !== undefined ? { durationSec } : {}),
      });
      return reply.code(201).send({ kind: 'video', ...videoSummary(v) });
    }
    if (!['post', 'carousel', 'reel', 'story'].includes(type)) throw new AdminError(400, 'BAD_TYPE', 'type must be post|carousel|reel|story|video|short');
    const collaborators = Array.isArray(b['collaborators']) ? (b['collaborators'] as unknown[]).map((c) => mustPersona(String(c)).id) : undefined;
    const m = store.addMedia(p, {
      kind: type as 'post' | 'carousel' | 'reel' | 'story',
      publishedAt,
      ...(typeof b['caption'] === 'string' ? { caption: b['caption'] } : {}),
      ...(hashtags ? { hashtags } : {}),
      sponsored,
      brand,
      ...(peakViews !== undefined ? { peakViews } : {}),
      ...(durationSec !== undefined ? { durationSec } : {}),
      ...(collaborators ? { collaborators } : {}),
    });
    if (typeof b['caption'] === 'string' && !hashtags) {
      const found = [...(b['caption'] as string).matchAll(/#([\p{L}\p{N}_]+)/gu)].map((x) => (x[1] as string).toLowerCase());
      if (found.length > 0) {
        const oldTags = m.hashtags;
        m.hashtags = [...new Set(found)];
        store.reindexMediaTags(m, oldTags);
      }
    }
    return reply.code(201).send({ kind: 'media', ...mediaSummary(m, req) });
  });

  f.get('/__admin/media/:id', async (req) => mediaSummary(mustMedia((req.params as Record<string, string>)['id']), req));

  f.get('/__admin/media/:id/series', async (req) => {
    const m = mustMedia((req.params as Record<string, string>)['id']);
    const q = req.query as Record<string, string | undefined>;
    const points = Math.min(200, Math.max(4, Number(q['points'] ?? 48) || 48));
    const now = store.now();
    const span = parseDuration(q['span'] ?? '') ?? Math.max(DAY, now - m.publishedAt);
    return { data: seriesFor(m, Math.max(m.publishedAt, now - span), now, points) };
  });

  f.patch('/__admin/media/:id', async (req) => {
    const m = mustMedia((req.params as Record<string, string>)['id']);
    const b = body(req);
    const state = str(b['state']);
    if (state) {
      if (!['live', 'removed', 'private', 'copyright_muted'].includes(state)) throw new AdminError(400, 'BAD_STATE', 'state must be live|removed|private|copyright_muted');
      m.state = state as MediaState;
    }
    applyOverrides(m.overrides, b['overrides']);
    applyCurve(m.curve, b['curve']);
    if (typeof b['caption'] === 'string') m.caption = b['caption'];
    if (Array.isArray(b['hashtags'])) {
      const old = m.hashtags;
      m.hashtags = (b['hashtags'] as unknown[]).map((t) => String(t).replace(/^#/, '').toLowerCase());
      store.reindexMediaTags(m, old);
    }
    if (b['publishedAt'] !== undefined) m.publishedAt = parseWhen(b['publishedAt']);
    if (typeof b['mediaUrlOmitted'] === 'boolean') m.mediaUrlOmitted = b['mediaUrlOmitted'];
    if (b['resetHighWater'] === true) m.hw = {};
    store.touch();
    store.emit('media.updated', { id: m.id, state: m.state });
    return mediaSummary(m, req);
  });

  f.get('/__admin/videos/:id', async (req) => videoSummary(mustVideo((req.params as Record<string, string>)['id'])));

  f.get('/__admin/videos/:id/series', async (req) => {
    const v = mustVideo((req.params as Record<string, string>)['id']);
    const q = req.query as Record<string, string | undefined>;
    const points = Math.min(200, Math.max(4, Number(q['points'] ?? 48) || 48));
    const now = store.now();
    return { data: videoSeries(v, v.publishedAt, now, points) };
  });

  f.patch('/__admin/videos/:id', async (req) => {
    const v = mustVideo((req.params as Record<string, string>)['id']);
    const b = body(req);
    const privacy = str(b['privacy']);
    if (privacy) {
      if (!['public', 'unlisted', 'private', 'deleted'].includes(privacy)) throw new AdminError(400, 'BAD_PRIVACY', 'privacy must be public|unlisted|private|deleted');
      v.privacy = privacy as VideoPrivacy;
    }
    applyOverrides(v.overrides, b['overrides']);
    applyCurve(v.curve, b['curve']);
    if (str(b['title'])) v.title = str(b['title']) as string;
    if (b['resetHighWater'] === true) v.hw = {};
    store.touch();
    return videoSummary(v);
  });

  f.get('/__admin/lookup', async (req) => {
    const url = String((req.query as Record<string, string | undefined>)['url'] ?? '');
    const ig = /instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/.exec(url);
    if (ig) {
      const code = ig[1] as string;
      const m = store.mediaByShortcode(code);
      return { platform: 'instagram', shortcode: code, decodedLegacyPk: pkFromShortcode(code), media: m ? mediaSummary(m, req) : null };
    }
    const yt = /(?:youtu\.be\/|watch\?v=|\/shorts\/|\/live\/|\/embed\/)([A-Za-z0-9_-]{5,11})/.exec(url);
    if (yt) {
      const v = store.video(yt[1] as string);
      return { platform: 'youtube', videoId: yt[1], video: v ? videoSummary(v) : null };
    }
    throw new AdminError(400, 'UNRECOGNISED_URL', 'Not an Instagram post/reel or YouTube video URL');
  });

  f.get('/__admin/clock', async () => clockInfo());

  f.post('/__admin/clock', async (req) => {
    const b = body(req);
    const before = store.now();
    if (b['reset'] === true) {
      store.clock.load({ anchorVirtual: Date.now(), anchorReal: Date.now(), scale: config.clockMode === 'real' ? 1 : Math.max(0, config.timeScale) });
    }
    if (b['set'] !== undefined) {
      const t = parseWhen(b['set']);
      store.clock.set(t);
    }
    if (b['advance'] === undefined && b['advanceMs'] !== undefined) b['advance'] = Number(b['advanceMs']);
    if (b['advance'] !== undefined) {
      const d = parseDuration(b['advance'] as string | number);
      if (d === null) throw new AdminError(400, 'BAD_DURATION', 'advance must look like 90m, 6h, 30d, 1w2d or milliseconds');
      store.clock.advance(d);
    }
    const scale = num(b['scale']);
    if (scale !== undefined) store.clock.setScale(scale);
    const after = store.now();
    if (after < before) {
      for (const m of Object.values(store.state.media)) m.hw = {};
      for (const v of Object.values(store.state.videos)) v.hw = {};
    }
    store.materializePublicPosts();
    store.touch();
    store.emit('clock', clockInfo());
    return clockInfo();
  });

  f.get('/__admin/scenarios', async () => ({ active: scenarios.list(), presets: PRESETS }));

  f.post('/__admin/scenarios', async (req, reply) => {
    const b = body(req);
    const items = Array.isArray(b['scenarios']) ? (b['scenarios'] as Array<Record<string, unknown>>) : [b];
    const created = [];
    for (const item of items) {
      const preset = str(item['preset']);
      if (!preset) throw new AdminError(400, 'PRESET_REQUIRED', 'preset is required');
      try {
        const count = num(item['count']);
        const probability = num(item['probability']);
        const ttl = item['ttl'] as string | number | undefined;
        created.push(
          scenarios.activate({
            preset,
            scope: (item['scope'] as Record<string, string>) ?? {},
            params: (item['params'] as Record<string, unknown>) ?? {},
            ...(ttl !== undefined && ttl !== null && ttl !== '' ? { ttl } : {}),
            ...(count !== undefined ? { count } : {}),
            ...(probability !== undefined ? { probability } : {}),
          }),
        );
      } catch (e) {
        throw new AdminError(400, 'BAD_SCENARIO', (e as Error).message);
      }
    }
    return reply.code(201).send({ data: created });
  });

  f.delete('/__admin/scenarios/:id', async (req) => {
    const ok = scenarios.remove(String((req.params as Record<string, string>)['id']));
    if (!ok) throw new AdminError(404, 'SCENARIO_NOT_FOUND', 'No such scenario');
    return { ok: true };
  });

  f.delete('/__admin/scenarios', async () => {
    scenarios.clear();
    return { ok: true };
  });

  f.post('/__admin/webhooks/meta/:kind', async (req) => {
    const raw = String((req.params as Record<string, string>)['kind']);
    const kind: WebhookKind | null = raw === 'deauthorize' ? 'deauthorize' : raw === 'delete' || raw === 'data-deletion' ? 'data-deletion' : null;
    if (!kind) throw new AdminError(404, 'UNKNOWN_WEBHOOK', 'Use deauthorize or delete');
    const b = body(req);
    const p = mustPersona(str(b['personaId']));
    const variant = (str(b['variant']) ?? 'valid') as WebhookVariant;
    if (!['valid', 'bad_signature', 'expired', 'malformed'].includes(variant)) throw new AdminError(400, 'BAD_VARIANT', 'variant must be valid|bad_signature|expired|malformed');
    const userIdField = str(b['userIdField']) === 'appScopedId' ? 'appScopedId' : 'igUserId';
    const url = str(b['url']);
    return fireMetaWebhook(app, { kind, personaId: p.id, variant, userIdField, ...(url ? { url } : {}) });
  });

  f.get('/__admin/webhooks', async () => ({ data: store.state.webhooks }));

  f.get('/__admin/tokens', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    return {
      data: Object.values(store.state.tokens)
        .filter((t) => (!q['personaId'] || t.personaId === q['personaId']) && (!q['kind'] || t.kind === q['kind']))
        .sort((a, b) => b.issuedAt - a.issuedAt)
        .slice(0, 500)
        .map(tokenSummary),
    };
  });

  f.get('/__admin/tokens/:token', async (req) => {
    const t = store.token(String((req.params as Record<string, string>)['token']));
    if (!t) throw new AdminError(404, 'TOKEN_NOT_FOUND', 'Unknown token');
    return { ...tokenSummary(t), persona: t.personaId ? personaSummary(mustPersona(t.personaId)) : null };
  });

  f.post('/__admin/tokens/issue', async (req, reply) => {
    const b = body(req);
    const p = mustPersona(str(b['personaId']));
    const kind = (str(b['kind']) ?? 'ig_long') as TokenKind;
    const defaults: Record<string, { gen: () => string; ttl: number | null; scopes: string[]; client: string }> = {
      ig_short: { gen: igToken, ttl: 3600, scopes: ['instagram_business_basic', 'instagram_business_manage_insights'], client: config.igClients[0]?.id ?? '' },
      ig_long: { gen: igToken, ttl: 5183944, scopes: ['instagram_business_basic', 'instagram_business_manage_insights'], client: config.igClients[0]?.id ?? '' },
      fb_user: { gen: fbToken, ttl: 5183999, scopes: ['instagram_basic', 'instagram_manage_insights', 'pages_show_list', 'pages_read_engagement'], client: config.fbClients[0]?.id ?? '' },
      google_access: {
        gen: googleAccessToken,
        ttl: 3599,
        scopes: ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'],
        client: config.googleClients[0]?.id ?? '',
      },
      google_refresh: {
        gen: googleRefreshToken,
        ttl: null,
        scopes: ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'],
        client: config.googleClients[0]?.id ?? '',
      },
    };
    const d = defaults[kind];
    if (!d) throw new AdminError(400, 'BAD_KIND', `kind must be one of ${Object.keys(defaults).join(', ')}`);
    const scopes = Array.isArray(b['scopes']) ? (b['scopes'] as unknown[]).map(String) : d.scopes;
    const ttl = b['ttlSec'] === null ? null : (num(b['ttlSec']) ?? d.ttl);
    const t = issueToken(store, { kind, token: d.gen(), clientId: str(b['clientId']) ?? d.client, personaId: p.id, scopes, ttlSec: ttl, subject: kind === 'fb_user' ? p.fbUserId : null });
    const issuedAgo = parseDuration(str(b['issuedAgo']) ?? '');
    if (issuedAgo) {
      t.issuedAt -= issuedAgo;
      if (t.expiresAt !== null) t.expiresAt -= issuedAgo;
    }
    return reply.code(201).send(tokenSummary(t));
  });

  f.post('/__admin/tokens/:token/:action', async (req) => {
    const { token, action } = req.params as Record<string, string>;
    const t = store.token(token);
    if (!t) throw new AdminError(404, 'TOKEN_NOT_FOUND', 'Unknown token');
    const b = body(req);
    if (action === 'revoke') revokeToken(store, t, str(b['reason']) ?? 'revoked');
    else if (action === 'expire') t.expiresAt = store.now() - 1000;
    else if (action === 'age') {
      const d = parseDuration(str(b['by']) ?? '25h');
      if (d === null) throw new AdminError(400, 'BAD_DURATION', 'by must be a duration');
      t.issuedAt -= d;
      if (t.expiresAt !== null) t.expiresAt -= d;
    } else throw new AdminError(404, 'UNKNOWN_ACTION', 'action must be revoke|expire|age');
    store.touch();
    return tokenSummary(t);
  });

  f.get('/__admin/requests', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    const limit = Math.min(config.requestLogSize, Number(q['limit'] ?? 200) || 200);
    const term = (q['q'] ?? '').toLowerCase();
    const since = Number(q['sinceId'] ?? 0) || 0;
    const data = store.requestLog
      .filter((r) => r.id > since)
      .filter((r) => !q['vhost'] || r.vhost === q['vhost'])
      .filter((r) => !q['personaId'] || r.personaId === q['personaId'])
      .filter((r) => !q['status'] || (q['status'] === 'error' ? r.status >= 400 : String(r.status) === q['status']))
      .filter((r) => !term || `${r.method} ${r.url} ${r.route}`.toLowerCase().includes(term))
      .slice(-limit)
      .reverse();
    return { data };
  });

  f.delete('/__admin/requests', async () => {
    store.requestLog.length = 0;
    return { ok: true };
  });

  f.get('/__admin/hashtags/:id', async (req) => {
    const p = mustPersona((req.params as Record<string, string>)['id']);
    return { igUserId: p.igUserId, limit: 30, data: windowFor(store, p.igUserId).map((h) => ({ ...h, firstQueriedAt: iso(h.firstQueriedAt) })) };
  });

  f.post('/__admin/hashtags/:id/prefill', async (req) => {
    const p = mustPersona((req.params as Record<string, string>)['id']);
    const n = Math.min(30, Math.max(1, num(body(req)['n']) ?? 30));
    prefillWindow(store, p.igUserId, n);
    return { data: windowFor(store, p.igUserId).map((h) => ({ ...h, firstQueriedAt: iso(h.firstQueriedAt) })) };
  });

  f.delete('/__admin/hashtags/:id', async (req) => {
    const p = mustPersona((req.params as Record<string, string>)['id']);
    clearWindow(store, p.igUserId);
    return { ok: true };
  });

  f.post('/__admin/google/id-token', async (req) => {
    const b = body(req);
    const p = mustPersona(str(b['personaId']));
    const aud = str(b['aud']) ?? config.googleClients[0]?.id ?? 'plugin-google-client';
    const nonce = str(b['nonce']) ?? null;
    return { idToken: mintIdToken(app, p, aud, { nonce }), sub: p.googleSub, email: p.email, aud, iss: config.googleIssuer };
  });

  f.get('/__admin/quota', async () => ({
    data: Object.keys(store.state.ytQuota).map((key) => ({ key, ...quotaUsed(store, key) })),
    limit: config.ytQuota,
  }));

  f.delete('/__admin/quota', async () => {
    resetQuota(store);
    return { ok: true };
  });

  const GENERIC: Record<string, Array<{ preset: string; params?: Record<string, unknown> }>> = {
    unavailable: [{ preset: 'net.5xx', params: { status: 503 } }],
    latency_ms: [{ preset: 'net.slow' }],
    rate_limited: [{ preset: 'ig.app_rate_limit' }, { preset: 'fb.page_limit' }, { preset: 'yt.quota_exceeded' }],
    auth_invalid: [{ preset: 'ig.token_expired' }, { preset: 'google.invalid_grant' }],
  };
  const GENERIC_DEFS = [
    { id: 'unavailable', description: 'Every social API answers 503', params: {} },
    { id: 'latency_ms', description: 'Delay every response', params: { ms: 'delay in milliseconds' } },
    { id: 'rate_limited', description: 'Instagram, Facebook and YouTube rate-limit errors', params: {} },
    { id: 'auth_invalid', description: 'Instagram tokens expired and Google refresh grants invalid', params: {} },
  ];

  const scenarioView = () => ({
    definitions: [...GENERIC_DEFS, ...PRESETS.map((p) => ({ id: p.id, description: p.description, params: Object.fromEntries(Object.entries(p.params ?? {}).map(([k, v]) => [k, v.label])) }))],
    active: scenarios.list().map((r) => ({ id: r.preset, ruleId: r.id, target: r.scope.personaId ?? r.scope.token ?? r.scope.mediaId ?? r.scope.videoId, params: r.params, remaining: r.remaining })),
  });

  f.get('/__admin/scenario', async () => scenarioView());

  f.post('/__admin/scenario', async (req) => {
    const b = body(req);
    const items = Array.isArray(b['scenarios']) ? (b['scenarios'] as Array<Record<string, unknown>>) : [b];
    for (const item of items) {
      const id = str(item['id']) ?? str(item['preset']);
      if (!id) throw new AdminError(400, 'PRESET_REQUIRED', 'id is required');
      const target = str(item['target']);
      const params = (item['params'] as Record<string, unknown> | undefined) ?? {};
      const times = num(item['times']);
      const expand = GENERIC[id] ?? [{ preset: id }];
      for (const e of expand) {
        try {
          scenarios.activate({
            preset: e.preset,
            scope: target ? { personaId: target } : {},
            params: { ...(e.params ?? {}), ...params },
            ...(times !== undefined ? { count: times } : {}),
          });
        } catch (err) {
          throw new AdminError(400, 'BAD_SCENARIO', (err as Error).message);
        }
      }
    }
    return { ok: true, ...scenarioView() };
  });

  f.delete('/__admin/scenario', async () => {
    scenarios.clear();
    return { ok: true, ...scenarioView() };
  });

  f.get('/__admin/snapshot', async () => {
    store.state.clock = store.clock.toJSON();
    return { service: 'social', at: iso(store.now()), state: store.state };
  });

  const restoreState = async (req: FastifyRequest) => {
    const b = body(req);
    const next = b['state'] as Record<string, unknown> | undefined;
    if (!next || typeof next !== 'object' || !next['personas']) throw new AdminError(400, 'BAD_SNAPSHOT', 'state with personas is required');
    store.state = next as unknown as typeof store.state;
    store.clock.load(store.state.clock);
    store.rebuildIndexes();
    store.touch();
    store.save(true);
    store.emit('restore', { at: store.now() });
    return { ok: true, service: 'social', clock: clockInfo() };
  };
  f.post('/__admin/restore', restoreState);

  f.post('/__admin/reset', async () => {
    store.reset();
    resetUsage();
    return { ok: true, clock: clockInfo() };
  });

  f.post('/__admin/snapshot', async () => {
    store.save(true);
    return { ok: true, file: config.stateMode === 'snapshot' ? config.stateFile : null };
  });
}
