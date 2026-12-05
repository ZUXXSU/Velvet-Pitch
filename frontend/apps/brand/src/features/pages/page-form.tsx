'use client';

import { fieldErrors, isApiError, useLookups, useUpload, type BrandPageInput, type BrandPageManaged } from '@velvet/api-client';
import { DrawCheck, GlassCard, PillButton, PillInput, PillSelect, PillTextarea, SparkleBurst } from '@velvet/ui';
import { ImagePlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

const slugRe = /^[a-z0-9-]{3,60}$/;

export interface PageFormValues {
  name: string;
  slug: string;
  categoryKey: string;
  bio: string;
  website: string;
  instagram: string;
  youtube: string;
}

export function validatePage(v: PageFormValues): Record<string, string> {
  const e: Record<string, string> = {};
  if (v.name.trim().length < 2 || v.name.trim().length > 80) e.name = 'Use 2 to 80 characters';
  if (v.slug && !slugRe.test(v.slug)) e.slug = 'Use 3 to 60 lowercase letters, numbers or dashes';
  if (!v.categoryKey) e.categoryKey = 'Pick a category';
  if (v.bio.length > 1000) e.bio = 'Keep it under 1000 characters';
  if (v.website && !/^https?:\/\/\S+\.\S+/.test(v.website)) e.website = 'Enter a full URL starting with https://';
  return e;
}

export function toPageInput(v: PageFormValues, keys: { logoKey?: string; coverKey?: string }): BrandPageInput {
  const socials = Object.fromEntries((['instagram', 'youtube'] as const).filter((k) => v[k].trim()).map((k) => [k, v[k].trim()]));
  return {
    name: v.name.trim(),
    slug: v.slug || undefined,
    categoryKey: v.categoryKey,
    bio: v.bio.trim() || undefined,
    website: v.website.trim() || undefined,
    socials,
    ...(keys.logoKey ? { logoKey: keys.logoKey } : {}),
    ...(keys.coverKey ? { coverKey: keys.coverKey } : {}),
  };
}

function fromPage(p?: BrandPageManaged): PageFormValues {
  return {
    name: p?.name ?? '',
    slug: p?.slug ?? '',
    categoryKey: p?.categoryKey ?? '',
    bio: p?.bio ?? '',
    website: p?.website ?? '',
    instagram: p?.socials.instagram ?? '',
    youtube: p?.socials.youtube ?? '',
  };
}

export function PageForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: BrandPageManaged;
  submitLabel: string;
  onSubmit: (body: BrandPageInput) => Promise<unknown>;
}) {
  const lookups = useLookups();
  const logo = useUpload('brand_logo');
  const cover = useUpload('campaign_cover');
  const [v, setV] = useState<PageFormValues>(() => fromPage(initial));
  const [keys, setKeys] = useState<{ logoKey?: string; coverKey?: string }>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);

  const set = (k: keyof PageFormValues, val: string) => setV((s) => ({ ...s, [k]: val }));

  const pick = (kind: 'logoKey' | 'coverKey') => (file?: File) => {
    if (!file) return;
    void (kind === 'logoKey' ? logo : cover).mutateAsync(file).then((key) => setKeys((s) => ({ ...s, [kind]: key })));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validatePage(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await onSubmit(toPageInput(v, keys));
      setDone((n) => n + 1);
    } catch (err) {
      if (isApiError(err) && err.code === 'SLUG_TAKEN') setErrors({ slug: 'That page name is taken' });
      else
        setErrors({
          ...fieldErrors(err),
          form: isApiError(err) ? err.message : 'Could not save the page',
        });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Page details">
      <div className="stagger-in space-y-6">
      <GlassCard radius="xl" padding="lg" className="space-y-6">
        <SectionHead title="Basics" description="How creators find and recognise your page." />
        <PillInput label="Page name" required value={v.name} error={errors.name} onChange={(e) => set('name', e.target.value)} />
        <PillInput
          label="Page handle"
          hint="Used in your public link. Leave blank to generate one."
          prefix="@"
          value={v.slug}
          error={errors.slug}
          onChange={(e) => set('slug', e.target.value.toLowerCase())}
        />
        <PillSelect
          label="Category"
          required
          placeholder="Choose a category"
          value={v.categoryKey}
          error={errors.categoryKey}
          onChange={(e) => set('categoryKey', e.target.value)}
          options={(lookups.data?.categories ?? []).map((c) => ({
            value: c.key,
            label: `${c.emoji} ${c.label}`,
          }))}
        />
        <PillTextarea label="Bio" rows={4} value={v.bio} error={errors.bio} onChange={(e) => set('bio', e.target.value)} />
      </GlassCard>
      <GlassCard radius="xl" padding="lg" className="space-y-6">
        <SectionHead title="Links" description="Where creators can learn more about you." />
        <PillInput
          label="Website"
          type="url"
          placeholder="https://"
          value={v.website}
          error={errors.website}
          onChange={(e) => set('website', e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <PillInput label="Instagram" placeholder="@handle" value={v.instagram} onChange={(e) => set('instagram', e.target.value)} />
          <PillInput label="YouTube" placeholder="@channel" value={v.youtube} onChange={(e) => set('youtube', e.target.value)} />
        </div>
      </GlassCard>
      <GlassCard radius="xl" padding="lg" className="space-y-6">
        <SectionHead title="Media" description="A square logo and a wide cover look best." />
        <div className="grid gap-4 sm:grid-cols-2">
          {(['logoKey', 'coverKey'] as const).map((k) => {
            const up = k === 'logoKey' ? logo : cover;
            return (
              <label
                key={k}
                className="glass-strong press flex cursor-pointer items-center gap-3 rounded-card p-4 text-label text-on-surface"
              >
                <ImagePlus className="size-5 text-accent" />
                <span className="flex-1">
                  {k === 'logoKey' ? 'Logo' : 'Cover image'}
                  {up.isPending ? ` · ${Math.round(up.progress * 100)}%` : keys[k] ? ' · ready' : ''}
                </span>
                {keys[k] ? <DrawCheck size={18} className="text-success" /> : null}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(k)(e.target.files?.[0])} />
              </label>
            );
          })}
        </div>
      </GlassCard>
        {errors.form ? (
          <p role="alert" className="text-label text-danger">
            {errors.form}
          </p>
        ) : null}
        <div className="glass sticky bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-4 rounded-pill py-2 pl-6 pr-2 shadow-[var(--shadow-soft)] backdrop-blur-xl lg:bottom-4">
          <span className="truncate text-caption text-on-surface-variant">{busy ? 'Saving…' : 'Changes apply to your public page.'}</span>
          <span className="relative shrink-0">
            <SparkleBurst trigger={done} />
            <PillButton type="submit" size="sm" loading={busy} disabled={logo.isPending || cover.isPending}>
              {submitLabel}
            </PillButton>
          </span>
        </div>
      </div>
    </form>
  );
}

function SectionHead({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-1">
      <h2 className="text-title text-on-surface">{title}</h2>
      <p className="text-caption text-on-surface-variant">{description}</p>
    </div>
  );
}
