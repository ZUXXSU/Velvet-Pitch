export type AudienceFlagKey =
  | 'growth_spike'
  | 'sudden_drop'
  | 'low_engagement'
  | 'abnormally_high_engagement'
  | 'low_comment_ratio'
  | 'suspicious_post_metrics'
  | 'insufficient_data';

export interface AudienceFlag {
  key: AudienceFlagKey;
  label: string;
  severity: 'low' | 'medium' | 'high';
}

export interface Benchmark {
  median: number;
  p10: number;
  p90: number;
}

export interface AudienceInputs {
  tier: string;
  followers: number;
  engagementRatePct: number;
  daily: { date: Date; followers: number }[];
  avgLikes: number | null;
  avgComments: number | null;
  posts: { views: number; likes: number; comments: number }[];
  erBenchmark: Benchmark;
  likesPerCommentBenchmark: Benchmark;
}

export interface AudienceResult {
  score: number;
  band: 'high' | 'medium' | 'low';
  flags: AudienceFlag[];
  signals: Record<string, number | null>;
}

export const FALLBACK_ER: Record<string, Benchmark> = {
  nano: { median: 0.06, p10: 0.04, p90: 0.1 },
  micro: { median: 0.035, p10: 0.02, p90: 0.05 },
  macro: { median: 0.025, p10: 0.015, p90: 0.035 },
  mega: { median: 0.015, p10: 0.01, p90: 0.025 },
  celebrity: { median: 0.008, p10: 0.005, p90: 0.015 },
};

export const FALLBACK_LPC: Benchmark = { median: 45, p10: 20, p90: 100 };

const LABELS: Record<AudienceFlagKey, string> = {
  growth_spike: 'Unusual follower growth spike',
  sudden_drop: 'Sudden follower drop',
  low_engagement: 'Engagement well below tier benchmark',
  abnormally_high_engagement: 'Engagement abnormally above tier benchmark',
  low_comment_ratio: 'Very few comments for the likes received',
  suspicious_post_metrics: 'Tracked post numbers look inconsistent',
  insufficient_data: 'Not enough history to judge',
};

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function scoreAudience(i: AudienceInputs): AudienceResult {
  const flags: AudienceFlag[] = [];
  let penalty = 0;
  const add = (key: AudienceFlagKey, severity: AudienceFlag['severity'], points: number) => {
    flags.push({ key, label: LABELS[key], severity });
    penalty += points;
  };

  const days = [...i.daily].sort((a, b) => a.date.getTime() - b.date.getTime());
  const deltas: number[] = [];
  for (let k = 1; k < days.length; k++) {
    const prev = days[k - 1]!.followers;
    if (prev > 0) deltas.push((days[k]!.followers - prev) / prev);
  }
  const med = median(deltas);
  const mad = median(deltas.map((d) => Math.abs(d - med))) || 0.001;
  const maxZ = deltas.length ? Math.max(...deltas.map((d) => (d - med) / (1.4826 * mad))) : 0;
  const maxGain = deltas.length ? Math.max(...deltas) : 0;
  const maxDrop = deltas.length ? Math.min(...deltas) : 0;
  if (deltas.length >= 7 && maxGain > 0.02 && (maxZ > 4 || maxGain > 0.08)) add('growth_spike', maxGain > 0.15 ? 'high' : 'medium', maxGain > 0.15 ? 25 : 15);
  if (deltas.length >= 7 && maxDrop < -0.03) add('sudden_drop', maxDrop < -0.08 ? 'high' : 'medium', maxDrop < -0.08 ? 20 : 10);

  const er = i.engagementRatePct / 100;
  const bench = i.erBenchmark;
  if (i.followers > 0 && er > 0) {
    if (er < bench.p10 * 0.6) add('low_engagement', 'high', 25);
    else if (er < bench.p10) add('low_engagement', 'medium', 12);
    else if (er > bench.p90 * 2.5) add('abnormally_high_engagement', 'medium', 12);
  }

  const lpc = i.avgLikes && i.avgComments !== null ? i.avgLikes / Math.max(1, i.avgComments) : null;
  if (lpc !== null && i.avgLikes! > 50) {
    if (lpc > i.likesPerCommentBenchmark.p90 * 2) add('low_comment_ratio', 'high', 18);
    else if (lpc > i.likesPerCommentBenchmark.p90) add('low_comment_ratio', 'low', 8);
  }

  let suspicious = 0;
  for (const p of i.posts) {
    if (i.followers > 0 && p.views > i.followers * 20) suspicious++;
    else if (p.views > 0 && p.likes > p.views * 1.2) suspicious++;
    else if (p.likes > 500 && p.comments === 0) suspicious++;
  }
  if (suspicious > 0) add('suspicious_post_metrics', suspicious > 1 ? 'high' : 'medium', Math.min(25, 12 * suspicious));

  const thin = deltas.length < 7 && i.avgLikes === null && i.posts.length === 0;
  if (thin) add('insufficient_data', 'low', 10);

  const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  return {
    score,
    band: score >= 75 ? 'high' : score >= 50 ? 'medium' : 'low',
    flags,
    signals: {
      historyDays: days.length,
      maxDailyGainPct: deltas.length ? Math.round(maxGain * 10000) / 100 : null,
      maxDailyDropPct: deltas.length ? Math.round(maxDrop * 10000) / 100 : null,
      growthZ: deltas.length ? Math.round(maxZ * 10) / 10 : null,
      engagementRatePct: i.engagementRatePct,
      tierMedianErPct: Math.round(bench.median * 10000) / 100,
      likesPerComment: lpc !== null ? Math.round(lpc) : null,
      tierLikesPerComment: i.likesPerCommentBenchmark.median,
      postsChecked: i.posts.length,
      suspiciousPosts: suspicious,
    },
  };
}
