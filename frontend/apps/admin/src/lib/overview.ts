import type { AdminOverview } from '@velvet/api-client';

export interface OverviewCounts {
  counts: Record<string, number>;
  payoutsDuePaise: number;
  generatedAt?: string;
  series: { date: string; value: number }[];
}

export function normalizeOverview(raw: AdminOverview | undefined | null): OverviewCounts {
  const counts: Record<string, number> = { ...(raw?.counts ?? {}), ...(raw?.kpis ?? {}) };
  for (const q of raw?.queues ?? []) counts[q.key] = q.count;
  return {
    counts,
    payoutsDuePaise: raw?.payoutsDuePaise ?? counts.payoutsDuePaise ?? 0,
    generatedAt: raw?.generatedAt,
    series: raw?.series ?? [],
  };
}
