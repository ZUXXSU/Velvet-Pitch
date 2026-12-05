'use client';

import { useMyShowcase, useToggleShowcase } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, Switch, VelvetLoader, formatCount, toast } from '@velvet/ui';
import { errorMessage } from '@/lib/errors';

export function ShowcaseManageView({ perspective }: { perspective: 'creator' | 'brand' }) {
  const q = useMyShowcase();
  const toggle = useToggleShowcase();
  const rows = q.data?.data ?? [];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader align="start" title="Collab showcase" subtitle={perspective === 'creator' ? 'Completed collabs shown on your public profile.' : 'Completed collabs shown on your brand page.'} />
      {q.isPending ? (
        <div className="flex justify-center py-10">
          <VelvetLoader size={48} label="Loading collabs" />
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !rows.length ? (
        <div className="card-solid rounded-card-xl">
          <EmptyState image="emptyCampaigns" title="No completed collabs yet" description="Finished collabs with their results appear here." />
        </div>
      ) : (
        <ul className="stagger-in space-y-3">
          {rows.map((i) => (
            <li key={i.applicationId}>
              <GlassCard radius="xl" padding="md" className="flex flex-wrap items-center gap-3">
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block truncate text-label font-semibold text-on-surface">{i.campaignTitle}</span>
                  <span className="block truncate text-caption text-on-surface-variant">
                    {perspective === 'creator' ? i.brandName : i.creatorName} · {formatCount(i.reach)} reach · {formatCount(i.engagement)} engagements
                  </span>
                  {i.hiddenByOther ? <span className="block text-caption text-on-surface-variant">Hidden by the other side</span> : null}
                </span>
                <span className="flex items-center gap-2 text-caption text-on-surface-variant">
                  Show
                  <Switch
                    checked={!i.hidden}
                    label={`Show ${i.campaignTitle}`}
                    onCheckedChange={(show) => toggle.mutate({ applicationId: i.applicationId, hidden: !show }, { onError: (e) => toast.error(errorMessage(e)) })}
                  />
                </span>
              </GlassCard>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
