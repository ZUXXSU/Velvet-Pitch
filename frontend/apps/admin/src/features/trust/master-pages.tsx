'use client';

import { adminTrustApi, useAdminPages, useAdminTrustMutation, useLookups, type AdminPageInput, type BrandPageAdmin } from '@velvet/api-client';
import {
  PageAvatar,
  Banner,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  Pagination,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SegmentedPills,
  Sheet,
  SkeletonList,
  StatusChip,
  Switch,
  circleIconButtonClass,
  formatCount,
  toast,
} from '@velvet/ui';
import { BadgeCheck, Pencil, Plus, Search } from 'lucide-react';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/errors';

const PAGE_SIZE = 20;
const kinds = ['all', 'master', 'branch', 'independent'] as const;
const statuses = ['all', 'active', 'suspended', 'terminated'] as const;

export function PageEditor({ page, open, onOpenChange }: { page: BrandPageAdmin | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const lookups = useLookups();
  const [v, setV] = useState({ name: '', slug: '', categoryKey: '', bio: '', website: '' });
  const [error, setError] = useState<string | null>(null);
  const create = useAdminTrustMutation((b: AdminPageInput) => adminTrustApi.createMaster(b));
  const update = useAdminTrustMutation(({ id, b }: { id: string; b: Partial<AdminPageInput> }) => adminTrustApi.updatePage(id, b));

  useEffect(() => {
    if (open) {
      setError(null);
      setV({ name: page?.name ?? '', slug: page?.slug ?? '', categoryKey: page?.categoryKey ?? '', bio: page?.bio ?? '', website: page?.website ?? '' });
    }
  }, [open, page]);

  const save = () => {
    if (v.name.trim().length < 2) return setError('Name needs at least 2 characters');
    if (!page && !v.categoryKey) return setError('Pick a category');
    const body = { name: v.name.trim(), slug: v.slug.trim() || undefined, categoryKey: v.categoryKey, bio: v.bio.trim() || undefined, website: v.website.trim() || undefined };
    const opts = {
      onSuccess: () => {
        toast.success(page ? 'Page updated' : 'Master page created');
        onOpenChange(false);
      },
      onError: (e: unknown) => setError(errorMessage(e)),
    };
    if (page) update.mutate({ id: page.id, b: body }, opts);
    else create.mutate(body, opts);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={page ? `Edit ${page.name}` : 'New master page'}
      description={page ? undefined : 'Master names are reserved: no brand can create a page with the same name.'}
      footer={
        <PillButton fullWidth loading={create.isPending || update.isPending} onClick={save}>
          {page ? 'Save' : 'Create master'}
        </PillButton>
      }
    >
      <div className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <PillInput label="Name" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <PillInput label="Handle" prefix="@" value={v.slug} onChange={(e) => setV({ ...v, slug: e.target.value.toLowerCase() })} />
        {!page ? (
          <PillSelect
            label="Category"
            required
            placeholder="Choose"
            value={v.categoryKey}
            onChange={(e) => setV({ ...v, categoryKey: e.target.value })}
            options={(lookups.data?.categories ?? []).map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))}
          />
        ) : null}
        <PillTextarea label="Bio" rows={3} value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} />
        <PillInput label="Website" type="url" value={v.website} onChange={(e) => setV({ ...v, website: e.target.value })} />
      </div>
    </Sheet>
  );
}

export function MasterPages() {
  const [s, set] = useQueryStates(
    { kind: parseAsStringLiteral(kinds).withDefault('master'), status: parseAsStringLiteral(statuses).withDefault('all'), q: parseAsString.withDefault(''), page: parseAsInteger.withDefault(1) },
    { history: 'replace' },
  );
  const q = useAdminPages({ kind: s.kind === 'all' ? undefined : s.kind, status: s.status === 'all' ? undefined : s.status, q: s.q || undefined, page: s.page, pageSize: PAGE_SIZE });
  const verify = useAdminTrustMutation(({ id, verified }: { id: string; verified: boolean }) => adminTrustApi.updatePage(id, { verified }));
  const [editing, setEditing] = useState<BrandPageAdmin | null>(null);
  const [open, setOpen] = useState(false);
  const items = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Pages"
        subtitle="Master pages are admin-owned and reserve their names. Branches roll up under them."
        actions={
          <button type="button" aria-label="New master page" className={circleIconButtonClass('ink', 'lg')} onClick={() => (setEditing(null), setOpen(true))}>
            <Plus />
          </button>
        }
      />
      <div className="fade-up flex flex-wrap items-end gap-3">
        <SegmentedPills ariaLabel="Page kind" value={s.kind} onChange={(v) => void set({ kind: v, page: null })} options={kinds.map((k) => ({ value: k, label: k === 'all' ? 'All' : k[0]!.toUpperCase() + k.slice(1) }))} />
        <SegmentedPills ariaLabel="Page status" size="sm" value={s.status} onChange={(v) => void set({ status: v, page: null })} options={statuses.map((k) => ({ value: k, label: k === 'all' ? 'Any status' : k[0]!.toUpperCase() + k.slice(1) }))} />
        <PillInput aria-label="Search pages" type="search" placeholder="Search pages" leadingIcon={<Search />} containerClassName="md:w-72" defaultValue={s.q} onChange={(e) => void set({ q: e.target.value || null, page: null })} />
      </div>
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={5} />
      ) : items.length ? (
        <div className="space-y-3">
          <ul className="stagger-in grid grid-cols-1 gap-3 md:grid-cols-2">
            {items.map((p) => (
              <li key={p.id} className="min-w-0">
                <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                  <PageAvatar page={p} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1 text-label font-semibold text-on-surface">
                      <span className="min-w-0 truncate">{p.name}</span>
                      {p.verified ? <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-accent" /> : null}
                    </p>
                    <p className="truncate text-caption text-on-surface-variant">
                      {p.kind ?? 'independent'} · @{p.slug} · {formatCount(p.followersCount)} followers{p.branchesCount ? ` · ${p.branchesCount} branches` : ''}
                      {p.reportsOpen ? ` · ${p.reportsOpen} open reports` : ''}
                    </p>
                  </div>
                  </div>
                  <div className="flex shrink-0 items-center justify-end gap-3">
                  {p.status !== 'active' ? <StatusChip status="rejected" label={p.status} /> : null}
                  <Switch
                    label={`Verified ${p.name}`}
                    checked={p.verified}
                    disabled={verify.isPending && verify.variables?.id === p.id}
                    onCheckedChange={(c) => verify.mutate({ id: p.id, verified: c }, { onSuccess: () => toast.success(c ? 'Verified ✦' : 'Verification removed'), onError: (e) => toast.error(errorMessage(e)) })}
                  />
                  <button type="button" aria-label={`Edit ${p.name}`} className={circleIconButtonClass('muted', 'md')} onClick={() => (setEditing(p), setOpen(true))}>
                    <Pencil />
                  </button>
                  </div>
                </GlassCard>
              </li>
            ))}
          </ul>
          <Pagination page={s.page} pageSize={PAGE_SIZE} total={total} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} onPageChange={(p) => void set({ page: p })} />
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptySearch" title="No pages" description="Create a master page to reserve a brand name." />
        </GlassCard>
      )}
      <PageEditor page={editing} open={open} onOpenChange={setOpen} />
    </div>
  );
}
