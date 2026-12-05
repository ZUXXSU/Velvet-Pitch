'use client';

import { useCampaignRoi } from '@velvet/api-client';
import { ErrorState, GlassCard, PageHeader } from '@velvet/ui';
import { BenchmarkCard, RoiExportMenu, RoiLeaders, RoiTiles, RoiTimeline } from '@/features/brand-tools/roi-view';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function CampaignRoiPage() {
  const id = useIdParam();
  const q = useCampaignRoi(id);
  return (
    <div className="space-y-6">
      <PageHeader backHref={id ? routes.campaign(id) : routes.roi} align="start" title={q.data?.campaign.title ?? 'Campaign ROI'} subtitle="Spend, reach and engagement for this campaign." actions={id ? <RoiExportMenu campaignId={id} /> : null} />
      {q.isError ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : (
        <>
          <RoiTiles totals={q.data?.totals} loading={q.isPending} />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <RoiTimeline points={q.data?.timeline ?? []} loading={q.isPending} />
            </div>
            <BenchmarkCard b={q.data?.benchmark} totals={q.data?.totals} />
          </div>
          <RoiLeaders creators={q.data?.topCreators ?? []} content={q.data?.topContent ?? []} loading={q.isPending} />
        </>
      )}
    </div>
  );
}
