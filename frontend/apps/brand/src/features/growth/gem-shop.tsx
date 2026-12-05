'use client';

import { useCatalog, useLedger, useWallet, type GemPack } from '@velvet/api-client';
import { CountUp, EmptyState, ErrorState, GlassCard, PillButton, SectionTitle, SkeletonGrid, SkeletonList, StatTile, cn, formatDate, formatPaise } from '@velvet/ui';
import { Clock, Gem, Sparkles, Zap } from 'lucide-react';
import { useState } from 'react';
import { CheckoutSheet, type CheckoutTarget } from './checkout-sheet';
import { Countdown } from './countdown';

export function onSale(p: GemPack, now = Date.now()): boolean {
  return !!p.sale && new Date(p.sale.endsAt).getTime() > now;
}

export function PackCard({ pack, onBuy, featured }: { pack: GemPack; onBuy: (p: GemPack) => void; featured?: boolean }) {
  const sale = onSale(pack);
  return (
    <article aria-label={pack.name} className={cn('glass press relative flex flex-col items-center gap-3 overflow-hidden rounded-card-xl p-6 text-center transition-transform hover:-translate-y-1', featured && 'ring-2 ring-gold/70')}>
      {pack.bonusPct > 0 ? (
        <span className="absolute right-3 top-3 rounded-pill bg-gradient-primary px-2.5 py-1 text-caption font-semibold text-on-primary shadow-none">+{pack.bonusPct}% bonus</span>
      ) : null}
      <span className="icon-3d float-in flex size-20 items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_30%,#fff,var(--accent-soft)_45%,var(--accent))] text-white shadow-[var(--shadow-soft)]">
        <Gem className="size-9 drop-shadow" />
      </span>
      <p className="text-display tabular text-on-surface">
        <CountUp value={pack.gems} />
      </p>
      <p className="text-label text-on-surface-variant">
        {pack.name}
        {pack.bonusGems ? <span className="ml-1 font-semibold text-accent-text">+{pack.bonusGems} bonus</span> : null}
      </p>
      {pack.extras?.boosts?.length ? <p className="text-caption text-on-surface-variant">Includes {pack.extras.boosts.map((b) => `${b.days}-day ${b.kind.replace(/_/g, ' ')}`).join(', ')}</p> : null}
      {sale && pack.sale ? (
        <span className="pop-in inline-flex items-center gap-1 rounded-pill bg-live/15 px-3 py-1 text-caption font-semibold text-live">
          <Zap className="size-3.5" /> {pack.sale.label} · <Countdown endsAt={pack.sale.endsAt} className="tabular" />
        </span>
      ) : null}
      <div className="mt-auto">
        {pack.listPricePaise > pack.pricePaise ? <p className="text-caption text-on-surface-variant line-through">{formatPaise(pack.listPricePaise)}</p> : null}
        <PillButton size="md" onClick={() => onBuy(pack)}>
          {formatPaise(pack.pricePaise)}
        </PillButton>
      </div>
    </article>
  );
}

export function GemShop({ audience }: { audience: 'creator' | 'brand' }) {
  const catalog = useCatalog();
  const wallet = useWallet();
  const ledger = useLedger();
  const [target, setTarget] = useState<CheckoutTarget | null>(null);
  const packs = (catalog.data?.packs ?? []).filter((p) => p.audience === audience || p.audience === 'all');
  const w = wallet.data;
  const rows = ledger.data?.pages.flatMap((p) => p.data) ?? [];
  const featured = packs.reduce<GemPack | null>((best, p) => (!best || p.bonusPct > best.bonusPct ? p : best), null);

  return (
    <div className="space-y-6">
      <div className="stagger-in grid grid-cols-3 gap-3">
        <StatTile loading={!w} icon={<Gem />} label="Gems" value={w ? <CountUp value={w.gems.total} /> : '—'} />
        <StatTile loading={!w} icon={<Sparkles />} tone="success" label="Paid" value={w ? <CountUp value={w.gems.paid} /> : '—'} />
        <StatTile loading={!w} icon={<Clock />} tone="warning" label="Promo" value={w ? <CountUp value={w.gems.promo} /> : '—'} hint={w?.expiring[0] ? `${w.expiring[0].amount} expire ${formatDate(w.expiring[0].expiresAt)}` : undefined} />
      </div>
      {catalog.isPending ? (
        <SkeletonGrid count={4} />
      ) : catalog.isError ? (
        <ErrorState error={catalog.error} onRetry={() => void catalog.refetch()} />
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {packs.map((p) => (
            <PackCard key={p.id} pack={p} featured={p.id === featured?.id} onBuy={(pack) => setTarget({ kind: 'item', item: { type: pack.extras ? 'bundle' : 'gem_pack', id: pack.id }, title: pack.name, pricePaise: pack.pricePaise })} />
          ))}
        </div>
      )}
      <GlassCard radius="xl" padding="lg" className="fade-up space-y-3" aria-label="Wallet history">
        <SectionTitle title="Wallet history" />
        {ledger.isPending ? (
          <SkeletonList rows={4} />
        ) : rows.length === 0 ? (
          <EmptyState compact image="emptySearch" title="No gem activity yet" description="Purchases, rewards and spends show up here." />
        ) : (
          <ul className="stagger-in space-y-2">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-card bg-surface-muted/60 p-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label text-on-surface">{r.label}</span>
                  <span className="block text-caption text-on-surface-variant">
                    {formatDate(r.createdAt)} · {r.bucket}
                  </span>
                </span>
                <span className={cn('tabular text-label font-semibold', r.delta >= 0 ? 'text-success' : 'text-on-surface')}>
                  {r.delta >= 0 ? '+' : ''}
                  {r.delta}
                </span>
              </li>
            ))}
          </ul>
        )}
        {ledger.hasNextPage ? (
          <PillButton size="sm" variant="secondary" trailingIcon={null} loading={ledger.isFetchingNextPage} onClick={() => void ledger.fetchNextPage()}>
            Load more
          </PillButton>
        ) : null}
      </GlassCard>
      <CheckoutSheet target={target} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  );
}
