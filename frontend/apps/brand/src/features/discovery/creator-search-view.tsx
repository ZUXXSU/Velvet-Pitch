'use client';

import { useCreateSavedSearch, useCreatorSearch, useLookups, type CreatorSearchFilters, type CreatorSearchRow } from '@velvet/api-client';
import { Avatar, EmptyState, ErrorState, FilterChips, GlassCard, PageHeader, PillButton, PillInput, PillSelect, SegmentedPills, Switch, VelvetLoader, formatCount, formatPaise, rupeesToPaise, toast } from '@velvet/ui';
import { BadgeCheck, BellPlus, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { routes } from '@/lib/routes';
import { errorMessage } from '@/lib/errors';

const TIERS = ['nano', 'micro', 'macro', 'mega', 'celebrity'];
const AGES = ['13-17', '18-24', '25-34', '35-44', '45+'] as const;
const SORTS = [
  { value: 'relevance', label: 'Top followers' },
  { value: 'engagement', label: 'Engagement' },
  { value: 'trust', label: 'Trust' },
  { value: 'price_low', label: 'Price ↑' },
  { value: 'price_high', label: 'Price ↓' },
] as const;

const num = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined);

export function filtersToRecord(f: CreatorSearchFilters): Record<string, string | number> {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string | number>;
}

export function CreatorRow({ c }: { c: CreatorSearchRow }) {
  return (
    <Link href={routes.creatorPublic(c.handle)} className="glass press flex items-center gap-3 rounded-card-xl p-3 transition-transform hover:-translate-y-0.5">
      <Avatar src={c.avatarUrl} name={c.name} size={52} />
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex items-center gap-1 text-label font-semibold text-on-surface">
          <span className="truncate">{c.name}</span>
          {c.verified ? <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-accent" /> : null}
        </span>
        <span className="block truncate text-caption text-on-surface-variant">
          @{c.handle} · {c.category} · {c.tier}
          {c.city ? ` · ${c.city}` : ''}
        </span>
        <span className="flex flex-wrap gap-x-3 text-caption tabular text-on-surface-variant">
          <span>{formatCount(c.followers)} followers</span>
          <span>{c.engagementRate.toFixed(1)}% ER</span>
          {c.priceFromPaise != null ? <span>from {formatPaise(c.priceFromPaise)}</span> : null}
          {c.trustScore != null ? <span>Trust {c.trustScore}</span> : null}
        </span>
      </span>
    </Link>
  );
}

export function CreatorSearchView() {
  const lookups = useLookups();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [minF, setMinF] = useState('');
  const [maxF, setMaxF] = useState('');
  const [minEr, setMinEr] = useState('');
  const [tiers, setTiers] = useState<string[]>([]);
  const [verified, setVerified] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [gender, setGender] = useState<'' | 'female' | 'male'>('');
  const [age, setAge] = useState('');
  const [language, setLanguage] = useState('');
  const [sort, setSort] = useState<NonNullable<CreatorSearchFilters['sort']>>('relevance');
  const [showFilters, setShowFilters] = useState(false);
  const save = useCreateSavedSearch();

  const filters = useMemo<CreatorSearchFilters>(
    () => ({
      q: q.trim() || undefined,
      category: category || undefined,
      city: city.trim() || undefined,
      minFollowers: num(minF),
      maxFollowers: num(maxF),
      minEngagement: num(minEr),
      tier: tiers.length ? tiers.join(',') : undefined,
      verified: verified ? 'true' : undefined,
      minPrice: minPrice ? (rupeesToPaise(minPrice) ?? undefined) : undefined,
      maxPrice: maxPrice ? (rupeesToPaise(maxPrice) ?? undefined) : undefined,
      gender: gender || undefined,
      age: (age || undefined) as CreatorSearchFilters['age'],
      language: language || undefined,
      sort,
    }),
    [q, category, city, minF, maxF, minEr, tiers, verified, minPrice, maxPrice, gender, age, language, sort],
  );
  const search = useCreatorSearch(filters);
  const rows = search.data?.creators ?? [];
  const categories = lookups.data?.categories ?? [];
  const languages = lookups.data?.languages ?? [];

  const onSave = () => {
    const name = window.prompt('Name this search', category ? `${category} creators` : 'My creator search');
    if (!name?.trim()) return;
    save.mutate({ kind: 'creators', name: name.trim().slice(0, 60), filters: filtersToRecord(filters), alerts: true }, { onSuccess: () => toast.success('Saved — we will alert you about new matches'), onError: (e) => toast.error(errorMessage(e)) });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader align="start" title="Find creators" subtitle="Filter by niche, reach, engagement, price and audience." />
      <div className="fade-up flex flex-wrap items-end gap-3">
        <PillInput label="Search" placeholder="Name, handle or bio" value={q} onChange={(e) => setQ(e.target.value)} containerClassName="min-w-0 flex-1 basis-56" />
        <PillButton variant="secondary" size="md" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          <SlidersHorizontal className="size-4" /> Filters
        </PillButton>
        <PillButton variant="ink" size="md" onClick={onSave} disabled={save.isPending}>
          <BellPlus className="size-4" /> Save search
        </PillButton>
      </div>
      {categories.length ? (
        <FilterChips ariaLabel="Categories" size="sm" wrap={false} options={categories.map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))} selected={category ? [category] : []} onToggle={(v) => setCategory(v === category ? '' : v)} />
      ) : null}
      {showFilters ? (
        <GlassCard radius="xl" padding="lg" className="fade-up grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <PillInput label="City" value={city} onChange={(e) => setCity(e.target.value)} />
          <PillInput label="Min followers" inputMode="numeric" value={minF} onChange={(e) => setMinF(e.target.value)} />
          <PillInput label="Max followers" inputMode="numeric" value={maxF} onChange={(e) => setMaxF(e.target.value)} />
          <PillInput label="Min engagement %" inputMode="decimal" value={minEr} onChange={(e) => setMinEr(e.target.value)} />
          <PillInput label="Price from ₹" inputMode="decimal" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
          <PillInput label="Price to ₹" inputMode="decimal" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
          <PillSelect label="Audience gender" value={gender} onChange={(e) => setGender(e.target.value as '' | 'female' | 'male')} options={[{ value: '', label: 'Any' }, { value: 'female', label: 'Mostly women' }, { value: 'male', label: 'Mostly men' }]} />
          <PillSelect label="Audience age" value={age} onChange={(e) => setAge(e.target.value)} options={[{ value: '', label: 'Any' }, ...AGES.map((a) => ({ value: a, label: a }))]} />
          <PillSelect label="Language" value={language} onChange={(e) => setLanguage(e.target.value)} options={[{ value: '', label: 'Any' }, ...languages.map((l) => ({ value: l.code, label: l.label }))]} />
          <div className="sm:col-span-2 lg:col-span-2">
            <p className="mb-2 text-label text-on-surface">Tier</p>
            <FilterChips ariaLabel="Tier" size="sm" options={TIERS.map((t) => ({ value: t, label: t }))} selected={tiers} onToggle={(v) => setTiers((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]))} />
          </div>
          <label className="flex items-center gap-3 text-label text-on-surface">
            <Switch checked={verified} onCheckedChange={setVerified} label="Verified only" /> Verified only
          </label>
        </GlassCard>
      ) : null}
      <SegmentedPills ariaLabel="Sort" size="sm" value={sort} onChange={(v) => setSort(v)} options={SORTS.map((s) => ({ value: s.value, label: s.label }))} />
      {search.isPending ? (
        <div className="flex justify-center py-10">
          <VelvetLoader size={48} label="Searching creators" />
        </div>
      ) : search.isError ? (
        <ErrorState error={search.error} onRetry={() => void search.refetch()} />
      ) : rows.length ? (
        <div className="stagger-in grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.map((c) => (
            <CreatorRow key={c.id} c={c} />
          ))}
        </div>
      ) : (
        <div className="card-solid rounded-card-xl">
          <EmptyState image="emptySearch" title="No creators match" description="Loosen a filter or two." />
        </div>
      )}
    </div>
  );
}
