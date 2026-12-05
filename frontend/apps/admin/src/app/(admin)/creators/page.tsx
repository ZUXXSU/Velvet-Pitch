'use client';

import { useAdminCreators, useLookups, type AdminCreatorQuery, type CreatorAdmin } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  CircleIconButton,
  DataTable,
  EmptyState,
  ErrorState,
  FilterChips,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  Sheet,
  StatusChip,
  SwitchRow,
  TrustBadge,
  formatCount,
  formatPaise,
  formatPercent,
  rupeesToPaise,
  paiseToRupees,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { Bookmark, BookmarkPlus, Download, Search, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsFloat,
  parseAsInteger,
  parseAsString,
  useQueryStates,
} from 'nuqs';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { ExportSheet, creatorExportFields } from '@/features/shared/export-sheet';
import { cityTierOptions, kycStatusOptions, labelFor, tierOptions } from '@/lib/labels';
import { P } from '@/lib/permissions';
import { readPresets, writePresets, type FilterPreset } from '@/lib/presets';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 25;

const parsers = {
  q: parseAsString.withDefault(''),
  tier: parseAsArrayOf(parseAsString).withDefault([]),
  language: parseAsArrayOf(parseAsString).withDefault([]),
  state: parseAsString,
  city: parseAsString,
  cityTier: parseAsArrayOf(parseAsString).withDefault([]),
  category: parseAsArrayOf(parseAsString).withDefault([]),
  minEngagement: parseAsFloat,
  maxEngagement: parseAsFloat,
  minAvgViews: parseAsInteger,
  maxAvgViews: parseAsInteger,
  rateMin: parseAsInteger,
  rateMax: parseAsInteger,
  minTrust: parseAsInteger,
  premium: parseAsBoolean,
  kycStatus: parseAsString,
  page: parseAsInteger.withDefault(1),
  sort: parseAsString.withDefault('-trustScore'),
};

type Filters = {
  q: string;
  tier: string[];
  language: string[];
  state: string | null;
  city: string | null;
  cityTier: string[];
  category: string[];
  minEngagement: number | null;
  maxEngagement: number | null;
  minAvgViews: number | null;
  maxAvgViews: number | null;
  rateMin: number | null;
  rateMax: number | null;
  minTrust: number | null;
  premium: boolean | null;
  kycStatus: string | null;
};

const emptyFilters: Filters = {
  q: '',
  tier: [],
  language: [],
  state: null,
  city: null,
  cityTier: [],
  category: [],
  minEngagement: null,
  maxEngagement: null,
  minAvgViews: null,
  maxAvgViews: null,
  rateMin: null,
  rateMax: null,
  minTrust: null,
  premium: null,
  kycStatus: null,
};

function numOrNull(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function countActive(f: Filters): number {
  return (Object.keys(emptyFilters) as (keyof Filters)[]).filter((k) => {
    if (k === 'q') return false;
    const v = f[k];
    return Array.isArray(v) ? v.length > 0 : v !== null && v !== '';
  }).length;
}

function CreatorsView() {
  const router = useRouter();
  const sp = useSearchParams();
  const can = useCan();
  const lookups = useLookups();
  const [state, setState] = useQueryStates(parsers, { history: 'replace' });
  const [search, setSearch] = useState(state.q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [presets, setPresets] = useState<FilterPreset[]>([]);
  const [presetName, setPresetName] = useState('');
  const [presetOpen, setPresetOpen] = useState(false);

  useEffect(() => setPresets(readPresets()), []);

  useEffect(() => {
    setSearch(state.q);
  }, [state.q]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== state.q) void setState({ q: search || null, page: null });
    }, 350);
    return () => clearTimeout(t);
  }, [search, state.q, setState]);

  const query = useMemo<AdminCreatorQuery>(
    () => ({
      q: state.q || undefined,
      tier: state.tier.length ? state.tier : undefined,
      language: state.language.length ? state.language : undefined,
      state: state.state ?? undefined,
      city: state.city ?? undefined,
      cityTier: state.cityTier.length ? state.cityTier : undefined,
      category: state.category.length ? state.category : undefined,
      minEngagement: state.minEngagement ?? undefined,
      maxEngagement: state.maxEngagement ?? undefined,
      minAvgViews: state.minAvgViews ?? undefined,
      maxAvgViews: state.maxAvgViews ?? undefined,
      rateMin: state.rateMin ?? undefined,
      rateMax: state.rateMax ?? undefined,
      minTrust: state.minTrust ?? undefined,
      premium: state.premium ?? undefined,
      kycStatus: state.kycStatus ?? undefined,
      page: state.page,
      pageSize: PAGE_SIZE,
      sort: state.sort,
    }),
    [state],
  );

  const creators = useAdminCreators(query);
  const rows = creators.data?.data ?? [];
  const total = creators.data?.meta.total ?? 0;
  const filters: Filters = { ...emptyFilters, ...state };
  const active = countActive(filters);

  const apply = (patch: Partial<Filters>) => {
    setSelected([]);
    void setState({ ...patch, page: null });
  };

  const clearAll = () => {
    setSelected([]);
    setSearch('');
    void setState(Object.fromEntries(Object.keys(parsers).map((k) => [k, null])) as Parameters<typeof setState>[0]);
  };

  const savePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    const params = new URLSearchParams(sp.toString());
    params.delete('page');
    const next = [{ id: `${Date.now()}`, name, query: params.toString(), createdAt: Date.now() }, ...presets.filter((p) => p.name !== name)];
    setPresets(next);
    writePresets(next);
    setPresetName('');
    setPresetOpen(false);
    toast.success(`Saved “${name}”`);
  };

  const removePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    writePresets(next);
  };

  const categories = lookups.data?.categories ?? [];
  const languages = lookups.data?.languages ?? [];
  const cities = lookups.data?.cities ?? [];
  const states = [...new Set(cities.map((c) => c.state))].sort();
  const cityOptions = cities.filter((c) => !state.state || c.state === state.state).map((c) => ({ value: c.name, label: c.name }));

  const columns: DataTableColumn<CreatorAdmin>[] = [
    {
      id: 'creator',
      header: 'Creator',
      sortable: true,
      sortKey: 'name',
      cell: (c) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={c.avatarUrl} name={c.name} size={40} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-label text-on-surface">
              {c.name}
              {c.premium ? <Sparkles className="size-3.5 shrink-0 text-warning" aria-label="Premium" /> : null}
            </p>
            <p className="truncate text-caption text-on-surface-variant">@{c.handle.replace(/^@/, '')}</p>
          </div>
        </div>
      ),
    },
    { id: 'category', header: 'Category', hideOnMobile: true, cell: (c) => <span className="capitalize">{c.category}</span> },
    { id: 'tier', header: 'Tier', sortable: true, sortKey: 'tier', cell: (c) => labelFor(tierOptions, c.tier) },
    { id: 'city', header: 'City', hideOnMobile: true, cell: (c) => <span className="truncate">{[c.city, c.state].filter(Boolean).join(', ') || '—'}</span> },
    { id: 'followers', header: 'Followers', align: 'right', sortable: true, sortKey: 'followers', cell: (c) => <span className="tabular">{formatCount(c.followers)}</span> },
    { id: 'er', header: 'ER', align: 'right', sortable: true, sortKey: 'engagementRate', cell: (c) => <span className="tabular">{formatPercent(c.engagementRate)}</span> },
    { id: 'views', header: 'Avg views', align: 'right', sortable: true, sortKey: 'avgViews', hideOnMobile: true, cell: (c) => <span className="tabular">{formatCount(c.avgViews)}</span> },
    { id: 'rate', header: 'Rate', align: 'right', sortable: true, sortKey: 'ratePaise', hideOnMobile: true, cell: (c) => <span className="tabular">{c.ratePaise ? formatPaise(c.ratePaise) : '—'}</span> },
    { id: 'trust', header: 'Trust', sortable: true, sortKey: 'trustScore', cell: (c) => <TrustBadge score={c.trustScore} band={c.trustBand} showLabel={false} /> },
    { id: 'kyc', header: 'KYC', hideOnMobile: true, cell: (c) => <StatusChip status={c.kycStatus} label={labelFor(kycStatusOptions, c.kycStatus)} size="sm" /> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Creators"
        subtitle={creators.data ? `${formatCount(total)} creators match` : 'Search the full creator database'}
        actions={
          can(P.creatorExport) ? (
            <PillButton size="md" variant="secondary" trailingIcon={<Download />} onClick={() => setExportOpen(true)}>
              Export
            </PillButton>
          ) : null
        }
      />

      <GlassCard padding="md" className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <PillInput
            aria-label="Search creators"
            containerClassName="flex-1"
            leadingIcon={<Search />}
            placeholder="Name, handle or bio"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            trailing={search ? <CircleIconButton label="Clear search" icon={<X />} size="sm" variant="ghost" onClick={() => setSearch('')} /> : undefined}
          />
          <div className="flex gap-2">
            <PillButton variant="secondary" size="lg" trailingIcon={<SlidersHorizontal />} onClick={() => setFiltersOpen(true)}>
              Filters{active ? ` · ${active}` : ''}
            </PillButton>
            <ActionMenu
              label="Saved presets"
              icon={<Bookmark />}
              items={[
                { key: 'save', label: 'Save current filters…', icon: <BookmarkPlus />, onSelect: () => setPresetOpen(true) },
                ...presets.map((p) => ({
                  key: p.id,
                  label: p.name,
                  icon: <Bookmark />,
                  onSelect: () => router.replace(`${routes.creators}${p.query ? `?${p.query}` : ''}`),
                })),
                ...(presets.length
                  ? [{ key: 'manage', label: 'Manage presets…', icon: <Trash2 />, onSelect: () => setPresetOpen(true) }]
                  : []),
              ]}
            />
          </div>
        </div>
        <FilterChips
          size="sm"
          ariaLabel="Tier"
          options={tierOptions.map((t) => ({ value: t.value as string, label: `${t.label} · ${t.hint}` }))}
          selected={state.tier}
          onToggle={(v) => apply({ tier: state.tier.includes(v) ? state.tier.filter((x) => x !== v) : [...state.tier, v] })}
          onAdd={() => setFiltersOpen(true)}
          addLabel="More filters"
        />
        {active ? (
          <div className="flex flex-wrap items-center gap-2 text-caption text-on-surface-variant">
            <span>{active} filter{active === 1 ? '' : 's'} applied</span>
            <button type="button" className="font-semibold text-accent-text hover:underline" onClick={clearAll}>
              Clear all
            </button>
          </div>
        ) : null}
      </GlassCard>

      {creators.isError && !creators.data ? (
        <GlassCard>
          <ErrorState error={creators.error} onRetry={() => void creators.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          getRowId={(c) => c.id}
          loading={creators.isPending}
          sort={state.sort}
          onSortChange={(s) => void setState({ sort: s, page: null })}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={total}
          onPageChange={(p) => void setState({ page: p })}
          selectable={can(P.creatorExport)}
          selectedIds={selected}
          onSelectedIdsChange={setSelected}
          onRowClick={(c) => router.push(routes.creator(c.id))}
          bulkActions={(ids) => (
            <PillButton size="sm" variant="ink" trailingIcon={null} onClick={() => setExportOpen(true)}>
              Export {ids.length} selected
            </PillButton>
          )}
          emptyState={
            <EmptyState
              image="emptySearch"
              title="No creators match"
              description="Try widening the engagement or views range, or clear filters."
              action={active ? <PillButton size="md" onClick={clearAll}>Clear filters</PillButton> : undefined}
            />
          }
          caption="Creators"
        />
      )}

      <Sheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filters"
        description="All filters are applied server-side and kept in the URL."
        size="lg"
        footer={
          <div className="flex w-full gap-2">
            <PillButton variant="secondary" size="md" className="flex-1" onClick={clearAll}>
              Reset
            </PillButton>
            <PillButton size="md" className="flex-1" onClick={() => setFiltersOpen(false)}>
              Show {formatCount(total)} results
            </PillButton>
          </div>
        }
      >
        <div className="space-y-6">
          <FilterSection title="Tier">
            <FilterChips
              size="sm"
              options={tierOptions.map((t) => ({ value: t.value as string, label: t.label }))}
              selected={state.tier}
              onToggle={(v) => apply({ tier: state.tier.includes(v) ? state.tier.filter((x) => x !== v) : [...state.tier, v] })}
            />
          </FilterSection>
          <FilterSection title="Category">
            <FilterChips
              size="sm"
              options={categories.map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))}
              selected={state.category}
              onToggle={(v) => apply({ category: state.category.includes(v) ? state.category.filter((x) => x !== v) : [...state.category, v] })}
            />
          </FilterSection>
          <FilterSection title="Language">
            <FilterChips
              size="sm"
              options={languages.map((l) => ({ value: l.code, label: l.label }))}
              selected={state.language}
              onToggle={(v) => apply({ language: state.language.includes(v) ? state.language.filter((x) => x !== v) : [...state.language, v] })}
            />
          </FilterSection>
          <FilterSection title="Location">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <PillSelect
                label="State"
                placeholder="Any state"
                options={states.map((s) => ({ value: s, label: s }))}
                value={state.state ?? ''}
                onChange={(e) => apply({ state: e.target.value || null, city: null })}
              />
              <PillSelect
                label="City"
                placeholder="Any city"
                options={cityOptions}
                value={state.city ?? ''}
                onChange={(e) => apply({ city: e.target.value || null })}
              />
            </div>
            <div className="mt-3">
              <FilterChips
                size="sm"
                ariaLabel="City tier"
                options={cityTierOptions}
                selected={state.cityTier}
                onToggle={(v) => apply({ cityTier: state.cityTier.includes(v) ? state.cityTier.filter((x) => x !== v) : [...state.cityTier, v] })}
              />
            </div>
          </FilterSection>
          <FilterSection title="Performance">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <RangeInput label="Engagement min %" value={state.minEngagement} step="0.1" onCommit={(v) => apply({ minEngagement: v })} />
              <RangeInput label="Engagement max %" value={state.maxEngagement} step="0.1" onCommit={(v) => apply({ maxEngagement: v })} />
              <RangeInput label="Avg views min" value={state.minAvgViews} onCommit={(v) => apply({ minAvgViews: v === null ? null : Math.round(v) })} />
              <RangeInput label="Avg views max" value={state.maxAvgViews} onCommit={(v) => apply({ maxAvgViews: v === null ? null : Math.round(v) })} />
              <RangeInput
                label="Rate min (₹)"
                value={state.rateMin === null ? null : paiseToRupees(state.rateMin)}
                onCommit={(v) => apply({ rateMin: v === null ? null : rupeesToPaise(v) })}
              />
              <RangeInput
                label="Rate max (₹)"
                value={state.rateMax === null ? null : paiseToRupees(state.rateMax)}
                onCommit={(v) => apply({ rateMax: v === null ? null : rupeesToPaise(v) })}
              />
              <RangeInput label="Minimum trust score" value={state.minTrust} onCommit={(v) => apply({ minTrust: v === null ? null : Math.min(100, Math.max(0, Math.round(v))) })} />
              <PillSelect
                label="KYC status"
                placeholder="Any KYC status"
                options={kycStatusOptions}
                value={state.kycStatus ?? ''}
                onChange={(e) => apply({ kycStatus: e.target.value || null })}
              />
            </div>
          </FilterSection>
          <SwitchRow
            title="Premium creators only"
            description="Creators flagged premium by the onboarding team"
            checked={state.premium === true}
            onCheckedChange={(v) => apply({ premium: v ? true : null })}
          />
        </div>
      </Sheet>

      <Sheet
        open={presetOpen}
        onOpenChange={setPresetOpen}
        title="Saved filter presets"
        description="Presets are stored in this browser only."
        footer={
          <PillButton fullWidth disabled={!presetName.trim()} onClick={savePreset} trailingIcon={<BookmarkPlus />}>
            Save current filters
          </PillButton>
        }
      >
        <div className="space-y-4">
          <PillInput label="Preset name" placeholder="e.g. Mumbai beauty micro, ER > 4%" value={presetName} onChange={(e) => setPresetName(e.target.value)} maxLength={60} />
          {presets.length ? (
            <ul className="divide-y divide-outline/60">
              {presets.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      setPresetOpen(false);
                      router.replace(`${routes.creators}${p.query ? `?${p.query}` : ''}`);
                    }}
                  >
                    <p className="truncate text-label text-on-surface">{p.name}</p>
                    <p className="truncate text-caption text-on-surface-variant">{decodeURIComponent(p.query) || 'No filters'}</p>
                  </button>
                  <CircleIconButton label={`Delete ${p.name}`} icon={<Trash2 />} size="sm" variant="danger" onClick={() => removePreset(p.id)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-caption text-on-surface-variant">No presets yet.</p>
          )}
        </div>
      </Sheet>

      <ExportSheet
        open={exportOpen}
        onOpenChange={setExportOpen}
        scope="admin_creators"
        title="Export creators"
        fields={creatorExportFields}
        filters={query as unknown as Record<string, unknown>}
        selectedIds={selected}
      />
    </div>
  );
}

function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 px-1 text-label text-on-surface">{title}</h3>
      {children}
    </section>
  );
}

function RangeInput({ label, value, onCommit, step = '1' }: { label: string; value: number | null; onCommit: (v: number | null) => void; step?: string }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  useEffect(() => setText(value === null ? '' : String(value)), [value]);
  const commit = () => {
    const n = numOrNull(text);
    if (n !== value) onCommit(n);
  };
  return (
    <PillInput
      label={label}
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}

export default function CreatorsPage() {
  return (
    <RequirePermission permission={P.creatorRead}>
      <CreatorsView />
    </RequirePermission>
  );
}
