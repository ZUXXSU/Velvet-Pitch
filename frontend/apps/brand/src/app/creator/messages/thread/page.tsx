'use client';

import { GlassCard, EmptyState } from '@velvet/ui';
import { Thread } from '@/features/workflow/thread';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function CreatorThreadPage() {
  const id = useIdParam();
  if (!id) {
    return (
      <GlassCard>
        <EmptyState title="Conversation not found" description="This link is missing a conversation id." />
      </GlassCard>
    );
  }
  return <Thread key={id} side="creator" id={id} backHref={routes.creator.messages} applicationHref={routes.creator.application} draftsHref={routes.creator.drafts} />;
}
