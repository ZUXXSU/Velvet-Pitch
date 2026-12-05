'use client';

import { useCityLeaderboard, useTrendingCities } from '@velvet/api-client';
import { EmptyState, FilterChips, GlassCard, SectionTitle, Skeleton, formatCount } from '@velvet/ui';
import { useRouter } from 'next/navigation';
import { routes } from '@/lib/routes';
import { ActorRow } from './actor-link';
import { TrendingSection } from './trending-section';

export function TrendingView({ city }: { city: string | null }) {
  const router = useRouter();
  const cities = useTrendingCities();
  const list = cities.data?.data ?? [];
  const active = city ?? list[0]?.city ?? null;
  const board = useCityLeaderboard(active);
  return (
    <div className="space-y-6">
      <TrendingSection limit={10} showMore={false} />
      <section aria-label="City leaderboards" className="fade-up space-y-3">
        <SectionTitle title="City leaderboards" />
        {list.length ? (
          <FilterChips
            ariaLabel="Cities"
            size="sm"
            wrap={false}
            options={list.map((c) => ({ value: c.city, label: `${c.city} · ${formatCount(c.creators)}` }))}
            selected={active ? [active] : []}
            onToggle={(v) => router.replace(routes.trending(v))}
          />
        ) : null}
        <GlassCard radius="xl" padding="md">
          {board.isPending && active ? (
            <div className="space-y-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : board.data?.data.length ? (
            <ol className="stagger-in space-y-2">
              {board.data.data.map((c) => (
                <ActorRow
                  key={c.id}
                  actor={c}
                  trailing={<span className={`shrink-0 pr-2 text-title ${c.rank <= 3 ? 'text-accent-text' : 'text-on-surface-variant'}`}>#{c.rank}</span>}
                />
              ))}
            </ol>
          ) : (
            <EmptyState image="emptySearch" title="No creators here yet" description="Pick another city." />
          )}
        </GlassCard>
      </section>
    </div>
  );
}
