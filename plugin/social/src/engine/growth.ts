import { type Rng, unitFor } from '../lib/prng.ts';
import { DAY, HOUR } from '../lib/time.ts';
import { SAVE_SHARE_RATES } from '../seed/pools.ts';
import type { Curve, Media, Persona, ProductType, Video } from '../types.ts';

export type CurveKind = ProductType | 'LONG' | 'SHORT';

const TYPE_MULT: Record<CurveKind, number> = { REELS: 1.35, FEED: 0.6, STORY: 0.22, LONG: 1, SHORT: 1.2 };
const T50: Record<CurveKind, [number, number]> = { REELS: [7, 13], FEED: [4, 8], STORY: [4, 8], LONG: [36, 60], SHORT: [10, 18] };
const K: Record<CurveKind, number> = { REELS: 0.028, FEED: 0.06, STORY: 0.15, LONG: 0.012, SHORT: 0.03 };
const TAIL: Record<CurveKind, number> = { REELS: 0.004, FEED: 0.001, STORY: 0, LONG: 0.015, SHORT: 0.006 };

export interface CurveInput {
  avgViews: number;
  kind: CurveKind;
  category: string;
  er: number;
  followers: number;
  sponsored: boolean;
  peakOverride?: number;
}

export function makeCurve(rng: Rng, input: CurveInput): Curve {
  const mu = Math.log(Math.max(50, input.avgViews)) - 0.18;
  const peak =
    input.peakOverride ?? Math.max(30, Math.round(rng.lognormal(mu, 0.6) * TYPE_MULT[input.kind] * (input.sponsored ? 0.85 : 1)));
  const [t0, t1] = T50[input.kind];
  const engagementPerPost = (input.er / 100) * input.followers;
  const baseLike = (engagementPerPost * 0.85) / Math.max(1, input.avgViews);
  const likeRate = Math.min(0.35, Math.max(0.008, baseLike)) * rng.float(0.8, 1.2);
  const ss = SAVE_SHARE_RATES[input.category] ?? { save: 0.02, share: 0.012 };
  const viral = (input.kind === 'REELS' || input.kind === 'SHORT') && rng.chance(0.05);
  return {
    peak,
    t50Hours: rng.float(t0, t1),
    k: K[input.kind] * rng.float(0.8, 1.25),
    tailDailyPct: TAIL[input.kind] * rng.float(0.6, 1.4),
    likeRate,
    commentRate: rng.float(0.01, 0.04),
    saveRate: ss.save * rng.float(0.7, 1.3),
    shareRate: ss.share * rng.float(0.7, 1.3),
    reachRatio: rng.float(0.55, 0.8),
    watchRatio: rng.float(0.3, 0.65),
    noise: 0.03,
    viralAtHours: viral ? rng.float(24, 240) : null,
    viralMult: viral ? rng.float(1.5, 4) : 0,
  };
}

export function curveValue(c: Curve, hours: number, kind: CurveKind): number {
  if (hours <= 0) return 0;
  if (kind === 'STORY') {
    const h = Math.min(24, hours);
    return c.peak * (1 - Math.pow(1 - h / 24, 2));
  }
  const s = Math.max(1, c.t50Hours / 3);
  const r0 = 1 / (1 + Math.exp(c.t50Hours / s));
  const ramp = (1 / (1 + Math.exp(-(hours - c.t50Hours) / s)) - r0) / (1 - r0);
  const sat = 1 - Math.exp(-c.k * hours);
  let v = c.peak * (0.6 * ramp + 0.4 * sat);
  if (hours > 72) v += c.peak * c.tailDailyPct * 30 * (1 - Math.exp(-(hours - 72) / (24 * 30)));
  if (c.viralAtHours !== null && hours > c.viralAtHours) v += c.peak * c.viralMult * (1 - Math.exp(-(hours - c.viralAtHours) / 24));
  return v;
}

export function mediaKind(m: Media): CurveKind {
  return m.productType;
}

export function videoKind(v: Video): CurveKind {
  return v.isShort ? 'SHORT' : 'LONG';
}

export interface MediaMetrics {
  views: number;
  reach: number;
  likes: number;
  comments: number;
  saved: number;
  shares: number;
  reposts: number;
  total_interactions: number;
  follows: number;
  profile_visits: number;
  profile_activity: number;
  replies: number;
  navigation: number;
  ig_reels_avg_watch_time: number;
  crossposted_views: number;
  facebook_views: number;
  reels_skip_rate: number;
  link_clicks: number;
}

export const MEDIA_METRIC_KEYS: Array<keyof MediaMetrics> = [
  'views',
  'reach',
  'likes',
  'comments',
  'saved',
  'shares',
  'reposts',
  'total_interactions',
  'follows',
  'profile_visits',
  'profile_activity',
  'replies',
  'navigation',
  'ig_reels_avg_watch_time',
  'crossposted_views',
  'facebook_views',
  'reels_skip_rate',
  'link_clicks',
];

function deriveFromViews(m: Media, views: number): MediaMetrics {
  const c = m.curve;
  const reach = views * c.reachRatio;
  const likes = views * c.likeRate;
  const comments = likes * c.commentRate;
  const saved = views * c.saveRate;
  const shares = views * c.shareRate;
  const reposts = shares * 0.1;
  const dur = m.durationSec ?? 20;
  return {
    views,
    reach,
    likes,
    comments,
    saved,
    shares,
    reposts,
    total_interactions: likes + comments + saved + shares + reposts,
    follows: reach * 0.002,
    profile_visits: reach * 0.02,
    profile_activity: reach * 0.006,
    replies: m.productType === 'STORY' ? reach * 0.01 : 0,
    navigation: m.productType === 'STORY' ? reach * 0.85 : 0,
    ig_reels_avg_watch_time: Math.round(dur * 1000 * c.watchRatio),
    crossposted_views: views * 0.05,
    facebook_views: views * 0.04,
    reels_skip_rate: Math.round((1 - c.watchRatio) * 60 * 10) / 10,
    link_clicks: m.productType === 'STORY' ? reach * 0.004 : 0,
  };
}

export function rawMediaMetrics(m: Media, atMs: number): MediaMetrics {
  const hours = (atMs - m.publishedAt) / HOUR;
  return deriveFromViews(m, curveValue(m.curve, hours, mediaKind(m)));
}

const NON_MONOTONIC = new Set<string>(['ig_reels_avg_watch_time', 'reels_skip_rate']);

export function observeMedia(m: Media, atMs: number, ns: 'pub' | 'ins', correction = 0): MediaMetrics {
  const hours = (atMs - m.publishedAt) / HOUR;
  const effHours = m.productType === 'STORY' ? Math.min(24, hours) : hours;
  const bucket = Math.floor(effHours);
  const noise = 1 + m.curve.noise * (unitFor('noise', m.id, bucket) - 0.5);
  const base = deriveFromViews(m, curveValue(m.curve, effHours, mediaKind(m)) * (effHours > 0 ? noise : 0));
  const out = { ...base };
  for (const key of MEDIA_METRIC_KEYS) {
    const override = m.overrides[key];
    let v = override !== undefined ? override : Math.round(base[key]);
    if (!NON_MONOTONIC.has(key) && override === undefined) {
      const hwKey = `${ns}:${key}`;
      const prev = m.hw[hwKey] ?? 0;
      if (correction > 0) {
        v = Math.floor(Math.max(v, prev) * (1 - correction));
        m.hw[hwKey] = v;
      } else {
        v = Math.max(v, prev);
        m.hw[hwKey] = v;
      }
    }
    out[key] = v;
  }
  out.total_interactions = m.overrides['total_interactions'] ?? out.likes + out.comments + out.saved + out.shares + out.reposts;
  return out;
}

export interface VideoMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  dislikes: number;
  estimatedMinutesWatched: number;
  averageViewDuration: number;
  averageViewPercentage: number;
  subscribersGained: number;
  subscribersLost: number;
}

function deriveVideo(v: Video, views: number): VideoMetrics {
  const c = v.curve;
  const likes = views * c.likeRate;
  const avgDur = v.durationSec * c.watchRatio;
  const gained = views * 0.004;
  return {
    views,
    likes,
    comments: likes * c.commentRate,
    shares: views * c.shareRate,
    dislikes: likes * 0.03,
    estimatedMinutesWatched: (views * avgDur) / 60,
    averageViewDuration: Math.round(avgDur),
    averageViewPercentage: Math.round(c.watchRatio * 10000) / 100,
    subscribersGained: gained,
    subscribersLost: gained * 0.15,
  };
}

export function rawVideoMetrics(v: Video, atMs: number): VideoMetrics {
  const hours = (atMs - v.publishedAt) / HOUR;
  return deriveVideo(v, curveValue(v.curve, hours, videoKind(v)));
}

export function observeVideo(v: Video, atMs: number): VideoMetrics {
  const hours = (atMs - v.publishedAt) / HOUR;
  const bucket = Math.floor(hours);
  const noise = 1 + v.curve.noise * (unitFor('noise', v.id, bucket) - 0.5);
  const base = deriveVideo(v, curveValue(v.curve, hours, videoKind(v)) * (hours > 0 ? noise : 0));
  const out = { ...base };
  for (const key of Object.keys(base) as Array<keyof VideoMetrics>) {
    const override = v.overrides[key];
    let val = override !== undefined ? override : Math.round(base[key]);
    if (override === undefined && key !== 'averageViewDuration' && key !== 'averageViewPercentage') {
      const prev = v.hw[key] ?? 0;
      val = Math.max(val, prev);
      v.hw[key] = val;
    }
    out[key] = val;
  }
  return out;
}

export function followersAt(p: Persona, atMs: number): number {
  const days = (atMs - p.followersAnchor) / DAY;
  return Math.max(0, Math.round(p.followersBase * Math.pow(1 + p.followerDailyPct / 100, days)));
}

export function subscribersAt(p: Persona, atMs: number): number {
  if (!p.yt) return 0;
  const days = (atMs - p.followersAnchor) / DAY;
  return Math.max(0, Math.round(p.yt.subscribersBase * Math.pow(1 + (p.followerDailyPct * 0.8) / 100, days)));
}

export function roundSigFigs(n: number, figs = 3): number {
  if (n <= 0) return 0;
  const digits = Math.floor(Math.log10(n)) + 1;
  if (digits <= figs) return Math.round(n);
  const f = Math.pow(10, digits - figs);
  return Math.floor(n / f) * f;
}

export function seriesFor(m: Media, fromMs: number, toMs: number, points: number): Array<{ t: number; views: number; likes: number }> {
  const out: Array<{ t: number; views: number; likes: number }> = [];
  const start = Math.max(m.publishedAt, fromMs);
  const span = Math.max(1, toMs - start);
  for (let i = 0; i <= points; i++) {
    const t = start + (span * i) / points;
    const r = rawMediaMetrics(m, t);
    out.push({ t, views: Math.round(r.views), likes: Math.round(r.likes) });
  }
  return out;
}

export function videoSeries(v: Video, fromMs: number, toMs: number, points: number): Array<{ t: number; views: number; likes: number }> {
  const out: Array<{ t: number; views: number; likes: number }> = [];
  const start = Math.max(v.publishedAt, fromMs);
  const span = Math.max(1, toMs - start);
  for (let i = 0; i <= points; i++) {
    const t = start + (span * i) / points;
    const r = rawVideoMetrics(v, t);
    out.push({ t, views: Math.round(r.views), likes: Math.round(r.likes) });
  }
  return out;
}
