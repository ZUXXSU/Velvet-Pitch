'use client';

import { GlassCard, EmptyState } from '@velvet/ui';
import { ShortlistBoard } from '@/features/workflow/board';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function CampaignBoardPage() {
  const id = useIdParam();
  if (!id) {
    return (
      <GlassCard>
        <EmptyState title="Campaign not found" description="This link is missing a campaign id." />
      </GlassCard>
    );
  }
  return <ShortlistBoard campaignId={id} backHref={routes.campaign(id)} applicantHref={routes.applicant} threadHref={routes.thread} draftsHref={routes.applicantDrafts} />;
}
