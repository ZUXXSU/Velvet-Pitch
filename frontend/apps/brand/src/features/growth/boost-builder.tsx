'use client';

import {
  isApiError,
  useBoostProducts,
  useCampaigns,
  useCreateBoost,
  useCreatorProfile,
  useEntitlements,
  useLookups,
  useMyPages,
  useWallet,
  type BoostKind,
  type BoostProduct,
} from '@velvet/api-client';
import { Banner, DrawCheck, GlassCard, PillButton, PillInput, PillSelect, SectionTitle, SegmentedPills, SkeletonCard, SparkleBurst, cn, formatCount } from '@velvet/ui';
import { Gem, Megaphone, Rocket } from 'lucide-react';
import { useMemo, useState } from 'react';
import { estimateReach } from './money';

const brandKinds: BoostKind[] = ['campaign_boost', 'page_boost', 'urgent_tag', 'featured_badge', 'push_blast', 'carousel_slot'];
const creatorKinds: BoostKind[] = ['creator_spotlight'];

export function boostCost(product: BoostProduct | undefined, days: number, bid?: number): number {
  if (!product) return 0;
  if (product.kind === 'push_blast') return product.gemsPerDay;
  const perDay = product.pricing === 'auction' ? Math.max(bid ?? 0, product.minBidGemsPerDay ?? 0) : product.gemsPerDay;
  return perDay * days;
}

export function boostError(e: unknown): string {
  if (isApiError(e)) {
    if (e.code === 'INSUFFICIENT_GEMS') return 'Not enough gems. Top up in the gem shop.';
    if (e.code === 'PUSH_LIMIT') return 'You can send one push blast every 24 hours.';
    return e.message;
  }
  return 'Could not start the boost.';
}

export function BoostBuilder({ side, onCreated }: { side: 'creator' | 'brand'; onCreated?: (id: string) => void }) {
  const products = useBoostProducts();
  const lookups = useLookups();
  const wallet = useWallet();
  const ent = useEntitlements();
  const campaigns = useCampaigns(side === 'brand' ? { status: 'live', pageSize: 50 } : {});
  const pages = useMyPages();
  const me = useCreatorProfile(side === 'creator');
  const create = useCreateBoost();
  const allowed = side === 'brand' ? brandKinds : creatorKinds;
  const list = (products.data ?? []).filter((p) => p.active && allowed.includes(p.kind));
  const [kind, setKind] = useState<BoostKind | null>(null);
  const product = list.find((p) => p.kind === (kind ?? list[0]?.kind));
  const [targetId, setTargetId] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [days, setDays] = useState(7);
  const [bid, setBid] = useState('');
  const [source, setSource] = useState<'gems' | 'plan'>('gems');
  const [burst, setBurst] = useState(0);

  const targets = useMemo(() => {
    if (!product) return [];
    if (product.kind === 'creator_spotlight') return me.data ? [{ value: me.data.id, label: me.data.name }] : [];
    if (product.kind === 'page_boost') return (pages.data ?? []).map((p) => ({ value: p.id, label: p.name }));
    return (side === 'brand' ? (campaigns.data?.data ?? []) : []).map((c) => ({ value: c.id, label: c.title }));
  }, [product, me.data, pages.data, campaigns.data, side]);

  const target = targetId || targets[0]?.value || '';
  const cost = boostCost(product, days, Number(bid) || undefined);
  const reach = estimateReach({ days: product?.kind === 'push_blast' ? 1 : days, slots: product?.slotsPerSegment ?? 3, category: category || undefined, city: city || undefined, bidMultiplier: product?.pricing === 'auction' && product.minBidGemsPerDay ? Math.max(1, (Number(bid) || product.minBidGemsPerDay) / product.minBidGemsPerDay) : 1 });
  const planBoosts = Number(ent.data?.entitlements.boostsIncludedPerMonth ?? 0);
  const planLeft = planBoosts === -1 ? Infinity : planBoosts - (ent.data?.usage.boostsUsedThisMonth ?? 0);
  const balance = wallet.data?.gems.total ?? 0;
  const short = source === 'gems' && cost > balance;

  if (products.isPending) return <SkeletonCard lines={6} />;
  if (!product) return <Banner tone="info">Boosts are not available right now.</Banner>;

  const submit = () =>
    create.mutate(
      {
        kind: product.kind,
        targetId: target,
        days: product.kind === 'push_blast' ? undefined : days,
        category: category || undefined,
        city: city || undefined,
        pricing: product.pricing,
        bidGemsPerDay: product.pricing === 'auction' ? Number(bid) || product.minBidGemsPerDay : undefined,
        source,
      },
      {
        onSuccess: (b) => {
          setBurst((n) => n + 1);
          onCreated?.(b.id);
        },
      },
    );

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <GlassCard radius="xl" padding="lg" className="fade-up space-y-5" aria-label="Boost builder">
        <SectionTitle title="1 · What to boost" />
        <div role="radiogroup" aria-label="Boost type" className="stagger-in grid grid-cols-1 gap-2 sm:grid-cols-2">
          {list.map((p) => (
            <button
              key={p.kind}
              type="button"
              role="radio"
              aria-checked={product.kind === p.kind}
              onClick={() => {
                setKind(p.kind);
                setTargetId('');
              }}
              className={cn('rounded-card bg-surface-solid p-4 text-left ring-2 transition-[box-shadow,transform] active:scale-[0.98]', product.kind === p.kind ? 'ring-primary' : 'ring-transparent hover:ring-outline')}
            >
              <span className="block text-label font-semibold text-on-surface">{p.name}</span>
              <span className="block text-caption text-on-surface-variant">
                {p.pricing === 'auction' ? `Bid from ${p.minBidGemsPerDay} gems/day` : p.kind === 'push_blast' ? `${p.gemsPerDay} gems per blast` : `${p.gemsPerDay} gems/day`}
              </span>
            </button>
          ))}
        </div>
        <PillSelect label="Target" value={target} onChange={(e) => setTargetId(e.target.value)} options={targets} placeholder={targets.length ? undefined : 'Nothing to boost yet'} />
        <SectionTitle title="2 · Audience" />
        <div className="grid gap-3 sm:grid-cols-2">
          <PillSelect
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[{ value: '', label: 'All categories' }, ...(lookups.data?.categories ?? []).map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))]}
          />
          <PillSelect
            label="City"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            options={[{ value: '', label: 'All of India' }, ...Array.from(new Set((lookups.data?.cities ?? []).map((c) => c.name))).slice(0, 60).map((n) => ({ value: n, label: n }))]}
          />
        </div>
        {product.kind !== 'push_blast' ? (
          <>
            <SectionTitle title="3 · Duration" />
            <SegmentedPills ariaLabel="Duration" value={String(days)} onChange={(v) => setDays(Number(v))} options={product.durations.map((d) => ({ value: String(d), label: `${d}d` }))} />
          </>
        ) : null}
        {product.pricing === 'auction' ? (
          <PillInput label="Your bid (gems/day)" inputMode="numeric" hint={`Minimum ${product.minBidGemsPerDay}. Top ${product.slotsPerSegment} bids win the slot.`} value={bid} onChange={(e) => setBid(e.target.value.replace(/\D/g, ''))} />
        ) : null}
        <SegmentedPills
          ariaLabel="Pay with"
          value={source}
          onChange={setSource}
          options={[
            { value: 'gems', label: 'Gems' },
            ...(planLeft > 0 ? [{ value: 'plan' as const, label: `Plan (${planLeft === Infinity ? '∞' : planLeft} left)` }] : []),
          ]}
        />
      </GlassCard>
      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <GlassCard radius="xl" padding="lg" className="glass-rose fade-up relative space-y-4" aria-label="Reach preview">
          <SparkleBurst trigger={burst} />
          <p className="inline-flex items-center gap-2 text-label font-semibold">
            <Megaphone className="size-4" /> Estimated reach
          </p>
          <p className="text-display tabular" data-testid="reach">
            {formatCount(reach.low)}–{formatCount(reach.high)}
          </p>
          <p className="text-caption opacity-80">
            {category ? lookups.data?.categories.find((c) => c.key === category)?.label : 'All categories'} · {city || 'All of India'}
            {product.kind !== 'push_blast' ? ` · ${days} days` : ''}
          </p>
          <div className="flex items-center justify-between rounded-card bg-white/20 p-3">
            <span className="text-label">Cost</span>
            <span className="inline-flex items-center gap-1 text-title tabular">
              <Gem className="size-4" /> {source === 'plan' ? 'Included' : cost}
            </span>
          </div>
          <p className="text-caption opacity-80">Balance {balance} gems</p>
        </GlassCard>
        {short ? <Banner tone="warning">You need {cost - balance} more gems.</Banner> : null}
        {create.isError ? <Banner tone="danger">{boostError(create.error)}</Banner> : null}
        {create.isSuccess ? (
          <Banner tone="success" icon={<DrawCheck size={18} />}>
            Boost {create.data.status === 'queued' ? 'queued for the next open slot' : 'is live'} ✦
          </Banner>
        ) : null}
        <PillButton fullWidth leadingIcon={<Rocket />} disabled={!target || short} loading={create.isPending} onClick={submit}>
          Launch boost
        </PillButton>
      </div>
    </div>
  );
}
