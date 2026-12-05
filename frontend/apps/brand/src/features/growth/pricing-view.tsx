'use client';

import { useCatalog, useSubscription, type BillingPeriod, type Plan } from '@velvet/api-client';
import { ErrorState, PillButton, SegmentedPills, SkeletonGrid, cn, formatPaise } from '@velvet/ui';
import { Check, Crown, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { CheckoutSheet, type CheckoutTarget } from './checkout-sheet';
import { bestPeriod, entitlementLabel, entitlementValue, perMonthPaise, periods, priceFor } from './money';

export function PeriodToggle({ value, onChange, best }: { value: BillingPeriod; onChange: (p: BillingPeriod) => void; best: BillingPeriod }) {
  return (
    <SegmentedPills
      ariaLabel="Billing period"
      value={value}
      onChange={onChange}
      options={periods.map((p) => ({
        value: p.value,
        label:
          p.value === best ? (
            <span className="inline-flex items-center gap-1">
              {p.label}
              <span className="pop-in rounded-pill bg-gold/30 px-1.5 text-caption font-semibold text-on-surface">Best value</span>
            </span>
          ) : (
            p.label
          ),
      }))}
    />
  );
}

export function PlanCard({
  plan,
  period,
  current,
  highlight,
  onChoose,
}: {
  plan: Plan;
  period: BillingPeriod;
  current: boolean;
  highlight: boolean;
  onChoose?: (plan: Plan) => void;
}) {
  const price = priceFor(plan, period);
  const free = !price || price.pricePaise === 0;
  const keys = Object.entries(plan.entitlements).filter(([, v]) => v !== false && v !== 0);
  return (
    <article
      aria-label={plan.name}
      className={cn(
        'glass relative flex flex-col gap-4 rounded-card-xl p-6 transition-transform duration-300 hover:-translate-y-1',
        highlight && 'glass-rose ring-2 ring-gold/70 shadow-[0_20px_50px_rgba(214,39,127,0.35)]',
      )}
    >
      {highlight ? (
        <span className="pearl absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-pill bg-gold px-3 py-1 text-caption font-semibold text-[#3a0f2e]">
          <Crown className="size-3.5" /> Most loved
        </span>
      ) : null}
      <div>
        <h3 className="font-display text-h2">{plan.name}</h3>
        {plan.trialDays ? <p className="text-caption opacity-80">{plan.trialDays}-day free trial</p> : null}
      </div>
      <div>
        {free ? (
          <p className="text-display tabular">Free</p>
        ) : (
          <>
            <p className="flex flex-wrap items-baseline text-display tabular xl:text-h1">
              {formatPaise(perMonthPaise(price))}
              <span className="text-body opacity-70">/mo</span>
            </p>
            <p className="text-caption opacity-80">
              {formatPaise(price.pricePaise)} billed {periods.find((p) => p.value === period)?.label.toLowerCase()}
              {price.discountPct ? <span className="ml-1 font-semibold text-success">save {price.discountPct}%</span> : null}
            </p>
            {price.listPricePaise > price.pricePaise ? <p className="text-caption line-through opacity-60">{formatPaise(price.listPricePaise)}</p> : null}
          </>
        )}
      </div>
      <ul className="stagger-in flex-1 space-y-2">
        {keys.slice(0, 8).map(([k, v]) => (
          <li key={k} className="flex items-center gap-2 text-label">
            <Check className="size-4 shrink-0 text-accent" />
            <span className="flex-1">{entitlementLabel(k)}</span>
            {typeof v === 'number' ? <span className="tabular font-semibold">{entitlementValue(v)}</span> : null}
          </li>
        ))}
      </ul>
      {onChoose ? (
        current ? (
          <span className="inline-flex items-center justify-center gap-1 rounded-pill bg-surface-solid/70 px-4 py-3 text-label font-semibold text-on-surface">
            <Sparkles className="size-4 text-gold" /> Current plan
          </span>
        ) : (
          <PillButton variant={highlight ? 'secondary' : 'ink'} fullWidth disabled={free} onClick={() => onChoose(plan)}>
            {free ? 'Included' : plan.key.endsWith('enterprise') ? 'Talk to us' : 'Choose'}
          </PillButton>
        )
      ) : null}
    </article>
  );
}

export function PricingView({ audience, interactive = true }: { audience: 'creator' | 'brand'; interactive?: boolean }) {
  const catalog = useCatalog();
  const sub = useSubscription();
  const plans = (catalog.data?.plans ?? []).filter((p) => p.audience === audience || p.audience === 'all').sort((a, b) => a.rank - b.rank);
  const best = bestPeriod(plans);
  const [period, setPeriod] = useState<BillingPeriod>(best);
  const [target, setTarget] = useState<CheckoutTarget | null>(null);
  const currentKey = sub.data?.plan.key;
  const currentRank = plans.find((p) => p.key === currentKey)?.rank ?? 0;
  const highlightKey = plans.length > 2 ? plans[Math.floor(plans.length / 2)]?.key : plans[plans.length - 1]?.key;

  if (catalog.isPending) return <SkeletonGrid count={3} />;
  if (catalog.isError) return <ErrorState error={catalog.error} onRetry={() => void catalog.refetch()} />;

  return (
    <div className="space-y-6">
      <div className="fade-up -my-3 flex justify-center overflow-x-auto px-3 py-3 scrollbar-none">
        <PeriodToggle value={period} onChange={setPeriod} best={best} />
      </div>
      <div className={cn('stagger-in grid grid-cols-1 gap-5 pt-3', plans.length >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-3')}>
        {plans.map((p) => (
          <PlanCard
            key={p.id}
            plan={p}
            period={period}
            current={p.key === currentKey}
            highlight={p.key === highlightKey}
            onChoose={
              interactive
                ? (plan) => {
                    const price = priceFor(plan, period);
                    if (!price) return;
                    setTarget({
                      kind: 'plan',
                      planKey: plan.key,
                      period,
                      title: `${plan.name} · ${periods.find((x) => x.value === period)?.label}`,
                      pricePaise: price.pricePaise,
                      change: !!currentKey && currentRank > 0,
                      trialDays: plan.trialDays,
                    });
                  }
                : undefined
            }
          />
        ))}
      </div>
      <CheckoutSheet target={target} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  );
}
