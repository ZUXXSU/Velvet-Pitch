'use client';

import { useCampaignTemplates, useTemplateMutations, type CampaignTemplate } from '@velvet/api-client';
import { ConfirmDialog, EmptyState, ErrorState, GlassCard, PageHeader, PillButton, SegmentedPills, SkeletonGrid, StatusChip, formatPaise, toast } from '@velvet/ui';
import { Sparkles, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const scopes = ['starter', 'mine'] as const;

function TemplateCard({ t, onUse, onDelete, busy }: { t: CampaignTemplate; onUse: () => void; onDelete?: () => void; busy: boolean }) {
  const b = t.brief;
  return (
    <GlassCard interactive className="flex h-full flex-col gap-3 transition-transform hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-title text-on-surface">{t.name}</h3>
          <p className="line-clamp-2 text-body-sm text-on-surface-variant">{t.description || b.title}</p>
        </div>
        {t.categoryKey ? <StatusChip status="info" label={t.categoryKey} /> : null}
      </div>
      <ul className="flex flex-wrap gap-2 text-caption text-on-surface-variant">
        <li className="rounded-full bg-surface-container px-3 py-1">{b.type === 'paid' ? formatPaise(b.budgetPaise, { decimals: false }) : 'Barter'}</li>
        <li className="rounded-full bg-surface-container px-3 py-1">{b.contentType}</li>
        <li className="rounded-full bg-surface-container px-3 py-1">{b.slots} slots</li>
        <li className="rounded-full bg-surface-container px-3 py-1">{b.deliverables.length} deliverables</li>
      </ul>
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="text-caption text-on-surface-variant">Used {t.usageCount}×</span>
        <div className="flex gap-2">
          {onDelete ? (
            <PillButton size="sm" variant="ghost" aria-label="Delete template" onClick={onDelete} leadingIcon={<Trash2 />}>
              Delete
            </PillButton>
          ) : null}
          <PillButton size="sm" onClick={onUse} loading={busy}>
            Use template
          </PillButton>
        </div>
      </div>
    </GlassCard>
  );
}

export function TemplatesGallery() {
  const router = useRouter();
  const [scope, setScope] = useQueryState('scope', parseAsStringLiteral(scopes).withDefault('starter'));
  const [category, setCategory] = useQueryState('category', parseAsString);
  const q = useCampaignTemplates(scope, category ?? undefined);
  const m = useTemplateMutations();
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CampaignTemplate | null>(null);
  const cats = q.data?.categories ?? [];

  const use = async (t: CampaignTemplate) => {
    setBusy(t.id);
    try {
      const r = await m.use.mutateAsync({ id: t.id });
      toast.success('Draft created from template');
      router.push(routes.campaign(r.campaignId));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader backHref={routes.campaigns} align="start" title="Campaign templates" subtitle="Start from a curated starter or one of your saved playbooks." />
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SegmentedPills ariaLabel="Template source" value={scope} onChange={(v) => void setScope(v)} options={[{ value: 'starter', label: 'Starter gallery', icon: <Sparkles /> }, { value: 'mine', label: 'Saved by you' }]} />
        {scope === 'starter' && cats.length ? (
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Category">
            {[null, ...cats].map((c) => (
              <button key={c ?? 'all'} type="button" onClick={() => void setCategory(c)} className={`press shrink-0 rounded-full px-3 py-1.5 text-label capitalize transition-colors ${category === c ? 'bg-on-surface text-surface' : 'glass text-on-surface'}`}>
                {c ?? 'All'}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {q.isPending ? (
        <SkeletonGrid />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data.items.length ? (
        <EmptyState image="emptyCampaigns" title={scope === 'mine' ? 'No saved templates yet' : 'No starters in this category'} description={scope === 'mine' ? 'Open any campaign and choose “Save as template”.' : 'Try another category.'} />
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((t) => (
            <TemplateCard key={t.id} t={t} busy={busy === t.id} onUse={() => void use(t)} onDelete={t.starter ? undefined : () => setDeleting(t)} />
          ))}
        </div>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete template?"
        description="Campaigns created from it are not affected."
        destructive
        confirmLabel="Delete"
        loading={m.remove.isPending}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await m.remove.mutateAsync(deleting.id);
            setDeleting(null);
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
    </div>
  );
}
