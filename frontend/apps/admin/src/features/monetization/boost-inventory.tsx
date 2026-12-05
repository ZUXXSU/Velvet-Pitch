'use client';

import { adminStoreApi, type BoostProduct } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, SkeletonList, Switch, toast } from '@velvet/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Rocket } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

export function BoostRow({ p, onSave, saving }: { p: BoostProduct; onSave: (b: Partial<BoostProduct>) => void; saving?: boolean }) {
  const [v, setV] = useState({ gemsPerDay: String(p.gemsPerDay), minBid: p.minBidGemsPerDay != null ? String(p.minBidGemsPerDay) : '', slots: String(p.slotsPerSegment), active: p.active });
  const dirty = v.gemsPerDay !== String(p.gemsPerDay) || v.slots !== String(p.slotsPerSegment) || v.active !== p.active || v.minBid !== (p.minBidGemsPerDay != null ? String(p.minBidGemsPerDay) : '');
  const num = (s: string) => s.replace(/\D/g, '');
  return (
    <GlassCard className="space-y-3" aria-label={p.name}>
      <div className="flex flex-wrap items-center gap-3">
        <Rocket className="size-5 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="text-label font-semibold text-on-surface">{p.name}</p>
          <p className="text-caption text-on-surface-variant">
            {p.kind} · {p.pricing} · {p.durations.length ? `${p.durations.join('/')} days` : 'one-off'}
          </p>
        </div>
        <Switch label={`${p.name} active`} checked={v.active} onCheckedChange={(c) => setV({ ...v, active: c })} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <PillInput label="Gems / day" inputMode="numeric" value={v.gemsPerDay} onChange={(e) => setV({ ...v, gemsPerDay: num(e.target.value) })} />
        <PillInput label="Min bid" inputMode="numeric" disabled={p.pricing !== 'auction'} value={v.minBid} onChange={(e) => setV({ ...v, minBid: num(e.target.value) })} />
        <PillInput label="Slots / segment" inputMode="numeric" value={v.slots} onChange={(e) => setV({ ...v, slots: num(e.target.value) })} />
      </div>
      <div className="flex justify-end">
        <PillButton
          size="sm"
          disabled={!dirty}
          loading={saving}
          onClick={() =>
            onSave({ gemsPerDay: Number(v.gemsPerDay) || 0, minBidGemsPerDay: v.minBid ? Number(v.minBid) : undefined, slotsPerSegment: Number(v.slots) || 1, active: v.active })
          }
        >
          Save
        </PillButton>
      </div>
    </GlassCard>
  );
}

export function BoostInventory() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'store', 'boost-products'], queryFn: adminStoreApi.boostProducts });
  const save = useMutation({
    mutationFn: ({ kind, body }: { kind: BoostProduct['kind']; body: Partial<BoostProduct> }) => adminStoreApi.updateBoostProduct(kind, body),
    onSuccess: (p) => {
      toast.success(`${p.name} updated ✦`);
      void qc.invalidateQueries({ queryKey: ['admin', 'store', 'boost-products'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const list = q.data ?? [];
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Boost inventory" subtitle="Prices, auction floors and slots per segment." />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={4} />
      ) : list.length ? (
        <div className="stagger-in grid gap-3 lg:grid-cols-2">
          {list.map((p) => (
            <BoostRow key={p.kind} p={p} saving={save.isPending && save.variables?.kind === p.kind} onSave={(body) => save.mutate({ kind: p.kind, body })} />
          ))}
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyCampaigns" title="No boost products" />
        </GlassCard>
      )}
    </div>
  );
}
