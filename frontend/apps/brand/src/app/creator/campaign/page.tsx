'use client';

import { CampaignView } from '@/features/creator/campaign-view';
import { useIdParam } from '@/lib/use-id-param';

export default function CreatorCampaignPage() {
  return <CampaignView id={useIdParam()} />;
}
