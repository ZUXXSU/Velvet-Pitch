'use client';

import { usePortfolio, usePortfolioActions, useUpload, type ContentType } from '@velvet/api-client';
import {
  CircleIconButton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  MediaCard,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  Sheet,
  SkeletonGrid,
  categoryCover,
  circleIconButtonClass,
  toast,
} from '@velvet/ui';
import { ExternalLink, Eye, Heart, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { contentTypeOptions } from '@/lib/labels';

const empty = { brandName: '', title: '', type: 'reel' as ContentType, link: '', views: '', likes: '' };

export default function PortfolioPage() {
  const q = usePortfolio();
  const { add, remove } = usePortfolioActions();
  const upload = useUpload('portfolio_cover');
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(empty);
  const [coverKey, setCoverKey] = useState<string | undefined>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<string | null>(null);
  const items = q.data ?? [];

  const save = () => {
    const e: Record<string, string> = {};
    if (!v.brandName.trim()) e.brandName = 'Add the brand';
    if (!v.title.trim()) e.title = 'Add a title';
    if (!/^https?:\/\/\S+\.\S+/.test(v.link.trim())) e.link = 'Paste the full link';
    setErrors(e);
    if (Object.keys(e).length) return;
    add.mutate(
      {
        brandName: v.brandName.trim(),
        title: v.title.trim(),
        type: v.type,
        link: v.link.trim(),
        coverKey,
        views: v.views ? Number(v.views) : undefined,
        likes: v.likes ? Number(v.likes) : undefined,
      },
      {
        onSuccess: () => {
          toast.success('Added to your portfolio');
          setOpen(false);
          setV(empty);
          setCoverKey(undefined);
        },
        onError: (err) => setErrors({ link: errorMessage(err) }),
      },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Portfolio"
        subtitle="Your best collabs, ready to show brands."
        actions={<CircleIconButton label="Add work" icon={<Plus />} variant="ink" size="lg" onClick={() => setOpen(true)} />}
      />
      {q.isPending ? (
        <SkeletonGrid count={6} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : items.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState
            image="emptyCampaigns"
            title="Show off your work"
            description="Add reels, videos and posts you're proud of."
            action={
              <PillButton size="md" onClick={() => setOpen(true)}>
                Add work
              </PillButton>
            }
          />
        </div>
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => (
            <MediaCard
              key={p.id}
              image={p.coverUrl}
              fallback={categoryCover(undefined)}
              alt={p.title}
              aspect="portrait"
              title={p.title}
              subtitle={p.brandName}
              stats={[
                ...(p.views != null ? [{ icon: <Eye />, value: p.views, label: 'views' }] : []),
                ...(p.likes != null ? [{ icon: <Heart />, value: p.likes, label: 'likes' }] : []),
              ]}
              meta={
                <span className="flex gap-2">
                  <a href={p.link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.title}`} className={circleIconButtonClass('muted', 'sm')}>
                    <ExternalLink />
                  </a>
                  <CircleIconButton label={`Remove ${p.title}`} icon={<Trash2 />} size="sm" variant="muted" onClick={() => setRemoving(p.id)} />
                </span>
              }
            />
          ))}
        </div>
      )}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Add to portfolio"
        footer={
          <PillButton fullWidth loading={add.isPending} disabled={upload.isPending} onClick={save}>
            Save
          </PillButton>
        }
      >
        <div className="space-y-4">
          <PillInput label="Brand" value={v.brandName} error={errors.brandName} onChange={(e) => setV({ ...v, brandName: e.target.value })} />
          <PillInput label="Title" value={v.title} error={errors.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
          <PillSelect label="Type" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as ContentType })} options={contentTypeOptions} />
          <PillInput label="Link" type="url" placeholder="https://" value={v.link} error={errors.link} onChange={(e) => setV({ ...v, link: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <PillInput label="Views" inputMode="numeric" value={v.views} onChange={(e) => setV({ ...v, views: e.target.value.replace(/\D/g, '') })} />
            <PillInput label="Likes" inputMode="numeric" value={v.likes} onChange={(e) => setV({ ...v, likes: e.target.value.replace(/\D/g, '') })} />
          </div>
          <label className="glass-strong press flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-card p-4 text-label text-on-surface">
            {upload.isPending ? `Uploading ${Math.round(upload.progress * 100)}%` : coverKey ? 'Cover ready ✦' : 'Add a cover image'}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload.mutateAsync(f).then(setCoverKey);
              }}
            />
          </label>
        </div>
      </Sheet>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this item?"
        confirmLabel="Remove"
        destructive
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing, { onSettled: () => setRemoving(null) })}
      />
    </div>
  );
}
