'use client';

import { useAdminFestive, useDeleteFestive, useSaveFestive, type FestiveCampaign, type FestiveInput } from '@velvet/api-client';
import { ConfirmDialog, EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, PillSelect, Sheet, SkeletonList, StatusChip, Switch, formatDate, toast } from '@velvet/ui';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const toLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const blank = (): FestiveInput => {
  const now = Date.now();
  return {
    key: '',
    name: '',
    theme: 'diwali',
    audience: 'all',
    startsAt: new Date(now).toISOString(),
    endsAt: new Date(now + 7 * 86_400_000).toISOString(),
    banner: { title: '', body: '', imageUrl: '', ctaLabel: '', ctaLink: '' },
    accent: '#F59E0B',
    accentSecondary: '#DB2777',
    emoji: '🪔',
    offerKey: '',
    priority: 0,
    active: true,
  };
};

function statusOf(c: FestiveCampaign): string {
  const now = Date.now();
  if (!c.active) return 'paused';
  if (new Date(c.endsAt).getTime() < now) return 'ended';
  if (new Date(c.startsAt).getTime() > now) return 'scheduled';
  return 'active';
}

function Editor({ initial, id, onDone }: { initial: FestiveInput; id?: string; onDone: () => void }) {
  const [v, setV] = useState<FestiveInput>(initial);
  const save = useSaveFestive();
  const b = (k: keyof FestiveInput['banner'], val: string) => setV({ ...v, banner: { ...v.banner, [k]: val } });
  const submit = () => {
    const body: FestiveInput = {
      ...v,
      offerKey: v.offerKey || null,
      emoji: v.emoji || null,
      banner: { title: v.banner.title, body: v.banner.body, imageUrl: v.banner.imageUrl || null, ctaLabel: v.banner.ctaLabel || null, ctaLink: v.banner.ctaLink || null },
    };
    save.mutate({ id, body }, { onSuccess: () => (toast.success('Festive campaign saved ✦'), onDone()), onError: (e) => toast.error(errorMessage(e)) });
  };
  return (
    <div className="space-y-4">
      <div className="rounded-card-xl p-4 text-white" style={{ backgroundImage: `linear-gradient(135deg, ${v.accent}, ${v.accentSecondary})` }}>
        <p className="font-display text-h3">
          {v.emoji} {v.banner.title || 'Banner title'}
        </p>
        <p className="text-body opacity-90">{v.banner.body || 'Banner body'}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <PillInput label="Key" value={v.key} disabled={!!id} onChange={(e) => setV({ ...v, key: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') })} />
        <PillInput label="Name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <PillSelect
          label="Theme"
          value={v.theme}
          onChange={(e) => setV({ ...v, theme: e.target.value as FestiveInput['theme'] })}
          options={[
            { value: 'diwali', label: 'Diwali' },
            { value: 'holi', label: 'Holi' },
            { value: 'eoss', label: 'End of season sale' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
        <PillSelect
          label="Audience"
          value={v.audience}
          onChange={(e) => setV({ ...v, audience: e.target.value as FestiveInput['audience'] })}
          options={[
            { value: 'all', label: 'Everyone' },
            { value: 'creator', label: 'Creators' },
            { value: 'brand', label: 'Brands' },
          ]}
        />
        <PillInput label="Starts" type="datetime-local" value={toLocal(v.startsAt)} onChange={(e) => e.target.value && setV({ ...v, startsAt: new Date(e.target.value).toISOString() })} />
        <PillInput label="Ends" type="datetime-local" value={toLocal(v.endsAt)} onChange={(e) => e.target.value && setV({ ...v, endsAt: new Date(e.target.value).toISOString() })} />
        <PillInput label="Banner title" value={v.banner.title} onChange={(e) => b('title', e.target.value)} />
        <PillInput label="Banner body" value={v.banner.body} onChange={(e) => b('body', e.target.value)} />
        <PillInput label="Image URL" value={v.banner.imageUrl ?? ''} onChange={(e) => b('imageUrl', e.target.value)} />
        <PillInput label="CTA label" value={v.banner.ctaLabel ?? ''} onChange={(e) => b('ctaLabel', e.target.value)} />
        <PillInput label="CTA link" value={v.banner.ctaLink ?? ''} onChange={(e) => b('ctaLink', e.target.value)} />
        <PillInput label="Linked offer key" value={v.offerKey ?? ''} onChange={(e) => setV({ ...v, offerKey: e.target.value })} />
        <PillInput label="Accent" type="color" value={v.accent} onChange={(e) => setV({ ...v, accent: e.target.value.toUpperCase() })} />
        <PillInput label="Accent secondary" type="color" value={v.accentSecondary} onChange={(e) => setV({ ...v, accentSecondary: e.target.value.toUpperCase() })} />
        <PillInput label="Emoji" value={v.emoji ?? ''} onChange={(e) => setV({ ...v, emoji: e.target.value })} />
        <PillInput label="Priority" inputMode="numeric" value={String(v.priority)} onChange={(e) => setV({ ...v, priority: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Switch label="Active" checked={v.active} onCheckedChange={(c) => setV({ ...v, active: c })} />
        <PillButton size="sm" loading={save.isPending} disabled={!v.key || !v.name || !v.banner.title} onClick={submit}>
          Save campaign
        </PillButton>
      </div>
    </div>
  );
}

export function FestiveAdmin() {
  const q = useAdminFestive();
  const del = useDeleteFestive();
  const [editing, setEditing] = useState<{ id?: string; initial: FestiveInput } | null>(null);
  const [removing, setRemoving] = useState<FestiveCampaign | null>(null);
  const list = q.data?.data ?? [];
  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Festive campaigns"
        subtitle="Schedule Diwali, Holi and sale themes with banners, accents and a linked offer."
        actions={
          <PillButton size="sm" leadingIcon={<Plus />} trailingIcon={null} onClick={() => setEditing({ initial: blank() })}>
            New campaign
          </PillButton>
        }
      />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={3} />
      ) : list.length ? (
        <div className="stagger-in grid gap-3 lg:grid-cols-2">
          {list.map((c) => (
            <GlassCard key={c.id} className="space-y-3">
              <div className="h-2 rounded-pill" style={{ backgroundImage: `linear-gradient(90deg, ${c.accent}, ${c.accentSecondary})` }} />
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-3xl" aria-hidden>
                  {c.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-semibold">{c.name}</p>
                  <p className="text-caption text-on-surface-variant">
                    {formatDate(c.startsAt)} – {formatDate(c.endsAt)} · {c.audience} · {c.offerKey ?? 'no offer'}
                  </p>
                </div>
                <StatusChip status={statusOf(c)} />
              </div>
              <div className="flex justify-end gap-2">
                <PillButton size="sm" variant="secondary" leadingIcon={<Pencil />} trailingIcon={null} onClick={() => setEditing({ id: c.id, initial: { ...c } })}>
                  Edit
                </PillButton>
                <PillButton size="sm" variant="ghost" aria-label="Delete" trailingIcon={null} onClick={() => setRemoving(c)}>
                  <Trash2 className="size-4" />
                </PillButton>
              </div>
            </GlassCard>
          ))}
        </div>
      ) : (
        <GlassCard className="fade-up">
          <EmptyState image="emptyCampaigns" title="No festive campaigns" description="Create one to theme the apps for a festival." />
        </GlassCard>
      )}
      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing?.id ? 'Edit festive campaign' : 'New festive campaign'}>
        {editing ? <Editor key={editing.id ?? 'new'} id={editing.id} initial={editing.initial} onDone={() => setEditing(null)} /> : null}
      </Sheet>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Delete festive campaign?"
        description={removing?.name}
        confirmLabel="Delete"
        destructive
        onConfirm={() => removing && del.mutate(removing.id, { onSuccess: () => (toast.success('Deleted'), setRemoving(null)), onError: (e) => toast.error(errorMessage(e)) })}
      />
    </div>
  );
}
