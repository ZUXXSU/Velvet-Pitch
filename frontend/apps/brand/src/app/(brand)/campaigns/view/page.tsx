'use client';

import { EmptyState, pillButtonClass } from '@velvet/ui';
import Link from 'next/link';
import { CampaignDetail } from '@/features/campaigns/campaign-detail';
import { CampaignProtectionBadge } from '@/features/trustsafety/escrow-views';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function CampaignViewPage() {
  const id = useIdParam();
  if (!id) {
    return (
      <div className="card-solid rounded-card-xl">
        <EmptyState
          image="emptyCampaigns"
          title="Campaign not found"
          description="This link is missing a campaign id."
          action={
            <Link href={routes.campaigns} className={pillButtonClass({ size: 'md' })}>
              Back to campaigns
            </Link>
          }
        />
      </div>
    );
  }
  return (
    <>
      <div className="mb-3 flex justify-end empty:hidden">
        <CampaignProtectionBadge campaignId={id} />
      </div>
      <CampaignDetail id={id} />
    </>
  );
}
