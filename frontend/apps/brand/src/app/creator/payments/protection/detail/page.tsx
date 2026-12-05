'use client';

import { EmptyState, GlassCard, PageHeader } from '@velvet/ui';
import { EscrowDetail } from '@/features/trustsafety/escrow-views';
import { useIdParam } from '@/lib/use-id-param';

export default function Page() {
  const id = useIdParam();
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Escrow" subtitle="Status, timeline and disputes for this protected payment." />
      {id ? (
        <EscrowDetail id={id} side="creator" />
      ) : (
        <GlassCard>
          <EmptyState title="Escrow not found" description="This link is missing an escrow id." />
        </GlassCard>
      )}
    </div>
  );
}
