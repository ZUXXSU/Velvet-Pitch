'use client';

import { matchApi, type ApplicantMatch, type Match } from '@velvet/api-client';
import { useQueries } from '@tanstack/react-query';
import { Sheet, cn } from '@velvet/ui';
import { Check, Sparkles, X } from 'lucide-react';
import { useState } from 'react';

const tone: Record<Match['label'], string> = {
  great: 'bg-success-soft text-success',
  good: 'bg-accent-soft text-accent-text',
  fair: 'bg-chip text-on-surface',
  low: 'bg-surface-muted text-on-surface-variant',
};

export function MatchChip({ match, onClick, className }: { match: Match; onClick?: () => void; className?: string }) {
  const body = (
    <>
      <Sparkles className="size-3.5" aria-hidden />
      <span className="tabular">{match.score}% match</span>
    </>
  );
  const cls = cn('pop-in inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-caption font-semibold', tone[match.label], className);
  return onClick ? (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      aria-label={`${match.score}% match. Why this match`}
      className={cn(cls, 'relative z-20 transition-transform active:scale-95')}
    >
      {body}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  );
}

export function WhyMatchSheet({ match, open, onOpenChange, title }: { match: Match | null | undefined; open: boolean; onOpenChange: (o: boolean) => void; title?: string }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Why this match" description={title} size="sm">
      {match ? (
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <p className="text-display font-semibold tabular text-on-surface">{match.score}%</p>
            <span className={cn('rounded-pill px-3 py-1 text-caption font-semibold capitalize', tone[match.label])}>{match.label} match</span>
          </div>
          <ul className="stagger-in space-y-3">
            {match.reasons.map((r) => (
              <li key={r.key} className="space-y-1.5">
                <div className="flex items-start gap-2">
                  <span className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full', r.ok ? 'bg-success-soft text-success' : 'bg-surface-muted text-on-surface-variant')}>
                    {r.ok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1 text-label text-on-surface">{r.label}</span>
                  <span className="shrink-0 text-caption tabular text-on-surface-variant">
                    {r.points}/{r.max}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-pill bg-surface-muted">
                  <div className="h-full rounded-pill bg-[var(--glass-fill-rose)] transition-[width] duration-700" style={{ width: `${(r.points / r.max) * 100}%`, background: 'var(--accent)' }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="text-caption text-on-surface-variant">Scores come from niche, city, follower range, engagement, ratings and completed collabs.</p>
        </div>
      ) : null}
    </Sheet>
  );
}

export function useWhyMatch() {
  const [state, setState] = useState<{ match: Match; title?: string } | null>(null);
  return {
    open: (match: Match, title?: string) => setState({ match, title }),
    sheet: <WhyMatchSheet match={state?.match} title={state?.title} open={!!state} onOpenChange={(o) => !o && setState(null)} />,
  };
}

export function useApplicantMatchMap(campaignIds: string[]): Record<string, ApplicantMatch> {
  const unique = [...new Set(campaignIds)].slice(0, 20);
  const results = useQueries({ queries: unique.map((id) => ({ queryKey: ['match', 'applicants', id], queryFn: () => matchApi.applicants(id), staleTime: 60_000 })) });
  const out: Record<string, ApplicantMatch> = {};
  for (const r of results) if (r.data) Object.assign(out, r.data.data);
  return out;
}
