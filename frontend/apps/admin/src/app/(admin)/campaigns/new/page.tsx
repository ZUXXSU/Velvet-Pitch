'use client';

import { PageHeader } from '@velvet/ui';
import { useSearchParams } from 'next/navigation';
import { RequirePermission } from '@/components/guards';
import { AdminCampaignWizard } from '@/features/campaigns/campaign-wizard';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

export default function NewCampaignPage() {
  const sp = useSearchParams();
  const brandId = sp.get('brandId') ?? undefined;
  const requestId = sp.get('requestId') ?? undefined;
  const brief = sp.get('brief') ?? undefined;
  return (
    <RequirePermission permission={P.campaignCreate}>
      <div className="space-y-5">
        <PageHeader align="start" backHref={routes.campaigns} title="Create campaign on behalf" subtitle="Built by Velvet Pitch for a brand. The brand sees it in their workspace." />
        <AdminCampaignWizard initialBrandId={brandId} requestId={requestId} initialBrief={brief} />
      </div>
    </RequirePermission>
  );
}
