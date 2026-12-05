import type { FastifyInstance } from 'fastify';
import { config } from '../config.ts';
import type { App } from '../context.ts';
import { rawVideoMetrics, type VideoMetrics } from '../engine/growth.ts';
import { GoogleError, qs } from '../lib/http.ts';
import { DAY, isoDate, parseDateParam } from '../lib/time.ts';
import type { Persona, Video } from '../types.ts';
import { googleBearer, hasAny, insufficientScopes, invalidCredentials, YTA_SCOPES } from './google-common.ts';

const METRICS: Record<string, 'INTEGER' | 'FLOAT'> = {
  views: 'INTEGER',
  likes: 'INTEGER',
  dislikes: 'INTEGER',
  comments: 'INTEGER',
  shares: 'INTEGER',
  estimatedMinutesWatched: 'INTEGER',
  averageViewDuration: 'INTEGER',
  averageViewPercentage: 'FLOAT',
  subscribersGained: 'INTEGER',
  subscribersLost: 'INTEGER',
  viewerPercentage: 'FLOAT',
};
const DIMENSIONS = ['day', 'month', 'video', 'country', 'ageGroup', 'gender', 'creatorContentType'];
const AGE_MAP: Record<string, string> = {
  '13-17': 'age13-17',
  '18-24': 'age18-24',
  '25-34': 'age25-34',
  '35-44': 'age35-44',
  '45-54': 'age45-54',
  '55-64': 'age55-64',
  '65+': 'age65-',
};
const GENDER_MAP: Record<string, string> = { F: 'female', M: 'male', U: 'user_specified' };

type Sums = { views: number; likes: number; dislikes: number; comments: number; shares: number; minutes: number; gained: number; lost: number; pctWeighted: number };

function badRequest(message: string, reason = 'badRequest'): GoogleError {
  return new GoogleError(400, reason, message, 'global', 'INVALID_ARGUMENT');
}

function parseFilters(raw: string | undefined): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('==');
    if (idx <= 0) throw badRequest(`Invalid filter expression: ${part}`, 'invalid');
    const key = part.slice(0, idx).trim();
    if (!['video', 'country', 'creatorContentType', 'uploaderType', 'liveOrOnDemand', 'subscribedStatus'].includes(key)) {
      throw badRequest(`Unknown identifier (${key}) given in field parameters.filters.`, 'invalid');
    }
    out[key] = part
      .slice(idx + 2)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return out;
}

function contentType(v: Video): string {
  return v.isShort ? 'SHORTS' : 'VIDEO_ON_DEMAND';
}

function emptySums(): Sums {
  return { views: 0, likes: 0, dislikes: 0, comments: 0, shares: 0, minutes: 0, gained: 0, lost: 0, pctWeighted: 0 };
}

function add(s: Sums, d: VideoMetrics, share: number, pct: number): void {
  s.views += d.views * share;
  s.likes += d.likes * share;
  s.dislikes += d.dislikes * share;
  s.comments += d.comments * share;
  s.shares += d.shares * share;
  s.minutes += d.estimatedMinutesWatched * share;
  s.gained += d.subscribersGained * share;
  s.lost += d.subscribersLost * share;
  s.pctWeighted += pct * d.views * share;
}

function metricValue(name: string, s: Sums): number {
  switch (name) {
    case 'views':
      return Math.round(s.views);
    case 'likes':
      return Math.round(s.likes);
    case 'dislikes':
      return Math.round(s.dislikes);
    case 'comments':
      return Math.round(s.comments);
    case 'shares':
      return Math.round(s.shares);
    case 'estimatedMinutesWatched':
      return Math.round(s.minutes);
    case 'averageViewDuration':
      return s.views > 0 ? Math.round((s.minutes * 60) / s.views) : 0;
    case 'averageViewPercentage':
      return s.views > 0 ? Math.round((s.pctWeighted / s.views) * 100) / 100 : 0;
    case 'subscribersGained':
      return Math.round(s.gained);
    case 'subscribersLost':
      return Math.round(s.lost);
    default:
      return 0;
  }
}

function delta(v: Video, from: number, to: number): VideoMetrics {
  const a = rawVideoMetrics(v, from);
  const b = rawVideoMetrics(v, to);
  return {
    views: Math.max(0, b.views - a.views),
    likes: Math.max(0, b.likes - a.likes),
    comments: Math.max(0, b.comments - a.comments),
    shares: Math.max(0, b.shares - a.shares),
    dislikes: Math.max(0, b.dislikes - a.dislikes),
    estimatedMinutesWatched: Math.max(0, b.estimatedMinutesWatched - a.estimatedMinutesWatched),
    averageViewDuration: b.averageViewDuration,
    averageViewPercentage: b.averageViewPercentage,
    subscribersGained: Math.max(0, b.subscribersGained - a.subscribersGained),
    subscribersLost: Math.max(0, b.subscribersLost - a.subscribersLost),
  };
}

export function registerYta(f: FastifyInstance, app: App): void {
  const { store, scenarios } = app;

  f.get('/v2/reports', async (req, reply) => {
    const auth = googleBearer(app, req);
    if (!auth) throw invalidCredentials();
    const denied = scenarios.take('google.scope_denied', { personaId: auth.persona.id, token: auth.token.token });
    if (denied) req.hx.scenario = denied.preset;
    if (denied || !hasAny(auth.token.scopes, YTA_SCOPES)) throw insufficientScopes();
    const q = qs(req);
    const ids = q['ids'];
    if (!ids) throw badRequest('Required parameter: ids', 'required');
    const persona: Persona = auth.persona;
    const m = /^channel==(.+)$/.exec(ids);
    if (!m || (m[1] !== 'MINE' && m[1] !== persona.yt?.channelId) || !persona.yt) {
      throw new GoogleError(403, 'forbidden', 'Forbidden', 'global', 'PERMISSION_DENIED');
    }
    const start = parseDateParam(q['startDate']);
    const end = parseDateParam(q['endDate']);
    if (start === null) throw badRequest('Required parameter: startDate', 'required');
    if (end === null) throw badRequest('Required parameter: endDate', 'required');
    if (end < start) throw badRequest('The start date must be before or equal to the end date.', 'invalid');
    const metrics = (q['metrics'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (metrics.length === 0) throw badRequest('Required parameter: metrics', 'required');
    for (const name of metrics) if (!METRICS[name]) throw badRequest(`Unknown identifier (${name}) given in field parameters.metrics.`, 'invalid');
    const dims = (q['dimensions'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    for (const d of dims) if (!DIMENSIONS.includes(d)) throw badRequest(`Unknown identifier (${d}) given in field parameters.dimensions.`, 'invalid');
    const demographic = dims.some((d) => d === 'ageGroup' || d === 'gender');
    if (demographic && (metrics.some((x) => x !== 'viewerPercentage') || dims.some((d) => d !== 'ageGroup' && d !== 'gender'))) {
      throw badRequest('The query is not supported. Check the documentation at https://developers.google.com/youtube/analytics/v2/available_reports for a list of supported queries.');
    }
    if (!demographic && metrics.includes('viewerPercentage')) {
      throw badRequest('The query is not supported. Check the documentation at https://developers.google.com/youtube/analytics/v2/available_reports for a list of supported queries.');
    }
    const maxResults = q['maxResults'] ? Number(q['maxResults']) : null;
    if (maxResults !== null && (!Number.isInteger(maxResults) || maxResults < 1 || (dims.includes('video') && maxResults > 200))) {
      throw badRequest(`Invalid value '${q['maxResults']}' for maxResults.`, 'invalid');
    }
    const startIndex = q['startIndex'] ? Math.max(1, Number(q['startIndex'])) : 1;
    const filters = parseFilters(q['filters']);

    const today = Math.floor(store.now() / DAY) * DAY;
    const effEnd = Math.min(end, today - config.ytaLagDays * DAY);
    const columnHeaders = [
      ...dims.map((name) => ({ name, columnType: 'DIMENSION', dataType: 'STRING' })),
      ...metrics.map((name) => ({ name, columnType: 'METRIC', dataType: METRICS[name] })),
    ];
    let rows: Array<Array<string | number>> = [];

    if (demographic) {
      if (effEnd >= start) {
        const d = persona.demographics;
        let combos: Array<{ keys: Record<string, string>; share: number }> = [{ keys: {}, share: 1 }];
        for (const dim of dims) {
          const src = dim === 'ageGroup' ? d.age : d.gender;
          const map = dim === 'ageGroup' ? AGE_MAP : GENDER_MAP;
          const next: Array<{ keys: Record<string, string>; share: number }> = [];
          for (const c of combos) for (const [k, s] of Object.entries(src)) next.push({ keys: { ...c.keys, [dim]: map[k] ?? k }, share: c.share * s });
          combos = next;
        }
        rows = combos.map((c) => [...dims.map((dim) => c.keys[dim] ?? ''), Math.round(c.share * 1000) / 10]);
      }
    } else if (effEnd >= start) {
      const videoFilter = filters['video'];
      const typeFilter = filters['creatorContentType'];
      const countryFilter = filters['country'];
      const countries = Object.entries(persona.demographics.country);
      const groups = new Map<string, { keys: Record<string, string>; sums: Sums }>();
      const videos = store.videosOf(persona.id).filter((v) => {
        if (v.publishedAt >= effEnd + DAY) return false;
        if (videoFilter && !videoFilter.includes(v.id) && !v.aliases.some((a) => videoFilter.includes(a))) return false;
        if (typeFilter && !typeFilter.includes(contentType(v))) return false;
        return true;
      });
      for (const v of videos) {
        const firstDay = Math.max(start, Math.floor(v.publishedAt / DAY) * DAY);
        for (let day = firstDay; day <= effEnd; day += DAY) {
          const dlt = delta(v, Math.max(day, v.publishedAt), day + DAY);
          if (dlt.views <= 0 && dlt.likes <= 0) continue;
          const splits: Array<[string, number]> = dims.includes('country') || countryFilter ? countries : [['', 1]];
          for (const [country, share] of splits) {
            if (countryFilter && !countryFilter.includes(country)) continue;
            const keys: Record<string, string> = {};
            for (const dim of dims) {
              if (dim === 'day') keys[dim] = isoDate(day);
              else if (dim === 'month') keys[dim] = isoDate(day).slice(0, 7);
              else if (dim === 'video') keys[dim] = videoFilter?.find((x) => v.aliases.includes(x)) ?? v.id;
              else if (dim === 'country') keys[dim] = country;
              else if (dim === 'creatorContentType') keys[dim] = contentType(v);
            }
            const key = dims.map((dim) => keys[dim]).join('|');
            const g = groups.get(key) ?? { keys, sums: emptySums() };
            add(g.sums, dlt, share, dlt.averageViewPercentage);
            groups.set(key, g);
          }
        }
      }
      rows = [...groups.values()].map((g) => [...dims.map((dim) => g.keys[dim] ?? ''), ...metrics.map((name) => metricValue(name, g.sums))]);
      if (dims.length === 0 && rows.length === 0) rows = [metrics.map(() => 0)];
      if (dims.includes('day') || dims.includes('month')) {
        const idx = dims.includes('day') ? dims.indexOf('day') : dims.indexOf('month');
        rows.sort((a, b) => String(a[idx]).localeCompare(String(b[idx])));
      }
    }

    const sort = (q['sort'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (sort.length > 0) {
      const names = columnHeaders.map((c) => c.name);
      for (const s of sort) if (!names.includes(s.replace(/^-/, ''))) throw badRequest(`Unknown identifier (${s}) given in field parameters.sort.`, 'invalid');
      rows.sort((a, b) => {
        for (const s of sort) {
          const desc = s.startsWith('-');
          const i = names.indexOf(s.replace(/^-/, ''));
          const av = a[i] as string | number;
          const bv = b[i] as string | number;
          if (av === bv) continue;
          const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
          return desc ? -cmp : cmp;
        }
        return 0;
      });
    }
    rows = rows.slice(startIndex - 1, maxResults !== null ? startIndex - 1 + maxResults : undefined);
    const body: Record<string, unknown> = { kind: 'youtubeAnalytics#resultTable', columnHeaders };
    if (rows.length > 0) body['rows'] = rows;
    return reply.send(body);
  });
}
