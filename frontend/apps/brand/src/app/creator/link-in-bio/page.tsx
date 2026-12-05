'use client';

import { useBioAnalytics, useBioMutations, useBioSettings, useCreatorProfile, type BioLink } from '@velvet/api-client';
import { Banner, ErrorState, GlassCard, PageHeader, PillButton, PillInput, SectionTitle, Switch, VelvetLoader, cn, pillButtonClass } from '@velvet/ui';
import { ArrowDown, ArrowUp, ExternalLink, GripVertical, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BIO_THEME_CLASS, BioLinksView } from '@/features/creator-tools/bio-links';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

export default function LinkInBioPage() {
  const q = useBioSettings();
  const stats = useBioAnalytics(30);
  const profile = useCreatorProfile();
  const m = useBioMutations();
  const [links, setLinks] = useState<BioLink[]>([]);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.data) setLinks(q.data.links);
  }, [q.data]);

  const fail = (e: unknown) => setError(errorMessage(e));
  const commitOrder = (next: BioLink[]) => {
    setLinks(next);
    m.reorder.mutate(next.map((l) => l.id), { onError: fail });
  };
  const move = (i: number, dir: number) => {
    const j = i + dir;
    if (j < 0 || j >= links.length) return;
    const next = [...links];
    [next[i], next[j]] = [next[j]!, next[i]!];
    commitOrder(next);
  };
  const submit = () => {
    setError(null);
    if (!title.trim() || !/^https?:\/\//i.test(url.trim())) return setError('Add a title and a link starting with https://');
    const body = { title: title.trim(), url: url.trim() };
    const done = { onSuccess: () => { setTitle(''); setUrl(''); setEditing(null); }, onError: fail };
    if (editing) m.update.mutate({ id: editing, ...body }, done);
    else m.add.mutate(body, done);
  };
  const handle = profile.data?.handle?.replace(/^@/, '');
  const maxDay = Math.max(1, ...(stats.data?.days.map((d) => d.clicks) ?? [1]));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        align="start"
        title="Link in bio"
        subtitle="Your public profile doubles as your link-in-bio page."
        actions={
          handle ? (
            <Link href={routes.creatorPublic(handle)} target="_blank" className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
              <ExternalLink className="size-4" /> View page
            </Link>
          ) : null
        }
      />
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {!q.data && !q.isError ? <VelvetLoader /> : null}
      {q.data ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">
            <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
              <SectionTitle title={editing ? 'Edit link' : 'Add a link'} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PillInput label="Title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
                <PillInput label="URL" placeholder="https://" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} />
              </div>
              <div className="flex gap-2">
                <PillButton size="md" variant="accent" leadingIcon={<Plus />} loading={m.add.isPending || m.update.isPending} onClick={submit}>
                  {editing ? 'Save' : 'Add link'}
                </PillButton>
                {editing ? (
                  <PillButton size="md" variant="ghost" onClick={() => { setEditing(null); setTitle(''); setUrl(''); }}>
                    Cancel
                  </PillButton>
                ) : null}
              </div>
            </GlassCard>
            <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
              <SectionTitle title={`Links (${links.length})`} />
              {links.length === 0 ? <p className="text-caption text-on-surface-variant">No links yet.</p> : null}
              <ul className="space-y-2">
                {links.map((l, i) => (
                  <li
                    key={l.id}
                    draggable
                    onDragStart={() => setDragId(l.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!dragId || dragId === l.id) return;
                      const from = links.findIndex((x) => x.id === dragId);
                      const next = [...links];
                      const [it] = next.splice(from, 1);
                      next.splice(i, 0, it!);
                      setLinks(next);
                    }}
                    onDragEnd={() => {
                      if (dragId) commitOrder(links);
                      setDragId(null);
                    }}
                    className={cn('glass flex flex-wrap items-center gap-2 rounded-card p-3 transition', dragId === l.id && 'scale-[0.98] opacity-70', !l.active && 'opacity-60')}
                  >
                    <GripVertical className="size-4 shrink-0 cursor-grab text-on-surface-variant" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-label font-semibold text-on-surface">{l.title}</p>
                      <p className="truncate text-caption text-on-surface-variant">
                        {l.url} · {l.clicks} clicks
                      </p>
                    </div>
                    <Switch label="Show" checked={l.active} onCheckedChange={(active) => m.update.mutate({ id: l.id, active }, { onError: fail })} />
                    <button type="button" aria-label="Move up" className={pillButtonClass({ variant: 'ghost', size: 'sm' })} onClick={() => move(i, -1)}>
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" aria-label="Move down" className={pillButtonClass({ variant: 'ghost', size: 'sm' })} onClick={() => move(i, 1)}>
                      <ArrowDown className="size-4" />
                    </button>
                    <button type="button" aria-label="Edit" className={pillButtonClass({ variant: 'ghost', size: 'sm' })} onClick={() => { setEditing(l.id); setTitle(l.title); setUrl(l.url); }}>
                      <Pencil className="size-4" />
                    </button>
                    <button type="button" aria-label="Delete" className={pillButtonClass({ variant: 'ghost', size: 'sm' })} onClick={() => m.remove.mutate(l.id, { onError: fail })}>
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </GlassCard>
            <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
              <SectionTitle title={`Clicks · last 30 days (${stats.data?.total ?? 0})`} />
              <div className="flex h-28 items-end gap-0.5">
                {stats.data?.days.map((d) => (
                  <div key={d.day} title={`${d.day}: ${d.clicks}`} className="flex-1 rounded-t bg-linear-to-t from-accent to-fuchsia-300 transition-[height] duration-700" style={{ height: `${Math.max(2, (d.clicks / maxDay) * 100)}%` }} />
                ))}
              </div>
              <ul className="divide-y divide-outline/40">
                {stats.data?.links.map((l) => (
                  <li key={l.id} className="flex justify-between gap-3 py-2 text-label">
                    <span className="min-w-0 truncate text-on-surface">{l.title}</span>
                    <span className="tabular font-semibold">{l.clicks}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
          </div>
          <div className="space-y-5">
            <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
              <SectionTitle title="Theme" />
              {!q.data.themesAllowed ? (
                <Banner tone="info" action={<Link href={routes.creator.plans} className="font-semibold text-accent-text">Upgrade</Link>}>
                  Themes are a Creator Plus perk.
                </Banner>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                {q.data.themes.map((t) => {
                  const locked = t !== 'velvet' && !q.data!.themesAllowed;
                  const cls = BIO_THEME_CLASS[t] ?? BIO_THEME_CLASS.velvet!;
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={locked || m.theme.isPending}
                      onClick={() => m.theme.mutate(t, { onError: fail })}
                      className={cn('relative flex h-16 items-end rounded-2xl p-2 text-left text-caption font-semibold transition hover:-translate-y-0.5 disabled:cursor-not-allowed', cls.wrap, q.data!.theme === t && 'ring-2 ring-accent ring-offset-2 ring-offset-surface')}
                    >
                      {cls.label}
                      {locked ? <Lock className="absolute right-2 top-2 size-3.5" aria-label="Locked" /> : null}
                    </button>
                  );
                })}
              </div>
            </GlassCard>
            <div className="lg:sticky lg:top-24">
              <p className="mb-2 text-caption font-semibold text-on-surface-variant">Preview</p>
              <BioLinksView theme={q.data.theme} links={links.filter((l) => l.active)} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
