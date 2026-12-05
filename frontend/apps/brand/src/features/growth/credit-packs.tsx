'use client';

import { useCatalog, useCreatorCredits, useTopupCredits, useWallet, type CreditPack } from '@velvet/api-client';
import { CountUp, EmptyState, ErrorState, GlassCard, PillButton, SkeletonGrid, StatTile, formatDate, formatPaise, toast } from '@velvet/ui';
import { CalendarClock, Gem, Sparkles, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';
import { CheckoutSheet, type CheckoutTarget } from './checkout-sheet';

function idemKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`;
}

export function CreditPacks() {
  const catalog = useCatalog();
  const wallet = useWallet();
  const credits = useCreatorCredits();
  const topup = useTopupCredits();
  const [target, setTarget] = useState<CheckoutTarget | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const packs = (catalog.data?.creditPacks ?? []).filter((p) => p.active).sort((a, b) => a.sort - b.sort);
  const gems = wallet.data?.gems.total;
  const c = credits.data;

  const payGems = (p: CreditPack) => {
    setBusy(p.key);
    topup.mutate(
      { packKey: p.key, idempotencyKey: idemKey() },
      {
        onSuccess: (r) => toast.success(`+${r.creditsAdded} credits ✨`, { description: `${r.gemsSpent} gems spent.` }),
        onError: (e) => toast.error(errorMessage(e)),
        onSettled: () => setBusy(null),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="stagger-in grid grid-cols-3 gap-3">
        <StatTile loading={!c} icon={<Sparkles />} label="Credits" value={c ? <CountUp value={c.balance} /> : '—'} />
        <StatTile loading={!c} icon={<CalendarClock />} tone="warning" label="Free resets" value={c ? formatDate(c.resetsOn) : '—'} hint={c ? `${c.monthlyFree} free each month` : undefined} />
        <StatTile loading={gems === undefined} icon={<Gem />} tone="success" label="Gems" value={gems !== undefined ? <CountUp value={gems} /> : '—'} />
      </div>
      {catalog.isPending ? (
        <SkeletonGrid count={4} />
      ) : catalog.isError ? (
        <ErrorState error={catalog.error} onRetry={() => void catalog.refetch()} />
      ) : packs.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState image="emptySearch" title="No credit packs right now" description="Check back soon." />
        </div>
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {packs.map((p) => {
            const short = gems !== undefined && gems < p.gemsPrice;
            return (
              <article key={p.id} aria-label={p.name} className="glass press flex flex-col items-center gap-3 rounded-card-xl p-6 text-center transition-transform hover:-translate-y-1">
                <span className="icon-3d float-in flex size-16 items-center justify-center rounded-full bg-gradient-primary text-on-primary shadow-[var(--shadow-soft)]">
                  <Ticket className="size-7" />
                </span>
                <p className="text-display tabular text-on-surface">
                  <CountUp value={p.credits} />
                </p>
                <p className="text-label text-on-surface-variant">{p.name} · never expire</p>
                <div className="mt-auto flex w-full flex-col gap-2">
                  <PillButton size="md" fullWidth trailingIcon={null} leadingIcon={<Gem />} disabled={short || (busy !== null && busy !== p.key)} loading={busy === p.key} onClick={() => payGems(p)}>
                    {p.gemsPrice} gems
                  </PillButton>
                  <PillButton
                    size="md"
                    fullWidth
                    variant="secondary"
                    trailingIcon={null}
                    onClick={() => setTarget({ kind: 'item', item: { type: 'credit_pack', id: p.id }, title: p.name, pricePaise: p.pricePaise })}
                  >
                    {formatPaise(p.pricePaise)}
                  </PillButton>
                  {short ? (
                    <Link href={routes.creator.gems} className="text-caption font-semibold text-accent-text underline-offset-4 hover:underline">
                      Need more gems?
                    </Link>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <GlassCard radius="xl" padding="md" className="fade-up text-caption text-on-surface-variant">
        Free monthly credits are used first; bought credits never expire. INR prices include GST.
      </GlassCard>
      <CheckoutSheet target={target} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  );
}
