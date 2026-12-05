'use client';

import { GlassCard, EmptyState } from '@velvet/ui';
import { Thread } from '@/features/workflow/thread';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function BrandThreadPage() {
  const id = useIdParam();
  if (!id) {
    return (
      <GlassCard>
        <EmptyState title="Conversation not found" description="This link is missing a conversation id." />
      </GlassCard>
    );
  }
  return <Thread key={id} side="brand" id={id} backHref={routes.messages} applicationHref={routes.applicant} draftsHref={routes.applicantDrafts} />;
}
