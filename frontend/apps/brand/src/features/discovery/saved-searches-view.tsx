'use client';

import { useDeleteSavedSearch, useSavedSearchResults, useSavedSearches, useUpdateSavedSearch, type FeedItem, type SavedSearch } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, PillButton, Switch, VelvetLoader, formatRelative, toast } from '@velvet/ui';
import { Bell, ChevronLeft, Trash2 } from 'lucide-react';
import { parseAsString, useQueryState } from 'nuqs';
import { FeedCard } from '@/features/feed/feed-card';
import { routes } from '@/lib/routes';
import { errorMessage } from '@/lib/errors';
import { CreatorRow } from './creator-search-view';

function summary(s: SavedSearch): string {
  const parts = Object.entries(s.filters)
    .filter(([k]) => k !== 'sort')
    .map(([k, v]) => `${k}: ${String(v)}`);
  return parts.length ? parts.join(' · ') : 'All results';
}

function Results({ id, onBack }: { id: string; onBack: () => void }) {
  const q = useSavedSearchResults(id);
  return (
    <div className="space-y-4">
      <PillButton variant="ghost" size="sm" onClick={onBack}>
        <ChevronLeft className="size-4" /> All saved searches
      </PillButton>
      {q.isPending ? (
        <div className="flex justify-center py-10">
          <VelvetLoader size={48} label="Loading results" />
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data.data.length ? (
        <div className="card-solid rounded-card-xl">
          <EmptyState image="emptySearch" title="Nothing matches right now" description="We will alert you when something new appears." />
        </div>
      ) : q.data.kind === 'campaigns' ? (
        <div className="stagger-in mx-auto grid max-w-2xl gap-5">
          {(q.data.data as FeedItem[]).map((f) => (
            <FeedCard key={f.id} item={f} href={routes.creator.campaign(f.id)} />
          ))}
        </div>
      ) : (
        <div className="stagger-in grid gap-3 md:grid-cols-2">
          {q.data.data.map((c) => (
            <CreatorRow key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}

export function SavedSearchesView() {
  const [openId, setOpenId] = useQueryState('id', parseAsString.withDefault(''));
  const list = useSavedSearches();
  const update = useUpdateSavedSearch();
  const remove = useDeleteSavedSearch();
  const rows = list.data?.data ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader align="start" title="Saved searches" subtitle="Get alerted the moment something new matches." />
      {openId ? (
        <Results id={openId} onBack={() => void setOpenId(null)} />
      ) : list.isPending ? (
        <div className="flex justify-center py-10">
          <VelvetLoader size={48} label="Loading saved searches" />
        </div>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : !rows.length ? (
        <div className="card-solid rounded-card-xl">
          <EmptyState image="emptySearch" title="No saved searches yet" description="Save any search or filter set to get alerts for new matches." />
        </div>
      ) : (
        <ul className="stagger-in space-y-3">
          {rows.map((s) => (
            <li key={s.id}>
              <GlassCard radius="xl" padding="md" className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => void setOpenId(s.id)} className="min-w-0 flex-1 basis-48 text-start">
                  <span className="flex items-center gap-2 text-label font-semibold text-on-surface">
                    <span className="truncate">{s.name}</span>
                    {s.newCount ? <span className="pop-in shrink-0 rounded-pill bg-live px-2 py-0.5 text-caption font-semibold text-white">{s.newCount} new</span> : null}
                  </span>
                  <span className="block truncate text-caption text-on-surface-variant">{summary(s)}</span>
                  <span className="block text-caption text-on-surface-variant">{s.lastNotifiedAt ? `Last alert ${formatRelative(s.lastNotifiedAt)}` : `Saved ${formatRelative(s.createdAt)}`}</span>
                </button>
                <span className="flex items-center gap-2 text-caption text-on-surface-variant">
                  <Bell className="size-4" aria-hidden />
                  <Switch checked={s.alerts} label={`Alerts for ${s.name}`} onCheckedChange={(alerts) => update.mutate({ id: s.id, alerts }, { onError: (e) => toast.error(errorMessage(e)) })} />
                </span>
                <PillButton
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${s.name}`}
                  onClick={() => remove.mutate(s.id, { onSuccess: () => toast.success('Saved search removed'), onError: (e) => toast.error(errorMessage(e)) })}
                >
                  <Trash2 className="size-4" />
                </PillButton>
              </GlassCard>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
