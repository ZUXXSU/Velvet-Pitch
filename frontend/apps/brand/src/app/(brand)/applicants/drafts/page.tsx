'use client';

import { GlassCard, EmptyState } from '@velvet/ui';
import { DraftsReview } from '@/features/workflow/drafts';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function BrandDraftsPage() {
  const id = useIdParam();
  if (!id) {
    return (
      <GlassCard>
        <EmptyState title="Application not found" description="This link is missing an application id." />
      </GlassCard>
    );
  }
  return <DraftsReview side="brand" applicationId={id} backHref={routes.applicant(id)} />;
}
