'use client';

import { useAdminSponsoredInventory, useSaveSponsoredInventory, type SponsoredInventory } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, SkeletonList, Switch, toast } from '@velvet/ui';
import { Megaphone } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const NAMES: Record<string, string> = { campaign_boost: 'Creator feed slots', page_boost: 'Search & suggested slots' };

function Row({ inv, onSave, saving }: { inv: SponsoredInventory; onSave: (v: SponsoredInventory) => void; saving: boolean }) {
  const [v, setV] = useState({ slots: String(inv.slotsPerDay), imp: String(inv.impressionsPerSlotPerDay), cap: String(inv.perViewerDailyCap), active: inv.active });
  const num = (s: string) => s.replace(/\D/g, '');
  const dirty = v.slots !== String(inv.slotsPerDay) || v.imp !== String(inv.impressionsPerSlotPerDay) || v.cap !== String(inv.perViewerDailyCap) || v.active !== inv.active;
  return (
    <GlassCard className="space-y-3" aria-label={NAMES[inv.kind] ?? inv.kind}>
      <div className="flex flex-wrap items-center gap-3">
        <Megaphone className="size-5 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="text-label font-semibold text-on-surface">{NAMES[inv.kind] ?? inv.kind}</p>
          <p className="text-caption text-on-surface-variant">{inv.kind}</p>
        </div>
        <Switch label="Active" checked={v.active} onCheckedChange={(c) => setV({ ...v, active: c })} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <PillInput label="Slots / day" inputMode="numeric" value={v.slots} onChange={(e) => setV({ ...v, slots: num(e.target.value) })} />
        <PillInput label="Impressions / slot / day" inputMode="numeric" value={v.imp} onChange={(e) => setV({ ...v, imp: num(e.target.value) })} />
        <PillInput label="Per viewer / day" inputMode="numeric" value={v.cap} onChange={(e) => setV({ ...v, cap: num(e.target.value) })} />
      </div>
      <div className="flex justify-end">
        <PillButton
          size="sm"
          disabled={!dirty}
          loading={saving}
          onClick={() => onSave({ kind: inv.kind, slotsPerDay: Number(v.slots) || 1, impressionsPerSlotPerDay: Number(v.imp) || 1, perViewerDailyCap: Number(v.cap) || 1, active: v.active })}
        >
          Save
        </PillButton>
      </div>
    </GlassCard>
  );
}

export function SponsoredInventoryAdmin() {
  const q = useAdminSponsoredInventory();
  const save = useSaveSponsoredInventory();
  const list = q.data ?? [];
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Sponsored inventory" subtitle="Daily slots, impression ceilings and frequency caps. Gem prices live in Boost inventory." />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={2} />
      ) : list.length ? (
        <div className="stagger-in grid gap-3 lg:grid-cols-2">
          {list.map((inv) => (
            <Row
              key={inv.kind}
              inv={inv}
              saving={save.isPending && save.variables?.kind === inv.kind}
              onSave={(body) => save.mutate(body, { onSuccess: () => toast.success('Inventory saved ✦'), onError: (e) => toast.error(errorMessage(e)) })}
            />
          ))}
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyCampaigns" title="No inventory rows" />
        </GlassCard>
      )}
    </div>
  );
}
