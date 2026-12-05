'use client';

import { useCreatorHashtags } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, SectionTitle, SkeletonList, VelvetBarChart, formatCount } from '@velvet/ui';
import { Flame, TrendingUp } from 'lucide-react';
import { CompetitorInsights } from '@/features/growth/competitor-insights';

export default function HashtagsPage() {
  const q = useCreatorHashtags();
  if (q.isPending)
    return (
      <div className="space-y-5">
        <PageHeader align="start" title="Hashtag intel" />
        <SkeletonList rows={6} />
      </div>
    );
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const h = q.data;
  const none = !h.yourTop.length && !h.competitors.length && !h.trending.length;

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Hashtag intel" subtitle="Which tags lift your views, and what's trending near you." />
      {none ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState image="emptySearch" title="Not enough posts yet" description="Connect Instagram and post a few times; insights appear here." />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
            <SectionTitle title="Your top tags" />
            <VelvetBarChart
              data={h.yourTop.map((t) => ({ tag: t.tag, lift: Number((t.lift * 100).toFixed(1)) }))}
              xKey="tag"
              series={[{ key: 'lift', label: 'View lift %' }]}
              formatValue={(v) => `${v}%`}
            />
            <ul className="stagger-in space-y-2">
              {h.yourTop.map((t) => (
                <li key={t.tag} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-body">
                  <span className="min-w-0 break-words text-on-surface">
                    #{t.tag.replace(/^#/, '')} {t.lowEvidence ? <span className="text-caption text-on-surface-variant">· few posts</span> : null}
                  </span>
                  <span className="tabular text-on-surface-variant">
                    {t.posts} posts · {formatCount(t.avgViews)} avg
                  </span>
                </li>
              ))}
            </ul>
          </GlassCard>
          <div className="space-y-4">
            <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
              <SectionTitle title="Trending" />
              <ul className="stagger-in flex flex-wrap gap-2">
                {h.trending.map((t) => (
                  <li key={t.tag} className="pearl inline-flex max-w-full items-center gap-1 break-all rounded-pill bg-chip px-3 py-1 text-label text-on-surface">
                    <Flame className="size-3.5 text-accent" />#{t.tag.replace(/^#/, '')}
                    <span className="text-caption text-success">+{Math.round(t.growth * 100)}%</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
            <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
              <SectionTitle title="Used by similar creators" />
              <ul className="stagger-in space-y-2">
                {h.competitors.map((t) => (
                  <li key={t.tag} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-body">
                    <span className="min-w-0 truncate text-on-surface">#{t.tag.replace(/^#/, '')}</span>
                    <span className="inline-flex items-center gap-1 tabular text-on-surface-variant">
                      <TrendingUp className="size-3.5" /> {formatCount(t.avgViews)} · {t.creators} creators
                    </span>
                  </li>
                ))}
              </ul>
            </GlassCard>
          </div>
        </div>
      )}
      <CompetitorInsights title="Brands in your niche" />
    </div>
  );
}
