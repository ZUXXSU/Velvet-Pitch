'use client';

import { adminStoreApi, listOf, type BillingPeriod, type Plan } from '@velvet/api-client';
import { Banner, EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, PillTextarea, Sheet, SkeletonList, StatusChip, SwitchRow, formatPaise, toast } from '@velvet/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { parseJsonObject, periodLabel, periods, rupeesInput, toPaise } from './shared';

export function PlanCard({ plan, onEdit }: { plan: Plan; onEdit: () => void }) {
  const active = (plan as Plan & { active?: boolean }).active !== false;
  return (
    <GlassCard className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-title text-on-surface">{plan.name}</p>
          <p className="text-caption text-on-surface-variant">
            {plan.key} · {plan.audience} · rank {plan.rank} · {plan.trialDays}-day trial
          </p>
        </div>
        <StatusChip status={active ? 'live' : 'paused'} label={active ? 'Active' : 'Inactive'} />
        <PillButton size="sm" variant="secondary" trailingIcon={<Pencil />} onClick={onEdit}>
          Edit
        </PillButton>
      </div>
      <ul aria-label={`${plan.name} prices`} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {periods.map((p) => {
          const price = plan.prices.find((x) => x.period === p.value);
          return (
            <li key={p.value} className={`rounded-[18px] p-3 ${p.value === 'yearly' ? 'bg-accent-soft' : 'bg-surface-muted/70'}`}>
              <p className="text-caption text-on-surface-variant">{p.label}</p>
              <p className="text-label font-semibold tabular text-on-surface">{price ? formatPaise(price.pricePaise) : '—'}</p>
              {price?.discountPct ? <p className="text-caption text-success">{price.discountPct}% off</p> : null}
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
}

function PlanEditor({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const qc = useQueryClient();
  const [ent, setEnt] = useState(JSON.stringify(plan.entitlements, null, 2));
  const [trial, setTrial] = useState(String(plan.trialDays));
  const [active, setActive] = useState((plan as Plan & { active?: boolean }).active !== false);
  const [prices, setPrices] = useState<Record<BillingPeriod, string>>(
    Object.fromEntries(periods.map((p) => [p.value, rupeesInput(plan.prices.find((x) => x.period === p.value)?.pricePaise)])) as Record<BillingPeriod, string>,
  );
  const parsed = parseJsonObject(ent);
  const save = useMutation({
    mutationFn: async () => {
      await adminStoreApi.updatePlan(plan.id, { entitlements: parsed.value ?? plan.entitlements, trialDays: Number(trial) || 0, active } as Partial<Plan>);
      const list = periods
        .map((p) => ({ period: p.value, pricePaise: toPaise(prices[p.value]) }))
        .filter((x): x is { period: BillingPeriod; pricePaise: number } => x.pricePaise !== null && prices[x.period] !== '');
      if (list.length) await adminStoreApi.setPrices(plan.id, list.map((x) => ({ ...x, active: true })));
    },
    onSuccess: () => {
      toast.success(`${plan.name} saved ✦`);
      void qc.invalidateQueries({ queryKey: ['admin', 'store', 'plans'] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit ${plan.name}`}
      size="lg"
      footer={
        <PillButton fullWidth loading={save.isPending} disabled={!!parsed.error} onClick={() => save.mutate()}>
          Save plan
        </PillButton>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {periods.map((p) => (
            <PillInput key={p.value} label={`${periodLabel(p.value)} price`} prefix="₹" inputMode="decimal" value={prices[p.value]} onChange={(e) => setPrices((s) => ({ ...s, [p.value]: e.target.value }))} />
          ))}
        </div>
        <PillInput label="Trial days" inputMode="numeric" value={trial} onChange={(e) => setTrial(e.target.value.replace(/\D/g, ''))} />
        <SwitchRow title="Active" description="Inactive plans are hidden from pricing" checked={active} onCheckedChange={setActive} />
        <PillTextarea label="Entitlements (JSON)" rows={10} className="font-mono text-caption" value={ent} error={parsed.error} onChange={(e) => setEnt(e.target.value)} />
        {parsed.error ? <Banner tone="danger">{parsed.error}</Banner> : null}
      </div>
    </Sheet>
  );
}

export function PlansAdmin() {
  const q = useQuery({ queryKey: ['admin', 'store', 'plans'], queryFn: adminStoreApi.plans });
  const [editing, setEditing] = useState<Plan | null>(null);
  const plans = listOf(q.data).sort((a, b) => a.audience.localeCompare(b.audience) || a.rank - b.rank);
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Plans" subtitle="Creator and brand plans, prices and entitlements." />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={4} />
      ) : plans.length ? (
        <div className="stagger-in space-y-3">
          {plans.map((p) => (
            <PlanCard key={p.id} plan={p} onEdit={() => setEditing(p)} />
          ))}
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyCampaigns" title="No plans yet" />
        </GlassCard>
      )}
      {editing ? <PlanEditor plan={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
