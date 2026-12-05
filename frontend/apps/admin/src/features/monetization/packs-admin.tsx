'use client';

import { adminStoreApi, listOf, type GemPack, type PlanAudience } from '@velvet/api-client';
import { CircleIconButton, EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, PillSelect, Sheet, SkeletonGrid, formatCount, formatPaise, toast } from '@velvet/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gem, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { rupeesInput, saleLive, toPaise } from './shared';

export function PackCard({ pack, onEdit }: { pack: GemPack; onEdit: () => void }) {
  const onSale = saleLive(pack.sale);
  return (
    <GlassCard className="relative space-y-2 overflow-hidden">
      {pack.bonusPct ? <span className="pop-in absolute right-4 top-4 rounded-pill bg-gradient-primary px-3 py-0.5 text-caption font-semibold text-on-primary">+{pack.bonusPct}% bonus</span> : null}
      <Gem className="size-7 text-accent" />
      <p className="truncate pr-24 text-title text-on-surface">{pack.name}</p>
      <p className="text-caption text-on-surface-variant">
        {formatCount(pack.gems)} gems{pack.bonusGems ? ` + ${formatCount(pack.bonusGems)} bonus` : ''} · {pack.audience}
      </p>
      <p className="text-label tabular text-on-surface">
        {formatPaise(pack.pricePaise)}
        {pack.listPricePaise > pack.pricePaise ? <span className="ml-2 text-caption text-on-surface-variant line-through">{formatPaise(pack.listPricePaise)}</span> : null}
      </p>
      {onSale ? <p className="text-caption font-semibold text-live">{pack.sale!.label} · ends {new Date(pack.sale!.endsAt).toLocaleString('en-IN')}</p> : null}
      <CircleIconButton label={`Edit ${pack.name}`} icon={<Pencil />} size="sm" onClick={onEdit} />
    </GlassCard>
  );
}

const blank = { key: '', name: '', gems: '', bonusPct: '0', price: '', listPrice: '', audience: 'all' as PlanAudience, saleLabel: '', saleEnds: '' };

export function packFormToBody(v: typeof blank): Partial<GemPack> {
  return {
    key: v.key.trim() || undefined,
    name: v.name.trim(),
    gems: Number(v.gems) || 0,
    bonusPct: Number(v.bonusPct) || 0,
    pricePaise: toPaise(v.price) ?? 0,
    listPricePaise: toPaise(v.listPrice || v.price) ?? 0,
    audience: v.audience,
    sale: v.saleLabel && v.saleEnds ? { label: v.saleLabel.trim(), endsAt: new Date(v.saleEnds).toISOString() } : null,
  };
}

function PackEditor({ pack, onClose }: { pack: GemPack | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState(
    pack
      ? {
          key: pack.key,
          name: pack.name,
          gems: String(pack.gems),
          bonusPct: String(pack.bonusPct),
          price: rupeesInput(pack.pricePaise),
          listPrice: rupeesInput(pack.listPricePaise),
          audience: pack.audience,
          saleLabel: pack.sale?.label ?? '',
          saleEnds: pack.sale ? pack.sale.endsAt.slice(0, 16) : '',
        }
      : blank,
  );
  const save = useMutation({
    mutationFn: () => (pack ? adminStoreApi.updatePack(pack.id, packFormToBody(v)) : adminStoreApi.createPack(packFormToBody(v))),
    onSuccess: () => {
      toast.success('Pack saved ✦');
      void qc.invalidateQueries({ queryKey: ['admin', 'store', 'packs'] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={pack ? `Edit ${pack.name}` : 'New gem pack'}
      footer={
        <PillButton fullWidth loading={save.isPending} disabled={!v.name || !v.gems || !v.price} onClick={() => save.mutate()}>
          Save pack
        </PillButton>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <PillInput label="Name" value={v.name} onChange={set('name')} />
          <PillInput label="Key" value={v.key} onChange={set('key')} />
          <PillInput label="Gems" inputMode="numeric" value={v.gems} onChange={set('gems')} />
          <PillInput label="Bonus %" inputMode="numeric" value={v.bonusPct} onChange={set('bonusPct')} />
          <PillInput label="Price" prefix="₹" inputMode="decimal" value={v.price} onChange={set('price')} />
          <PillInput label="List price" prefix="₹" inputMode="decimal" value={v.listPrice} onChange={set('listPrice')} />
        </div>
        <PillSelect
          label="Audience"
          value={v.audience}
          onChange={set('audience')}
          options={[
            { value: 'all', label: 'Everyone' },
            { value: 'creator', label: 'Creators' },
            { value: 'brand', label: 'Brands' },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <PillInput label="Sale label" placeholder="Diwali flash sale" value={v.saleLabel} onChange={set('saleLabel')} />
          <PillInput label="Sale ends" type="datetime-local" value={v.saleEnds} onChange={set('saleEnds')} />
        </div>
      </div>
    </Sheet>
  );
}

export function PacksAdmin() {
  const q = useQuery({ queryKey: ['admin', 'store', 'packs'], queryFn: adminStoreApi.packs });
  const [editing, setEditing] = useState<GemPack | null | 'new'>(null);
  const packs = listOf(q.data);
  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Gem packs"
        subtitle="Packs, bonuses and flash sales."
        actions={
          <PillButton size="sm" trailingIcon={<Plus />} onClick={() => setEditing('new')}>
            New pack
          </PillButton>
        }
      />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonGrid count={3} />
      ) : packs.length ? (
        <div className="stagger-in grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {packs.map((p) => (
            <PackCard key={p.id} pack={p} onEdit={() => setEditing(p)} />
          ))}
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyCampaigns" title="No gem packs" description="Create the first pack to open the shop." />
        </GlassCard>
      )}
      {editing ? <PackEditor pack={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
