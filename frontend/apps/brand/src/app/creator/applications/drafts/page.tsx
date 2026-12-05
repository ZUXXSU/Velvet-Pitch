'use client';

import { GlassCard, EmptyState } from '@velvet/ui';
import { DraftsReview } from '@/features/workflow/drafts';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function CreatorDraftsPage() {
  const id = useIdParam();
  if (!id) {
    return (
      <GlassCard>
        <EmptyState title="Application not found" description="This link is missing an application id." />
      </GlassCard>
    );
  }
  return <DraftsReview side="creator" applicationId={id} backHref={routes.creator.application(id)} submitHref={routes.creator.application(id)} />;
}
