import type { CreatorTier, SocialPlatform } from '@velvet/shared';
import type { BenchmarkMetric } from './tiers.js';
import { clamp, mad as madOf, median, robustZ, round, scoreHigherBetter, scoreTwoSided } from './stats.js';

export const TRUST_MODEL_VERSION = 'rules-v1';

export type TrustBand = 'excellent' | 'good' | 'review' | 'high_risk' | 'unverified';

export interface PeerStat {
  median: number;
  mad: number;
  p10: number;
  p90: number;
  p99: number | null;
}

export interface PostSample {
  postedAt: Date;
  mediaType: string;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
}

export interface FollowerPoint {
  day: Date;
  followers: number;
}

export interface CommentSample {
  mediaId: string;
  mediaPostedAt: Date;
  usernameHash: string;
  text: string;
  postedAt: Date;
}

export interface Demographics {

  country?: Record<string, number>;

  age?: Record<string, number>;
}

export interface ReliabilityInput {

  completed: number;

  onTime: number;

  dropped: number;

  avgBrandRating: number | null;

  upheldDisputes12m: number;
}

export interface TrustInputs {
  platform: SocialPlatform;
  tier: CreatorTier;
  followers: number;
  posts: PostSample[];
  followerSeries: FollowerPoint[];
  demographics: Demographics | null;
  declaredMarket: string;
  comments: CommentSample[];
  reliability: ReliabilityInput;
  peers: Partial<Record<BenchmarkMetric, PeerStat>>;
  insightsAsOf: Date | null;
  hasValidToken: boolean;
  upheldFraud: boolean;
  previous: { score: number | null; band: TrustBand; computedAt: Date } | null;
  now: Date;
}

export interface TrustComponent {
  key: string;
  label: string;
  score: number;

  weight: number;
  peerMedian: number | null;
  value: number | null;
  z: number | null;
  reason: string;
}

export interface TrustResult {
  score: number | null;
  rawScore: number | null;
  authenticity: number | null;
  reliability: number | null;
  freshness: number;
  confidence: number;
  band: TrustBand;
  stale: boolean;
  components: TrustComponent[];
  reasons: string[];
  caps: string[];
  modelVersion: string;

  unexplainedSpikes90d: number;
}

const AUTH_WEIGHT = 0.65;
const REL_WEIGHT = 0.35;
const A_WEIGHTS = { a1: 0.2, a2: 0.15, a3: 0.15, a4: 0.2, a5: 0.15, a6: 0.15 } as const;
const RELIABILITY_PRIOR = 70;
const RELIABILITY_K = 3;
const DAY = 86_400_000;
const MAX_DAILY_DELTA = 10;
const BAND_HYSTERESIS = 2;

const BOT_FARM_COUNTRIES = new Set(['BR', 'ID', 'RU', 'TR', 'EG', 'PK', 'BD', 'NG', 'VN', 'IR', 'IQ', 'DZ', 'MA', 'KE']);

function fmt(n: number, digits = 1): string {
  return Number.isFinite(n) ? n.toFixed(digits) : 'n/a';
}

function pct(n: number): string {
  return `${fmt(n * 100)}%`;
}

function perfOf(p: PostSample): number | null {
  return p.views ?? p.reach;
}

function interactions(p: PostSample): number {
  return (p.likes ?? 0) + (p.comments ?? 0) + (p.saves ?? 0) + (p.shares ?? 0);
}

export function bandFor(score: number | null): TrustBand {
  if (score === null) return 'unverified';
  if (score >= 80) return 'excellent';
  if (score >= 65) return 'good';
  if (score >= 50) return 'review';
  return 'high_risk';
}

const BAND_FLOOR: Record<Exclude<TrustBand, 'unverified'>, number> = { excellent: 80, good: 65, review: 50, high_risk: 0 };

export function bandWithHysteresis(score: number | null, previous: TrustBand | null): TrustBand {
  const band = bandFor(score);
  if (score === null || !previous || previous === 'unverified' || previous === band) return band;
  const prevFloor = BAND_FLOOR[previous];
  const prevCeil = previous === 'excellent' ? 101 : (Object.values(BAND_FLOOR).filter((f) => f > prevFloor).sort((a, b) => a - b)[0] ?? 101);
  const insidePrevWithMargin = score >= prevFloor - BAND_HYSTERESIS && score < prevCeil + BAND_HYSTERESIS;
  return insidePrevWithMargin ? previous : band;
}

function neutral(key: string, label: string, weight: number, value: number, reason: string): TrustComponent {
  return { key, label, score: value, weight, peerMedian: null, value: null, z: null, reason };
}

function a1Reach(inp: TrustInputs, w: number): TrustComponent {
  const ratios = inp.posts
    .map((p) => {
      const perf = perfOf(p);
      return perf !== null && inp.followers > 0 ? perf / inp.followers : null;
    })
    .filter((v): v is number => v !== null);
  const peer = inp.peers.reach_ratio;
  if (ratios.length < 3 || !peer) {
    return neutral('reach', 'Reach authenticity', w, 60, 'Not enough posts with reach/views to compare with peers');
  }
  const x = median(ratios) ?? 0;
  const z = robustZ(x, peer.median, peer.mad);
  const score = scoreHigherBetter(z);
  const reason =
    z < -1
      ? `Median reach is ${pct(x)} of followers vs ${pct(peer.median)} for ${inp.tier} peers — audience may be inactive or inflated`
      : `Median reach ${pct(x)} of followers (peer median ${pct(peer.median)})`;
  return { key: 'reach', label: 'Reach authenticity', score: round(score, 1), weight: w, peerMedian: peer.median, value: x, z: round(z, 2), reason };
}

function a2EngagementFit(inp: TrustInputs, w: number): TrustComponent {
  const ers = inp.posts
    .map((p) => {
      const denom = perfOf(p);
      return denom && denom > 0 ? interactions(p) / denom : null;
    })
    .filter((v): v is number => v !== null);
  const peer = inp.peers.er_reach;
  if (ers.length < 3 || !peer) {
    return neutral('engagement_fit', 'Engagement-rate fit', w, 60, 'Not enough post insights to assess engagement rate');
  }
  const x = median(ers) ?? 0;
  const z = robustZ(x, peer.median, peer.mad);
  let score = scoreTwoSided(z);
  let reason = `Engagement ${pct(x)} of reach (peer median ${pct(peer.median)})`;
  if (x < peer.p10) {
    score = Math.min(score, 40);
    reason = `Engagement ${pct(x)} of reach is below the ${inp.tier} P10 (${pct(peer.p10)})`;
  } else if (peer.p99 !== null && x > peer.p99) {
    score = Math.min(score, 40);
    reason = `Engagement ${pct(x)} of reach is implausibly high (above P99 ${pct(peer.p99)}) — possible pods/bought likes`;
  }
  return { key: 'engagement_fit', label: 'Engagement-rate fit', score: round(score, 1), weight: w, peerMedian: peer.median, value: x, z: round(z, 2), reason };
}

function a3Composition(inp: TrustInputs, w: number): TrustComponent {
  const withInter = inp.posts.filter((p) => interactions(p) > 0);
  if (withInter.length < 3) {
    return neutral('composition', 'Engagement composition', w, 60, 'Not enough engagement data');
  }
  const hasSaveShare = withInter.some((p) => p.saves !== null || p.shares !== null);
  const ssRatios = withInter.map((p) => ((p.saves ?? 0) + (p.shares ?? 0)) / interactions(p));
  const lpc = withInter.filter((p) => (p.comments ?? 0) > 0).map((p) => (p.likes ?? 0) / (p.comments ?? 1));

  const parts: Array<{ s: number; w: number }> = [];
  const notes: string[] = [];
  let value: number | null = null;
  let peerMedian: number | null = null;
  let zOut: number | null = null;

  const ssPeer = inp.peers.save_share_ratio;
  if (hasSaveShare && ssPeer) {
    const x = median(ssRatios) ?? 0;
    const z = robustZ(x, ssPeer.median, ssPeer.mad);
    parts.push({ s: scoreHigherBetter(z), w: 0.6 });
    value = x;
    peerMedian = ssPeer.median;
    zOut = round(z, 2);
    notes.push(z < -1 ? `Low saves+shares share (${pct(x)} vs peer ${pct(ssPeer.median)}) — like-heavy engagement` : `Saves+shares ${pct(x)} of interactions`);
  }
  const lpcPeer = inp.peers.likes_per_comment;
  if (lpc.length >= 3 && lpcPeer) {
    const x = median(lpc) ?? 0;
    const z = robustZ(Math.log(Math.max(x, 1)), Math.log(Math.max(lpcPeer.median, 1)), Math.max(lpcPeer.mad / Math.max(lpcPeer.median, 1), 0.05));
    parts.push({ s: scoreTwoSided(z), w: 0.4 });
    if (value === null) {
      value = x;
      peerMedian = lpcPeer.median;
      zOut = round(z, 2);
    }
    notes.push(Math.abs(z) > 1.5 ? `Unusual likes-per-comment ratio (${fmt(x, 0)} vs typical ${fmt(lpcPeer.median, 0)})` : `${fmt(x, 0)} likes per comment`);
  }
  if (parts.length === 0) return neutral('composition', 'Engagement composition', w, 60, 'Composition signals unavailable');
  const totalW = parts.reduce((s, p) => s + p.w, 0);
  const score = parts.reduce((s, p) => s + p.s * p.w, 0) / totalW;
  return { key: 'composition', label: 'Engagement composition', score: round(score, 1), weight: w, peerMedian, value, z: zOut, reason: notes.join('; ') };
}

export interface GrowthAnalysis {
  spikes: Array<{ day: Date; delta: number; explained: boolean }>;
  purges: Array<{ day: Date; delta: number }>;
  stepFlats: number;
}

export function analyzeGrowth(series: FollowerPoint[], posts: PostSample[]): GrowthAnalysis {
  const sorted = [...series].sort((a, b) => a.day.getTime() - b.day.getTime());
  const deltas: Array<{ day: Date; delta: number }> = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (!prev || !cur) continue;
    const gapDays = Math.max(1, Math.round((cur.day.getTime() - prev.day.getTime()) / DAY));
    deltas.push({ day: cur.day, delta: (cur.followers - prev.followers) / gapDays });
  }
  const perfs = posts.map(perfOf).filter((v): v is number => v !== null);
  const baselineReach = median(perfs) ?? 0;
  const spikes: GrowthAnalysis['spikes'] = [];
  const purges: GrowthAnalysis['purges'] = [];
  let stepFlats = 0;

  for (let i = 0; i < deltas.length; i++) {
    const d = deltas[i];
    if (!d) continue;
    const window = deltas.slice(Math.max(0, i - 28), i).map((x) => x.delta);
    if (window.length < 7) continue;
    const m = median(window) ?? 0;
    const md = madOf(window) ?? 0;
    const spread = Math.max(6 * md, Math.abs(m) * 0.5, 5);
    const followersThatDay = sorted.find((p) => p.day.getTime() === d.day.getTime())?.followers ?? 0;
    if (d.delta > m + spread) {
      const explained = posts.some((p) => {
        const perf = perfOf(p);
        const dt = d.day.getTime() - p.postedAt.getTime();
        return perf !== null && baselineReach > 0 && dt >= -DAY && dt <= 2 * DAY && perf > 3 * baselineReach;
      });
      spikes.push({ day: d.day, delta: Math.round(d.delta), explained });

      const after = deltas.slice(i + 1, i + 8).map((x) => x.delta);
      if (!explained && after.length >= 5 && (median(after) ?? 0) <= Math.max(m, 0)) stepFlats++;
    } else if (d.delta < m - spread && d.delta < -0.01 * Math.max(followersThatDay, 1)) {
      purges.push({ day: d.day, delta: Math.round(d.delta) });
    }
  }
  return { spikes, purges, stepFlats };
}

function a4Growth(inp: TrustInputs, w: number, growth: GrowthAnalysis, cutoff90: number): TrustComponent {
  if (inp.followerSeries.length < 8) {
    return neutral('growth', 'Follower growth integrity', w, 70, 'Follower history shorter than a week — growth not yet assessed');
  }
  const unexplained = growth.spikes.filter((s) => !s.explained && s.day.getTime() >= cutoff90);
  const purges90 = growth.purges.filter((p) => p.day.getTime() >= cutoff90);
  let score = 100 - 25 * unexplained.length - 15 * purges90.length - 10 * growth.stepFlats;
  score = clamp(score);
  const notes: string[] = [];
  for (const s of unexplained.slice(0, 3)) {
    notes.push(`Follower spike +${s.delta.toLocaleString('en-IN')} on ${s.day.toISOString().slice(0, 10)} with no post above baseline reach`);
  }
  for (const p of purges90.slice(0, 2)) {
    notes.push(`Follower drop ${p.delta.toLocaleString('en-IN')} on ${p.day.toISOString().slice(0, 10)} (possible purge of fake followers)`);
  }
  if (growth.stepFlats > 0) notes.push(`${growth.stepFlats} step-up-then-flat growth pattern(s)`);
  return {
    key: 'growth',
    label: 'Follower growth integrity',
    score,
    weight: w,
    peerMedian: null,
    value: unexplained.length,
    z: null,
    reason: notes.length ? notes.join('; ') : 'Organic follower growth, no unexplained spikes in 90 days',
  };
}

function a5Audience(inp: TrustInputs, w: number): TrustComponent {
  const country = inp.demographics?.country;
  if (!country || Object.keys(country).length === 0) {
    return neutral('audience', 'Audience geo/age fit', w, 60, 'Audience demographics unavailable (needs ≥100 followers and insights permission)');
  }
  const market = inp.declaredMarket.toUpperCase();
  const home = country[market] ?? 0;
  let score = home >= 0.7 ? 100 : clamp(30 + (70 * (home - 0.2)) / 0.5, 30, 100);
  const notes = [`${pct(home)} of audience in ${market}`];
  const farm = Object.entries(country)
    .filter(([c]) => c.toUpperCase() !== market && BOT_FARM_COUNTRIES.has(c.toUpperCase()))
    .reduce((s, [, v]) => s + v, 0);
  if (farm > 0.25) {
    score -= 30;
    notes.push(`${pct(farm)} of audience from countries unrelated to the content language`);
  }
  const teen = inp.demographics?.age?.['13-17'] ?? 0;
  if (teen > 0.3) {
    score -= 15;
    notes.push(`High under-18 audience share (${pct(teen)})`);
  }
  score = clamp(score);
  return { key: 'audience', label: 'Audience geo/age fit', score: round(score, 1), weight: w, peerMedian: 0.7, value: home, z: null, reason: notes.join('; ') };
}

const GENERIC_COMMENTS = new Set([
  'nice', 'nice pic', 'nice post', 'wow', 'awesome', 'amazing', 'great', 'cool', 'super', 'superb', 'beautiful', 'gorgeous',
  'lovely', 'love it', 'love this', 'so cute', 'cute', 'fire', 'lit', 'osm', 'awsm', 'mast', 'bahut badhiya', 'badhiya',
  'kya baat hai', 'jhakaas', 'zabardast', 'bdiya', 'nyc', 'gud', 'good', 'very nice', 'excellent', 'perfect', 'wonderful',
  'great post', 'great content', 'keep it up', 'keep going', 'follow back', 'check dm', 'dm', 'nice content',
]);

export function normalizeComment(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/@[\w.]+/g, '')
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/(.)\1{2,}/gu, '$1$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isGenericComment(text: string): boolean {
  const stripped = text.replace(/[\s\p{Extended_Pictographic}\p{Emoji_Component}‍️]/gu, '');
  if (stripped.length === 0) return true;
  const n = normalizeComment(text);
  if (n.length <= 2) return true;
  return GENERIC_COMMENTS.has(n);
}

export interface CommentAnalysis {
  total: number;
  genericRate: number;
  duplicateRate: number;
  podRate: number;
  badRate: number;
}

export function analyzeComments(comments: CommentSample[]): CommentAnalysis {
  const total = comments.length;
  if (total === 0) return { total, genericRate: 0, duplicateRate: 0, podRate: 0, badRate: 0 };
  const generic = comments.filter((c) => isGenericComment(c.text)).length;

  const textPosts = new Map<string, Set<string>>();
  for (const c of comments) {
    const n = normalizeComment(c.text);
    if (n.length < 4) continue;
    const set = textPosts.get(n) ?? new Set<string>();
    set.add(c.mediaId);
    textPosts.set(n, set);
  }
  const dupTexts = new Set([...textPosts.entries()].filter(([, s]) => s.size >= 2).map(([t]) => t));
  const duplicates = comments.filter((c) => dupTexts.has(normalizeComment(c.text))).length;

  const posts = new Set(comments.map((c) => c.mediaId));
  const commenterPosts = new Map<string, Set<string>>();
  for (const c of comments) {
    const s = commenterPosts.get(c.usernameHash) ?? new Set<string>();
    s.add(c.mediaId);
    commenterPosts.set(c.usernameHash, s);
  }
  const recurring = new Set(
    [...commenterPosts.entries()].filter(([, s]) => s.size >= 3 && s.size >= posts.size * 0.5).map(([u]) => u),
  );
  const pod = comments.filter(
    (c) => recurring.has(c.usernameHash) && c.postedAt.getTime() - c.mediaPostedAt.getTime() <= 10 * 60_000,
  ).length;

  const genericRate = generic / total;
  const duplicateRate = duplicates / total;
  const podRate = pod / total;
  const badRate = Math.min(1, 0.4 * genericRate + 0.3 * duplicateRate + 0.6 * podRate);
  return { total, genericRate, duplicateRate, podRate, badRate };
}

function a6Comments(inp: TrustInputs, w: number): TrustComponent {
  const a = analyzeComments(inp.comments);
  const peer = inp.peers.comment_dup_rate;
  if (a.total < 20 || !peer) {
    return neutral('comments', 'Comment authenticity', w, 60, 'Too few comments sampled to assess authenticity');
  }
  const z = robustZ(a.badRate, peer.median, peer.mad);
  const score = scoreHigherBetter(-z);
  const notes = [`${pct(a.genericRate)} generic/emoji-only, ${pct(a.duplicateRate)} duplicated across posts`];
  if (a.podRate > 0.05) notes.push(`${pct(a.podRate)} early comments from a recurring commenter set (engagement-pod signature)`);
  return { key: 'comments', label: 'Comment authenticity', score: round(score, 1), weight: w, peerMedian: peer.median, value: round(a.badRate, 4), z: round(z, 2), reason: notes.join('; ') };
}

export function reliabilityScore(r: ReliabilityInput): { score: number; raw: number | null; reason: string } {
  const n = Math.max(0, r.completed);
  if (n === 0) {
    return { score: RELIABILITY_PRIOR, raw: null, reason: 'No completed campaigns yet — prior of 70 applied' };
  }
  const onTime = clamp((r.onTime / n) * 100);
  const completion = clamp((n / Math.max(1, n + r.dropped)) * 100);
  const rating = r.avgBrandRating === null ? RELIABILITY_PRIOR : clamp(((r.avgBrandRating - 1) / 4) * 100);
  const disputePenalty = Math.min(100, 25 * Math.max(0, r.upheldDisputes12m));
  const raw = 0.35 * onTime + 0.25 * completion + 0.2 * rating + 0.2 * (100 - disputePenalty);
  const shrunk = (n * raw + RELIABILITY_K * RELIABILITY_PRIOR) / (n + RELIABILITY_K);
  const notes = [`${n} completed campaign(s), ${fmt(onTime, 0)}% on time, ${fmt(completion, 0)}% completion`];
  if (r.avgBrandRating !== null) notes.push(`avg brand rating ${fmt(r.avgBrandRating, 1)}/5`);
  if (r.upheldDisputes12m > 0) notes.push(`${r.upheldDisputes12m} upheld dispute(s) in 12 months`);
  return { score: round(shrunk, 1), raw: round(raw, 1), reason: notes.join(', ') };
}

export function freshnessFactor(insightsAsOf: Date | null, now: Date): { factor: number; stale: boolean; ageDays: number | null } {
  if (!insightsAsOf) return { factor: 0.85, stale: true, ageDays: null };
  const ageDays = (now.getTime() - insightsAsOf.getTime()) / DAY;
  if (ageDays < 7) return { factor: 1, stale: false, ageDays };
  if (ageDays <= 30) return { factor: 1 - (0.15 * (ageDays - 7)) / 23, stale: false, ageDays };
  return { factor: 0.85, stale: true, ageDays };
}

export function confidenceOf(postsAnalyzed: number, snapshotDays: number): number {
  return round(Math.min(1, postsAnalyzed / 12) * Math.min(1, snapshotDays / 30), 3);
}

export function computeTrust(inp: TrustInputs): TrustResult {
  const caps: string[] = [];
  const reasons: string[] = [];
  const effective = (w: number) => round(AUTH_WEIGHT * w, 4);

  const posts = [...inp.posts].sort((a, b) => b.postedAt.getTime() - a.postedAt.getTime()).slice(0, 12);
  const scoped: TrustInputs = { ...inp, posts };
  const cutoff90 = inp.now.getTime() - 90 * DAY;
  const growth = analyzeGrowth(inp.followerSeries, inp.posts);
  const unexplainedSpikes90d = growth.spikes.filter((s) => !s.explained && s.day.getTime() >= cutoff90).length;

  const authComponents = [
    a1Reach(scoped, effective(A_WEIGHTS.a1)),
    a2EngagementFit(scoped, effective(A_WEIGHTS.a2)),
    a3Composition(scoped, effective(A_WEIGHTS.a3)),
    a4Growth(scoped, effective(A_WEIGHTS.a4), growth, cutoff90),
    a5Audience(scoped, effective(A_WEIGHTS.a5)),
    a6Comments(scoped, effective(A_WEIGHTS.a6)),
  ];
  const authenticity = round(authComponents.reduce((s, c) => s + c.score * (c.weight / AUTH_WEIGHT), 0), 1);
  const rel = reliabilityScore(inp.reliability);
  const relComponent: TrustComponent = {
    key: 'reliability',
    label: 'Campaign reliability',
    score: rel.score,
    weight: REL_WEIGHT,
    peerMedian: RELIABILITY_PRIOR,
    value: rel.raw,
    z: null,
    reason: rel.reason,
  };
  const components = [...authComponents, relComponent];
  const days = new Set(inp.followerSeries.map((p) => p.day.toISOString().slice(0, 10))).size;
  const confidence = confidenceOf(posts.length, days);

  if (!inp.hasValidToken || inp.posts.length === 0) {
    caps.push(!inp.hasValidToken ? 'token_revoked_or_missing' : 'insights_missing');
    reasons.push(!inp.hasValidToken ? 'Social account not connected or authorization revoked' : 'No post insights available yet');
    return {
      score: null,
      rawScore: null,
      authenticity: null,
      reliability: rel.score,
      freshness: 1,
      confidence,
      band: 'unverified',
      stale: false,
      components,
      reasons,
      caps,
      modelVersion: TRUST_MODEL_VERSION,
      unexplainedSpikes90d,
    };
  }

  const fresh = freshnessFactor(inp.insightsAsOf, inp.now);
  const raw = AUTH_WEIGHT * authenticity + REL_WEIGHT * rel.score;
  let score: number;

  if (fresh.stale && inp.previous?.score != null) {

    score = inp.previous.score;
    reasons.push(`Insights are ${fmt(fresh.ageDays ?? 0, 0)} days old — score frozen until the next sync`);
  } else {
    score = Math.round(Math.round(raw) * fresh.factor);
    if (fresh.factor < 1) reasons.push(`Freshness factor ${fmt(fresh.factor, 2)} (insights ${fmt(fresh.ageDays ?? 0, 0)} days old)`);

    if (inp.previous?.score != null) {
      const elapsedDays = Math.max(1, Math.floor((inp.now.getTime() - inp.previous.computedAt.getTime()) / DAY));
      const maxDelta = MAX_DAILY_DELTA * elapsedDays;
      const limited = Math.min(inp.previous.score + maxDelta, Math.max(inp.previous.score - maxDelta, score));
      if (limited !== score) reasons.push(`Change limited to ±${maxDelta} (computed ${score}, previous ${inp.previous.score})`);
      score = limited;
    }
  }

  if (inp.upheldFraud && score > 30) {
    score = 30;
    caps.push('upheld_fraud_max_30');
    reasons.push('Upheld fraud finding — score capped at 30');
  }
  if (unexplainedSpikes90d >= 2 && score > 55) {
    score = 55;
    caps.push('growth_spikes_max_55');
    reasons.push(`${unexplainedSpikes90d} unexplained follower spikes in 90 days — score capped at 55`);
  }
  score = clamp(Math.round(score));

  const weakest = [...authComponents].sort((a, b) => a.score - b.score).filter((c) => c.score < 60);
  for (const c of weakest) reasons.push(c.reason);
  if (confidence < 0.5) reasons.push('Low confidence: fewer than 12 analysed posts or under 30 days of history');

  const band = bandWithHysteresis(score, inp.previous?.band ?? null);
  return {
    score,
    rawScore: round(raw, 2),
    authenticity,
    reliability: rel.score,
    freshness: round(fresh.factor, 3),
    confidence,
    band,
    stale: fresh.stale,
    components,
    reasons,
    caps,
    modelVersion: TRUST_MODEL_VERSION,
    unexplainedSpikes90d,
  };
}

export function improvementHints(components: ReadonlyArray<{ key: string; score: number }>): string[] {
  const hints: Record<string, string> = {
    reach: 'Post consistently so more of your followers see your content.',
    engagement_fit: 'Focus on content that sparks genuine engagement rather than like-for-like activity.',
    composition: 'Create save-worthy and shareable content (tips, tutorials, carousels).',
    growth: 'Grow followers organically — avoid follow/unfollow and follower purchases.',
    audience: 'Build an audience that matches your content language and region.',
    comments: 'Encourage real conversations in comments; avoid engagement pods.',
    reliability: 'Deliver campaigns on time and keep brands updated.',
  };
  return [...components]
    .sort((a, b) => a.score - b.score)
    .slice(0, 2)
    .map((c) => hints[c.key])
    .filter((h): h is string => Boolean(h));
}
