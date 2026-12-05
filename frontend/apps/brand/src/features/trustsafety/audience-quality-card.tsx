'use client';

import { useBrandAudienceQuality, useMyAudienceQuality, type AudienceQuality } from '@velvet/api-client';
import { GlassCard, Skeleton, cn, formatCount, formatDate, formatPercent, toneClass } from '@velvet/ui';
import { AlertTriangle, ShieldCheck, ShieldQuestion } from 'lucide-react';

const bandTone: Record<AudienceQuality['band'], { ring: string; chip: string; label: string }> = {
  high: { ring: 'var(--success)', chip: toneClass.success, label: 'High quality' },
  medium: { ring: 'var(--warning)', chip: toneClass.warning, label: 'Mixed signals' },
  low: { ring: 'var(--danger)', chip: toneClass.danger, label: 'Needs review' },
};
const sevChip: Record<string, string> = {
  high: toneClass.danger,
  medium: toneClass.warning,
  low: toneClass.neutral,
};
const signalLabels: Record<string, string> = {
  engagementRate: 'Engagement rate',
  benchmarkMedian: 'Tier median ER',
  avgLikes: 'Avg likes',
  avgComments: 'Avg comments',
  commentRatio: 'Comments per like',
  followers: 'Followers',
  maxDailyGrowth: 'Max daily growth',
  maxDailyDrop: 'Max daily drop',
  days: 'Days of history',
  posts: 'Posts checked',
};

function fmtSignal(k: string, v: unknown): string | null {
  if (typeof v === 'number') {
    if (/rate|ratio|growth|drop|median/i.test(k)) return v <= 1 ? formatPercent(v * 100, 1) : formatPercent(v, 1);
    return formatCount(v);
  }
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return null;
}

export function ScoreRing({ score, band, size = 96 }: { score: number; band: AudienceQuality['band']; size?: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="9" className="text-surface-muted" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={bandTone[band].ring}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="transition-[stroke-dashoffset] duration-1000 ease-out"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-h2 font-bold tabular text-on-surface">{Math.round(score)}</span>
        <span className="text-[10px] uppercase tracking-wide text-on-surface-variant">/ 100</span>
      </span>
    </div>
  );
}

export function AudienceQualityView({ data, title = 'Audience quality' }: { data: AudienceQuality; title?: string }) {
  const tone = bandTone[data.band];
  const signals = Object.entries(data.signals ?? {})
    .map(([k, v]) => ({ k, label: signalLabels[k], value: fmtSignal(k, v) }))
    .filter((s): s is { k: string; label: string; value: string } => !!s.label && s.value !== null)
    .slice(0, 6);
  return (
    <GlassCard title={title} className="fade-up">
      <div className="flex flex-wrap items-center gap-4">
        <ScoreRing score={data.score} band={data.band} />
        <div className="min-w-0 flex-1">
          <span className={cn('inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-label font-semibold', tone.chip)}>
            {data.band === 'high' ? <ShieldCheck className="size-4" /> : <ShieldQuestion className="size-4" />}
            {tone.label}
          </span>
          <p className="mt-2 text-caption text-on-surface-variant">Heuristic score from follower growth, engagement and tracked posts. Updated {formatDate(data.computedAt)}.</p>
        </div>
      </div>
      {data.flags.length ? (
        <ul className="stagger-in mt-4 space-y-2">
          {data.flags.map((f) => (
            <li key={f.key} className="flex items-start gap-2 rounded-[16px] bg-surface-muted px-3 py-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <span className="min-w-0 flex-1 text-label text-on-surface">{f.label}</span>
              <span className={cn('shrink-0 rounded-pill px-2 py-0.5 text-[11px] font-semibold uppercase', sevChip[f.severity] ?? sevChip.low)}>{f.severity}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-caption text-on-surface-variant">No red flags detected.</p>
      )}
      {signals.length ? (
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {signals.map((s) => (
            <div key={s.k} className="min-w-0 rounded-[16px] bg-surface-muted px-3 py-2">
              <dt className="truncate text-[11px] uppercase tracking-wide text-on-surface-variant">{s.label}</dt>
              <dd className="truncate text-label font-semibold tabular text-on-surface">{s.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </GlassCard>
  );
}

function Loading() {
  return (
    <GlassCard title="Audience quality">
      <div className="flex items-center gap-4">
        <Skeleton className="size-24 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-full" />
        </div>
      </div>
    </GlassCard>
  );
}

export function AudienceQualityCard({ creatorId, enabled = true }: { creatorId: string; enabled?: boolean }) {
  const q = useBrandAudienceQuality(creatorId, enabled);
  if (!enabled) return null;
  if (q.isPending) return <Loading />;
  if (q.isError || !q.data) return null;
  return <AudienceQualityView data={q.data} />;
}

export function MyAudienceQualityCard() {
  const q = useMyAudienceQuality();
  if (q.isPending) return <Loading />;
  if (q.isError || !q.data) return null;
  return <AudienceQualityView data={q.data} title="Your audience quality" />;
}
