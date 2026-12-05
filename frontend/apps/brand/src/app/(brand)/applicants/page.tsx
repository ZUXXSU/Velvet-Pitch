'use client';

import { useApplications, useBulkDecide, useCampaigns, type ApplicationDecision, type ApplicationStatus, type CreatorTier } from '@velvet/api-client';
import {
  CircleIconButton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterChips,
  GlassCard,
  PageHeader,
  Pagination,
  PillButton,
  PillInput,
  PillSelect,
  SkeletonCard,
  toast,
} from '@velvet/ui';
import { Check, Download, Search, Star, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { ApplicantCard } from '@/features/applicants/applicant-card';
import { useFlair } from '@velvet/api-client';
import { useApplicantMatchMap, useWhyMatch } from '@/features/discovery/match-chip';
import { DecisionActions } from '@/features/applicants/decision-actions';
import { ExportSheet, applicantExportFields } from '@/features/shared/export-sheet';
import { errorMessage } from '@/lib/errors';
import { applicationStatusOptions, tierOptions } from '@/lib/labels';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 12;
const statusValues = applicationStatusOptions.map((o) => o.value) as [ApplicationStatus, ...ApplicationStatus[]];
const tierValues = tierOptions.map((o) => o.value) as [CreatorTier, ...CreatorTier[]];

export default function ApplicantsPage() {
  const router = useRouter();
  const [status, setStatus] = useQueryState('status', parseAsStringLiteral(statusValues));
  const [tier, setTier] = useQueryState('tier', parseAsStringLiteral(tierValues));
  const [campaignId, setCampaignId] = useQueryState('campaignId', parseAsString);
  const [q, setQ] = useQueryState('q', parseAsString.withDefault(''));
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [search, setSearch] = useState(q);
  const [selected, setSelected] = useState<string[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [byMatch, setByMatch] = useState(false);
  const why = useWhyMatch();

  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== q) {
        void setQ(search || null);
        void setPage(null);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [search, q, setQ, setPage]);

  const query = useMemo(
    () => ({
      status: status ?? undefined,
      tier: tier ?? undefined,
      campaignId: campaignId ?? undefined,
      q: q || undefined,
      page,
      pageSize: PAGE_SIZE,
      sort: '-appliedAt',
    }),
    [status, tier, campaignId, q, page],
  );
  const apps = useApplications(query);
  const campaigns = useCampaigns({ pageSize: 100 });
  const bulk = useBulkDecide();

  const resetPage = () => {
    void setPage(null);
    setSelected([]);
  };

  const runBulk = (action: ApplicationDecision) =>
    bulk.mutate(
      { ids: selected, action },
      {
        onSuccess: (r) => {
          const failed = r.failed.length;
          toast.success(`${r.updated.length} application${r.updated.length === 1 ? '' : 's'} updated`, {
            description: failed ? `${failed} could not be updated (already decided or closed).` : undefined,
          });
          setSelected([]);
          setRejectOpen(false);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  const list = apps.data?.data ?? [];
  const flair = useFlair(list.map((a) => a.creator?.id));
  const matchMap = useApplicantMatchMap(list.map((a) => a.campaign.id));
  const total = apps.data?.meta.total ?? 0;
  const pageIds = list.map((a) => a.id);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));

  return (
    <div className="space-y-6">
      <PageHeader
        align="start"
        title="Applicants"
        subtitle="Every creator who applied across your campaigns."
        actions={<CircleIconButton label="Export applicants" icon={<Download />} onClick={() => setExportOpen(true)} />}
      />

      <GlassCard padding="md" className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_280px]">
          <PillInput
            aria-label="Search applicants"
            placeholder="Search by name, handle or city"
            leadingIcon={<Search />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            type="search"
          />
          <PillSelect
            aria-label="Campaign"
            value={campaignId ?? ''}
            onChange={(e) => {
              void setCampaignId(e.target.value || null);
              resetPage();
            }}
            options={[{ value: '', label: 'All campaigns' }, ...(campaigns.data?.data ?? []).map((c) => ({ value: c.id, label: c.title }))]}
          />
        </div>
        <FilterChips
          ariaLabel="Status"
          wrap={false}
          options={applicationStatusOptions}
          selected={status ? [status] : []}
          onToggle={(v) => {
            void setStatus(status === v ? null : v);
            resetPage();
          }}
        />
        <FilterChips
          ariaLabel="Tier"
          size="sm"
          options={tierOptions.map((t) => ({ value: t.value, label: `${t.label} · ${t.hint}` }))}
          selected={tier ? [tier] : []}
          onToggle={(v) => {
            void setTier(tier === v ? null : v);
            resetPage();
          }}
        />
      </GlassCard>

      {list.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <button
            type="button"
            className="text-label font-semibold text-on-surface hover:underline"
            onClick={() => setSelected(allSelected ? selected.filter((id) => !pageIds.includes(id)) : [...new Set([...selected, ...pageIds])])}
          >
            {allSelected ? 'Clear page selection' : 'Select all on page'}
          </button>
          <span className="flex items-center gap-3">
            <button type="button" aria-pressed={byMatch} onClick={() => setByMatch((v) => !v)} className="text-label font-semibold text-accent-text hover:underline">
              {byMatch ? 'Sorted by match' : 'Sort by match'}
            </button>
            <p className="text-caption text-on-surface-variant tabular">{total} applicants</p>
          </span>
        </div>
      ) : null}

      {apps.isPending ? (
        <div className="stagger-in grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <SkeletonCard key={i} lines={4} />
          ))}
        </div>
      ) : apps.isError ? (
        <GlassCard>
          <ErrorState error={apps.error} onRetry={() => void apps.refetch()} />
        </GlassCard>
      ) : list.length === 0 ? (
        <GlassCard>
          <EmptyState
            image="emptyApplicants"
            title={status || tier || campaignId || q ? 'No applicants match these filters' : 'No applicants yet'}
            description={status || tier || campaignId || q ? 'Try clearing a filter or searching for someone else.' : 'Creators who apply to your live campaigns appear here.'}
          />
        </GlassCard>
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(byMatch ? [...list].sort((x, y) => (matchMap[y.id]?.score ?? -1) - (matchMap[x.id]?.score ?? -1)) : list).map((a) => (
            <ApplicantCard
              match={matchMap[a.id]}
              flair={a.creator?.id ? flair.data?.[a.creator.id] : undefined}
              onMatch={matchMap[a.id] ? () => why.open(matchMap[a.id]!, a.creator?.name) : undefined}
              key={a.id}
              application={a}
              showCampaign
              selected={selected.includes(a.id)}
              onSelectedChange={(on) => setSelected((prev) => (on ? [...prev, a.id] : prev.filter((x) => x !== a.id)))}
              onOpen={() => router.push(routes.applicant(a.id))}
              actions={<DecisionActions application={a} size="sm" />}
            />
          ))}
        </div>
      )}

      {total > PAGE_SIZE ? (
        <GlassCard padding="sm" className="px-5">
          <Pagination
            page={page}
            totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
            total={total}
            pageSize={PAGE_SIZE}
            onPageChange={(p) => {
              void setPage(p);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </GlassCard>
      ) : null}

      {selected.length > 0 ? (
        <div className="fixed inset-x-0 bottom-28 z-30 flex justify-center px-4 lg:bottom-6 lg:pl-[124px]">
          <div className="flex w-full max-w-xl items-center gap-2 glass-ink depth-3 fade-up rounded-pill py-2 pl-5 pr-2">
            <span className="flex-1 text-label font-semibold">{selected.length} selected</span>
            <CircleIconButton label="Clear selection" icon={<X />} variant="ghost" size="md" className="!text-[var(--glass-on-ink)] hover:!bg-white/15" onClick={() => setSelected([])} />
            <PillButton size="sm" variant="danger" disabled={bulk.isPending} onClick={() => setRejectOpen(true)} trailingIcon={null}>
              Reject
            </PillButton>
            <PillButton size="sm" variant="secondary" disabled={bulk.isPending} onClick={() => runBulk('shortlist')} trailingIcon={<Star />}>
              Shortlist
            </PillButton>
            <PillButton size="sm" variant="accent" loading={bulk.isPending} onClick={() => runBulk('approve')} trailingIcon={<Check />}>
              Approve
            </PillButton>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={`Reject ${selected.length} application${selected.length === 1 ? '' : 's'}?`}
        description="Each creator is notified. This can’t be undone."
        confirmLabel="Reject all"
        destructive
        loading={bulk.isPending}
        onConfirm={() => runBulk('reject')}
      />

      <ExportSheet
        open={exportOpen}
        onOpenChange={setExportOpen}
        scope="brand_applicants"
        title="Export applicants"
        fields={applicantExportFields}
        filters={{ status: status ?? undefined, tier: tier ?? undefined, campaignId: campaignId ?? undefined, q: q || undefined }}
      />
      {why.sheet}
    </div>
  );
}
