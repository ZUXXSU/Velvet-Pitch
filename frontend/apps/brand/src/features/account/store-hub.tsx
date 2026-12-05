'use client';

import { useCatalog, useChangeSubscription, useSubscription, useWallet, type BillingPeriod } from '@velvet/api-client';
import {
  ConfirmDialog,
  GlassCard,
  PageHeader,
  PillButton,
  PillSelect,
  SectionTitle,
  SkeletonCard,
  StatTile,
  formatCount,
  formatDate,
  formatPaise,
  toast,
} from '@velvet/ui';
import { ChevronRight, Crown, Gem, Gift, Rocket, Sparkles, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { SubscriptionPanel } from '@/features/growth/subscription-panel';
import { periods, priceFor } from '@/features/growth/money';
import { errorMessage } from '@/lib/errors';

export interface StoreLinks {
  plans: string;
  gems: string;
  boosts: string;
  referrals: string;
  rewards: string;
  credits?: string;
}

function Shortcut({ href, icon, title, hint }: { href: string; icon: ReactNode; title: string; hint: string }) {
  return (
    <Link href={href} className="glass press flex min-w-0 items-center gap-3 rounded-card p-3 [&_svg]:size-5">
      <span className="shrink-0 text-accent-text">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-label font-semibold text-on-surface">{title}</span>
        <span className="block truncate text-caption text-on-surface-variant">{hint}</span>
      </span>
      <ChevronRight className="shrink-0 text-on-surface-variant" />
    </Link>
  );
}

function ChangePlanCard({ audience }: { audience: 'creator' | 'brand' }) {
  const sub = useSubscription();
  const catalog = useCatalog();
  const change = useChangeSubscription();
  const [planKey, setPlanKey] = useState('');
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const [confirm, setConfirm] = useState(false);
  const s = sub.data;

  useEffect(() => {
    if (s) {
      setPlanKey(s.plan.key);
      setPeriod(s.period);
    }
  }, [s]);

  if (!s) return null;
  const plans = (catalog.data?.plans ?? []).filter((p) => p.audience === audience || p.audience === 'all').sort((a, b) => a.rank - b.rank);
  const plan = plans.find((p) => p.key === planKey);
  const price = plan ? priceFor(plan, period) : undefined;
  const same = planKey === s.plan.key && period === s.period;

  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-4" aria-label="Change plan">
      <SectionTitle title="Change plan" />
      <div className="grid gap-4 sm:grid-cols-2">
        <PillSelect label="Plan" value={planKey} onChange={(e) => setPlanKey(e.target.value)} options={plans.map((p) => ({ value: p.key, label: p.name }))} />
        <PillSelect
          label="Billing"
          value={period}
          onChange={(e) => setPeriod(e.target.value as BillingPeriod)}
          options={periods.filter((x) => !plan || priceFor(plan, x.value)).map((x) => ({ value: x.value, label: x.label }))}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-on-surface-variant">{price ? `${formatPaise(price.pricePaise)} per ${periods.find((x) => x.value === period)?.label.toLowerCase()} cycle` : 'Pick a plan'}</p>
        <PillButton size="sm" disabled={same || !price} onClick={() => setConfirm(true)}>
          Change plan
        </PillButton>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Switch to ${plan?.name ?? 'this plan'}?`}
        description="Upgrades apply now with a prorated charge. Downgrades apply at the end of this billing period."
        confirmLabel="Confirm change"
        loading={change.isPending}
        onConfirm={() =>
          change.mutate(
            { planKey, period },
            {
              onSuccess: (r) => {
                setConfirm(false);
                const { creditPaise, chargePaise } = r.proration;
                toast.success(chargePaise > 0 ? `Plan changed · ${formatPaise(chargePaise)} charged` : creditPaise > 0 ? `Plan changed · ${formatPaise(creditPaise)} credited` : 'Plan change scheduled');
              },
              onError: (e) => toast.error(errorMessage(e)),
            },
          )
        }
      />
    </GlassCard>
  );
}

export function StoreHub({ audience, links }: { audience: 'creator' | 'brand'; links: StoreLinks }) {
  const wallet = useWallet();
  const w = wallet.data;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader align="start" title="Store" subtitle="Your wallet, plan and purchases in one place." />
      {wallet.isPending ? (
        <SkeletonCard lines={2} />
      ) : w ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-4" aria-label="Wallet">
          <SectionTitle title="Wallet" />
          <div className="stagger-in grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
            <StatTile icon={<Gem />} label="Total gems" value={formatCount(w.gems.total)} />
            <StatTile label="Paid" value={formatCount(w.gems.paid)} />
            <StatTile label="Promo" value={formatCount(w.gems.promo)} />
          </div>
          {w.expiring.length ? (
            <ul className="space-y-1">
              {w.expiring.map((e) => (
                <li key={e.expiresAt} className="text-caption text-on-surface-variant">
                  {formatCount(e.amount)} promo gems expire {formatDate(e.expiresAt)}
                </li>
              ))}
            </ul>
          ) : null}
        </GlassCard>
      ) : null}
      <div className="stagger-in grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <Shortcut href={links.plans} icon={<Crown />} title="Plans" hint="Compare and upgrade" />
        <Shortcut href={links.gems} icon={<Gem />} title="Gem shop" hint="Top up gems" />
        {links.credits ? <Shortcut href={links.credits} icon={<Sparkles />} title="Credits" hint="Application credits" /> : null}
        <Shortcut href={links.boosts} icon={<Rocket />} title="Boosts" hint="Get seen first" />
        <Shortcut href={links.rewards} icon={<Trophy />} title="Rewards" hint="Streak & missions" />
        <Shortcut href={links.referrals} icon={<Gift />} title="Refer" hint="Earn gems" />
      </div>
      <SubscriptionPanel />
      <ChangePlanCard audience={audience} />
    </div>
  );
}
