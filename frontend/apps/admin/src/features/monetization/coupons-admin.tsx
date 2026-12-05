'use client';

import { adminStoreApi, listOf, type Coupon } from '@velvet/api-client';
import { Checkbox, EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, PillSelect, Sheet, SkeletonList, StatusChip, SwitchRow, toast } from '@velvet/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, TicketPercent } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const targets = ['gem_pack', 'subscription', 'bundle', 'boost'] as const;

export function couponValueLabel(c: Pick<Coupon, 'kind' | 'value'>): string {
  return c.kind === 'percent' ? `${c.value}% off` : `₹${c.value / 100} off`;
}

export function validateCoupon(v: { code: string; value: string; kind: string; appliesTo: string[] }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!/^[A-Z0-9_-]{3,32}$/.test(v.code)) e.code = 'Use 3–32 capital letters, digits, - or _';
  const n = Number(v.value);
  if (!(n > 0) || (v.kind === 'percent' && n > 100)) e.value = v.kind === 'percent' ? 'Enter 1–100' : 'Enter an amount';
  if (!v.appliesTo.length) e.appliesTo = 'Pick at least one';
  return e;
}

function CouponEditor({ coupon, onClose }: { coupon: Coupon | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({
    code: coupon?.code ?? '',
    kind: coupon?.kind ?? 'percent',
    value: coupon ? String(coupon.kind === 'flat' ? coupon.value / 100 : coupon.value) : '',
    appliesTo: (coupon?.appliesTo ?? ['gem_pack', 'subscription']) as string[],
    firstPurchaseOnly: coupon?.firstPurchaseOnly ?? false,
    maxUses: coupon?.maxUses ? String(coupon.maxUses) : '',
    perUserLimit: String(coupon?.perUserLimit ?? 1),
    endsAt: coupon?.endsAt?.slice(0, 16) ?? '',
    active: coupon?.active ?? true,
  });
  const errors = validateCoupon(v);
  const body = (): Partial<Coupon> => ({
    code: v.code,
    kind: v.kind as Coupon['kind'],
    value: v.kind === 'flat' ? Math.round(Number(v.value) * 100) : Number(v.value),
    appliesTo: v.appliesTo as Coupon['appliesTo'],
    firstPurchaseOnly: v.firstPurchaseOnly,
    maxUses: v.maxUses ? Number(v.maxUses) : undefined,
    perUserLimit: Number(v.perUserLimit) || 1,
    endsAt: v.endsAt ? new Date(v.endsAt).toISOString() : undefined,
    active: v.active,
  });
  const save = useMutation({
    mutationFn: () => (coupon?.id ? adminStoreApi.updateCoupon(coupon.id, body()) : adminStoreApi.createCoupon(body())),
    onSuccess: () => {
      toast.success('Coupon saved ✦');
      void qc.invalidateQueries({ queryKey: ['admin', 'store', 'coupons'] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={coupon ? `Edit ${coupon.code}` : 'New coupon'}
      footer={
        <PillButton fullWidth disabled={Object.keys(errors).length > 0} loading={save.isPending} onClick={() => save.mutate()}>
          Save coupon
        </PillButton>
      }
    >
      <div className="space-y-3">
        <PillInput label="Code" value={v.code} error={v.code ? errors.code : undefined} onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase() })} />
        <div className="grid grid-cols-2 gap-3">
          <PillSelect
            label="Kind"
            value={v.kind}
            onChange={(e) => setV({ ...v, kind: e.target.value as Coupon['kind'] })}
            options={[
              { value: 'percent', label: 'Percent' },
              { value: 'flat', label: 'Flat ₹' },
            ]}
          />
          <PillInput label="Value" inputMode="decimal" value={v.value} error={v.value ? errors.value : undefined} onChange={(e) => setV({ ...v, value: e.target.value })} />
          <PillInput label="Max uses" inputMode="numeric" value={v.maxUses} onChange={(e) => setV({ ...v, maxUses: e.target.value.replace(/\D/g, '') })} />
          <PillInput label="Per user" inputMode="numeric" value={v.perUserLimit} onChange={(e) => setV({ ...v, perUserLimit: e.target.value.replace(/\D/g, '') })} />
        </div>
        <PillInput label="Ends" type="datetime-local" value={v.endsAt} onChange={(e) => setV({ ...v, endsAt: e.target.value })} />
        <div role="group" aria-label="Applies to" className="flex flex-wrap gap-3">
          {targets.map((t) => (
            <label key={t} className="inline-flex items-center gap-2 text-label text-on-surface">
              <Checkbox
                checked={v.appliesTo.includes(t)}
                onCheckedChange={(c) => setV({ ...v, appliesTo: c ? [...v.appliesTo, t] : v.appliesTo.filter((x) => x !== t) })}
              />
              {t.replace('_', ' ')}
            </label>
          ))}
        </div>
        <SwitchRow title="First purchase only" checked={v.firstPurchaseOnly} onCheckedChange={(c) => setV({ ...v, firstPurchaseOnly: c })} />
        <SwitchRow title="Active" checked={v.active} onCheckedChange={(c) => setV({ ...v, active: c })} />
      </div>
    </Sheet>
  );
}

export function CouponsAdmin() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'store', 'coupons'], queryFn: adminStoreApi.coupons });
  const [editing, setEditing] = useState<Coupon | null | 'new'>(null);
  const toggle = useMutation({
    mutationFn: (c: Coupon) => adminStoreApi.updateCoupon(c.id as string, { active: !c.active }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'store', 'coupons'] }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const coupons = listOf(q.data);
  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Coupons"
        subtitle="Discount codes for packs, plans and boosts."
        actions={
          <PillButton size="sm" trailingIcon={<Plus />} onClick={() => setEditing('new')}>
            New coupon
          </PillButton>
        }
      />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={4} />
      ) : coupons.length ? (
        <ul className="stagger-in space-y-2">
          {coupons.map((c) => (
            <li key={c.id ?? c.code}>
              <GlassCard className="flex flex-wrap items-center gap-3">
                <TicketPercent className="size-6 shrink-0 text-accent" />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-mono text-label font-semibold text-on-surface">{c.code}</p>
                  <p className="text-caption text-on-surface-variant">
                    {couponValueLabel(c)} · {c.appliesTo.join(', ')}
                    {c.firstPurchaseOnly ? ' · first purchase' : ''}
                    {c.endsAt ? ` · ends ${new Date(c.endsAt).toLocaleDateString('en-IN')}` : ''}
                  </p>
                </div>
                <StatusChip status={c.active ? 'live' : 'paused'} label={c.active ? 'Active' : 'Inactive'} />
                <PillButton size="sm" variant="secondary" trailingIcon={null} onClick={() => setEditing(c)}>
                  Edit
                </PillButton>
                <PillButton size="sm" variant="ghost" trailingIcon={null} loading={toggle.isPending && toggle.variables?.code === c.code} onClick={() => toggle.mutate(c)}>
                  {c.active ? 'Deactivate' : 'Activate'}
                </PillButton>
              </GlassCard>
            </li>
          ))}
        </ul>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyCampaigns" title="No coupons yet" />
        </GlassCard>
      )}
      {editing ? <CouponEditor coupon={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
