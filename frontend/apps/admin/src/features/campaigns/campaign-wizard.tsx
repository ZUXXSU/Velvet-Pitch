'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  useAdminBrandDetail,
  useAdminBrands,
  useCreateAdminCampaign,
  useLookups,
  useUpdateCampaignRequest,
  useUpload,
  type CampaignInput,
  type CreatorTier,
} from '@velvet/api-client';
import {
  Avatar,
  Banner,
  CircleIconButton,
  FilterChips,
  GlassCard,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SegmentedPills,
  Slider,
  TypeBadge,
  cn,
  formatCount,
  formatDate,
  formatPaise,
  rupeesToPaise,
  todayIst,
  toast,
} from '@velvet/ui';
import { BadgeCheck, Check, ImagePlus, Plus, Rocket, Search, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { z } from 'zod';
import { errorMessage } from '@/lib/errors';
import { tierOptions } from '@/lib/labels';
import { routes } from '@/lib/routes';

const tierValues = ['nano', 'micro', 'macro', 'mega', 'celebrity'] as const;
const contentValues = ['reel', 'post', 'video', 'story', 'mixed'] as const;
const MAX_COVER_BYTES = 10 * 1024 * 1024;

const schema = z.object({
  brandId: z.string().min(1, 'Pick a brand'),
  type: z.enum(['paid', 'barter']),
  title: z.string().trim().min(5, 'Use at least 5 characters').max(120),
  contentType: z.enum(contentValues),
  deliverables: z.array(z.string().trim().min(1)).min(1, 'Add at least one deliverable').max(10),
  coverKey: z.string().optional(),
  amount: z
    .string()
    .trim()
    .refine((v) => (rupeesToPaise(v) ?? 0) >= 50_000, 'Minimum ₹500 per creator'),
  slots: z.number().int().min(1).max(100),
  category: z.string().optional(),
  tiers: z.array(z.enum(tierValues)).min(1, 'Pick at least one tier'),
  languages: z.array(z.string()),
  locations: z.array(z.string()),
  minEngagement: z.number().min(0).max(15),
  minFollowers: z.string().trim().refine((v) => v === '' || /^\d{1,9}$/.test(v), 'Whole number only'),
  deadline: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a deadline')
    .refine((v) => v >= todayIst(1), 'Deadline must be tomorrow or later'),
  guidelines: z.string().trim().min(30, 'Add at least 30 characters').max(5000),
});
type Values = z.infer<typeof schema>;
type FieldName = keyof Values;

const steps: { title: string; fields: FieldName[] }[] = [
  { title: 'Brand', fields: ['brandId'] },
  { title: 'Basics', fields: ['type', 'title', 'contentType', 'deliverables'] },
  { title: 'Budget', fields: ['amount', 'slots'] },
  { title: 'Criteria', fields: ['category', 'tiers', 'languages', 'locations', 'minEngagement', 'minFollowers'] },
  { title: 'Brief', fields: ['deadline', 'guidelines'] },
  { title: 'Review', fields: [] },
];

function toInput(v: Values): CampaignInput & { brandId: string } {
  const paise = rupeesToPaise(v.amount) ?? 0;
  return {
    brandId: v.brandId,
    title: v.title.trim(),
    type: v.type,
    contentType: v.contentType,
    coverKey: v.coverKey,
    budgetPaise: v.type === 'paid' ? paise : undefined,
    productValuePaise: v.type === 'barter' ? paise : undefined,
    deliverables: v.deliverables.map((d) => d.trim()).filter(Boolean),
    slots: v.slots,
    deadline: v.deadline,
    guidelines: v.guidelines.trim(),
    criteria: {
      category: v.category || undefined,
      tiers: v.tiers as CreatorTier[],
      languages: v.languages,
      locations: v.locations,
      minEngagement: v.minEngagement > 0 ? v.minEngagement : undefined,
      minFollowers: v.minFollowers ? Number(v.minFollowers) : undefined,
    },
  };
}

export function AdminCampaignWizard({ initialBrandId, requestId, initialBrief }: { initialBrandId?: string; requestId?: string; initialBrief?: string }) {
  const router = useRouter();
  const lookups = useLookups();
  const create = useCreateAdminCampaign();
  const linkRequest = useUpdateCampaignRequest();
  const upload = useUpload('campaign_cover');
  const [step, setStep] = useState(initialBrandId ? 1 : 0);
  const [brandSearch, setBrandSearch] = useState('');
  const [deliverable, setDeliverable] = useState('');
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const brands = useAdminBrands({ q: brandSearch || undefined, pageSize: 12 });

  const form = useForm<Values>({
    resolver: zodResolver(schema) as Resolver<Values>,
    mode: 'onTouched',
    defaultValues: {
      brandId: initialBrandId ?? '',
      type: 'paid',
      title: '',
      contentType: 'reel',
      deliverables: [],
      coverKey: undefined,
      amount: '',
      slots: 5,
      category: '',
      tiers: ['micro'],
      languages: [],
      locations: [],
      minEngagement: 0,
      minFollowers: '',
      deadline: todayIst(30),
      guidelines: initialBrief ?? '',
    },
  });
  const v = form.watch();
  const e = form.formState.errors;
  const brandDetail = useAdminBrandDetail(v.brandId || null);
  const selectedBrand = (brands.data?.data ?? []).find((b) => b.id === v.brandId) ?? brandDetail.data;

  const next = async () => {
    const ok = await form.trigger(steps[step]?.fields ?? []);
    if (ok) setStep((s) => Math.min(steps.length - 1, s + 1));
  };

  const onCover = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_COVER_BYTES) {
      toast.error('Cover must be under 10 MB');
      return;
    }
    setCoverPreview(URL.createObjectURL(file));
    upload.mutate(file, {
      onSuccess: (key) => form.setValue('coverKey', key),
      onError: (err) => {
        setCoverPreview(null);
        toast.error(errorMessage(err));
      },
    });
  };

  const addDeliverable = () => {
    const d = deliverable.trim();
    if (!d) return;
    form.setValue('deliverables', [...v.deliverables, d].slice(0, 10), { shouldValidate: true });
    setDeliverable('');
  };

  const submit = form.handleSubmit(async (values) => {
    try {
      const campaign = await create.mutateAsync(toInput(values));
      if (requestId) {
        await linkRequest.mutateAsync({ id: requestId, body: { status: 'converted', campaignId: campaign.id } }).catch(() => undefined);
      }
      toast.success('Campaign created', { description: `${campaign.title} for ${campaign.brand.name}` });
      router.replace(routes.campaign(campaign.id));
    } catch (err) {
      form.setError('root', { message: errorMessage(err) });
    }
  });

  const toggle = (field: 'tiers' | 'languages' | 'locations', value: string) => {
    const cur = v[field] as string[];
    form.setValue(field, (cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value]) as never, { shouldValidate: true });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <ol className="flex gap-2 overflow-x-auto lg:flex-col" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s.title}>
            <button
              type="button"
              disabled={i > step}
              onClick={() => setStep(i)}
              className={cn(
                'flex h-11 w-full items-center gap-2 whitespace-nowrap rounded-pill pl-1.5 pr-4 text-label transition-colors',
                i === step ? 'bg-primary text-on-primary' : i < step ? 'bg-surface-solid text-on-surface' : 'text-on-surface-variant',
              )}
            >
              <span
                className={cn(
                  'flex size-8 items-center justify-center rounded-full text-caption font-semibold',
                  i === step ? 'bg-on-primary text-primary' : 'bg-surface-muted',
                )}
              >
                {i < step ? <Check className="size-4" /> : i + 1}
              </span>
              {s.title}
            </button>
          </li>
        ))}
      </ol>

      <form onSubmit={submit} noValidate>
        <GlassCard radius="xl" padding="lg" className="space-y-5">
          {e.root?.message ? <Banner tone="danger">{e.root.message}</Banner> : null}

          {step === 0 ? (
            <div className="space-y-4">
              <h2 className="text-h2 text-on-surface">Which brand is this for?</h2>
              <PillInput leadingIcon={<Search />} placeholder="Search brands" value={brandSearch} onChange={(ev) => setBrandSearch(ev.target.value)} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(brands.data?.data ?? []).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => form.setValue('brandId', b.id, { shouldValidate: true })}
                    className={cn(
                      'flex items-center gap-3 rounded-[24px] p-3 text-left ring-1 transition-colors',
                      v.brandId === b.id ? 'bg-accent-soft ring-accent' : 'bg-surface-solid ring-outline hover:ring-accent/50',
                    )}
                  >
                    <Avatar src={b.logoUrl} name={b.name} kind="brand" category={b.category} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 truncate text-label text-on-surface">
                        {b.name} {b.verified ? <BadgeCheck className="size-4 text-info" /> : null}
                      </span>
                      <span className="truncate text-caption capitalize text-on-surface-variant">{b.category}</span>
                    </span>
                    {v.brandId === b.id ? <Check className="size-5 text-accent-text" /> : null}
                  </button>
                ))}
              </div>
              {e.brandId ? <p className="text-caption text-danger">{e.brandId.message}</p> : null}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-4">
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <SegmentedPills
                    fullWidth
                    value={field.value}
                    onChange={field.onChange}
                    options={[
                      { value: 'paid', label: 'Paid' },
                      { value: 'barter', label: 'Barter' },
                    ]}
                  />
                )}
              />
              <PillInput label="Title" placeholder="Diwali gifting reels" error={e.title?.message} {...form.register('title')} />
              <Controller
                control={form.control}
                name="contentType"
                render={({ field }) => (
                  <SegmentedPills
                    fullWidth
                    size="sm"
                    value={field.value}
                    onChange={field.onChange}
                    options={contentValues.map((c) => ({ value: c, label: c[0]?.toUpperCase() + c.slice(1) }))}
                  />
                )}
              />
              <div>
                <PillInput
                  label="Deliverables"
                  placeholder="e.g. 1 reel + 2 stories"
                  value={deliverable}
                  onChange={(ev) => setDeliverable(ev.target.value)}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter') {
                      ev.preventDefault();
                      addDeliverable();
                    }
                  }}
                  error={e.deliverables?.message}
                  trailing={<CircleIconButton label="Add deliverable" icon={<Plus />} size="sm" variant="ink" onClick={addDeliverable} />}
                />
                <ul className="mt-2 flex flex-wrap gap-2">
                  {v.deliverables.map((d, i) => (
                    <li key={`${d}-${i}`} className="inline-flex items-center gap-1 rounded-pill bg-chip py-1 pl-3 pr-1 text-label text-on-surface">
                      {d}
                      <button
                        type="button"
                        aria-label={`Remove ${d}`}
                        className="inline-flex size-6 items-center justify-center rounded-full hover:bg-surface-solid"
                        onClick={() => form.setValue('deliverables', v.deliverables.filter((_, j) => j !== i), { shouldValidate: true })}
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <label className="flex cursor-pointer items-center gap-3 rounded-[24px] bg-surface-solid p-3 ring-1 ring-outline">
                <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-[18px] bg-surface-muted">
                  {coverPreview ? <img src={coverPreview} alt="" className="absolute inset-0 size-full object-cover" /> : <ImagePlus className="size-6 text-on-surface-variant" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-label text-on-surface">Cover image (optional)</span>
                  <span className="block text-caption text-on-surface-variant">
                    {upload.isPending ? `Uploading ${Math.round(upload.progress * 100)}%` : v.coverKey ? 'Uploaded' : 'JPG or PNG, up to 10 MB'}
                  </span>
                </span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(ev) => onCover(ev.target.files?.[0])} />
              </label>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-5">
              <PillInput
                label={v.type === 'paid' ? 'Budget per creator (₹)' : 'Product value per creator (₹)'}
                inputMode="decimal"
                prefix="₹"
                error={e.amount?.message}
                {...form.register('amount')}
              />
              <div>
                <p className="mb-2 px-1 text-label text-on-surface">Slots: {v.slots}</p>
                <Controller control={form.control} name="slots" render={({ field }) => <Slider min={1} max={100} value={field.value} onValueChange={field.onChange} label="Slots" />} />
              </div>
              <Banner tone="info">
                Total {v.type === 'paid' ? 'budget' : 'product value'}: {formatPaise((rupeesToPaise(v.amount) ?? 0) * v.slots)}
              </Banner>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-5">
              <PillSelect
                label="Category"
                placeholder="Any category"
                options={(lookups.data?.categories ?? []).map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))}
                {...form.register('category')}
              />
              <div>
                <p className="mb-2 px-1 text-label text-on-surface">Tiers</p>
                <FilterChips size="sm" options={tierOptions.map((t) => ({ value: t.value, label: `${t.label} · ${t.hint}` }))} selected={v.tiers} onToggle={(x) => toggle('tiers', x)} />
                {e.tiers ? <p className="mt-1 px-1 text-caption text-danger">{e.tiers.message}</p> : null}
              </div>
              <div>
                <p className="mb-2 px-1 text-label text-on-surface">Languages</p>
                <FilterChips size="sm" options={(lookups.data?.languages ?? []).map((l) => ({ value: l.code, label: l.label }))} selected={v.languages} onToggle={(x) => toggle('languages', x)} />
              </div>
              <div>
                <p className="mb-2 px-1 text-label text-on-surface">Locations</p>
                <FilterChips
                  size="sm"
                  options={(lookups.data?.cities ?? []).slice(0, 40).map((c) => ({ value: c.name, label: c.name }))}
                  selected={v.locations}
                  onToggle={(x) => toggle('locations', x)}
                />
              </div>
              <div>
                <p className="mb-2 px-1 text-label text-on-surface">Minimum engagement: {v.minEngagement}%</p>
                <Controller control={form.control} name="minEngagement" render={({ field }) => <Slider min={0} max={15} step={0.5} value={field.value} onValueChange={field.onChange} label="Minimum engagement" />} />
              </div>
              <PillInput label="Minimum followers" inputMode="numeric" error={e.minFollowers?.message} {...form.register('minFollowers')} />
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-4">
              <PillInput label="Deadline" type="date" min={todayIst(1)} error={e.deadline?.message} {...form.register('deadline')} />
              <PillTextarea
                label="Guidelines"
                rows={8}
                placeholder="Brief, do’s and don’ts, hashtags, mentions. Contact details are removed automatically."
                error={e.guidelines?.message}
                {...form.register('guidelines')}
              />
            </div>
          ) : null}

          {step === 5 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-h2 text-on-surface">{v.title || 'Untitled'}</h2>
                <TypeBadge type={v.type} />
              </div>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Row label="Brand" value={selectedBrand?.name ?? v.brandId} />
                <Row label="Content" value={v.contentType} />
                <Row label="Per creator" value={formatPaise(rupeesToPaise(v.amount) ?? 0)} />
                <Row label="Slots" value={String(v.slots)} />
                <Row label="Tiers" value={v.tiers.join(', ')} />
                <Row label="Min followers" value={v.minFollowers ? formatCount(Number(v.minFollowers)) : 'Any'} />
                <Row label="Deadline" value={formatDate(v.deadline)} />
                <Row label="Deliverables" value={v.deliverables.join(' · ')} />
              </dl>
              <p className="whitespace-pre-line rounded-[20px] bg-surface-solid p-4 text-body text-on-surface-variant">{v.guidelines}</p>
              {requestId ? <Banner tone="info">The campaign request will be marked converted and linked.</Banner> : null}
            </div>
          ) : null}

          <div className="flex gap-2 pt-2">
            {step > 0 ? (
              <PillButton variant="secondary" size="md" onClick={() => setStep((s) => s - 1)}>
                Back
              </PillButton>
            ) : null}
            <div className="flex-1" />
            {step < steps.length - 1 ? (
              <PillButton key="continue" size="md" onClick={() => void next()} disabled={upload.isPending}>
                Continue
              </PillButton>
            ) : (
              <PillButton key="create" type="submit" size="md" trailingIcon={<Rocket />} loading={create.isPending}>
                Create campaign
              </PillButton>
            )}
          </div>
        </GlassCard>
      </form>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[20px] bg-surface-solid px-4 py-3">
      <dt className="text-caption text-on-surface-variant">{label}</dt>
      <dd className="truncate text-label capitalize text-on-surface">{value || '—'}</dd>
    </div>
  );
}
