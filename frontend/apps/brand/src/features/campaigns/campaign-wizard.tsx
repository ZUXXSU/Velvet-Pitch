'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  useCampaignAction,
  useCreateCampaign,
  useLookups,
  useUpload,
  type CampaignInput,
  type ContentType,
  type CreatorTier,
} from '@velvet/api-client';
import {
  Banner,
  CircleIconButton,
  FilterChips,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SegmentedPills,
  Skeleton,
  Slider,
  TypeBadge,
  cn,
  formatCount,
  formatDate,
  formatPaise,
  rupeesToPaise,
  todayIst,
  toast,
  titleCase,
} from '@velvet/ui';
import {
  ArrowLeftRight,
  Check,
  ImagePlus,
  IndianRupee,
  Plus,
  Rocket,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { z } from 'zod';
import { useActivePage } from '@/lib/active-page';
import { errorMessage } from '@/lib/errors';
import { agencyFeeText, contentTypeOptions, tierLabel, tierOptions } from '@/lib/labels';
import { routes } from '@/lib/routes';
import { AiBriefSheet } from './ai-brief-sheet';
import { AskVelvetSheet } from './ask-velvet-sheet';

const tierValues = ['nano', 'micro', 'macro', 'mega', 'celebrity'] as const;
const contentValues = ['reel', 'post', 'video', 'story', 'mixed'] as const;
const MIN_AMOUNT_PAISE = 50_000;
const MAX_COVER_BYTES = 10 * 1024 * 1024;

const schema = z.object({
  type: z.enum(['paid', 'barter']),
  title: z.string().trim().min(5, 'Use at least 5 characters').max(120, 'Keep it under 120 characters'),
  contentType: z.enum(contentValues),
  deliverables: z.array(z.string().trim().min(1)).min(1, 'Add at least one deliverable').max(10, 'Up to 10 deliverables'),
  coverKey: z.string().optional(),
  pageId: z.string().optional(),
  amount: z
    .string()
    .trim()
    .refine((v) => rupeesToPaise(v) !== null, 'Enter a valid amount in ₹')
    .refine((v) => (rupeesToPaise(v) ?? 0) >= MIN_AMOUNT_PAISE, 'Minimum ₹500 per creator'),
  slots: z.number().int().min(1).max(100),
  category: z.string().optional(),
  tiers: z.array(z.enum(tierValues)).min(1, 'Pick at least one follower tier'),
  languages: z.array(z.string()),
  locations: z.array(z.string()),
  minEngagement: z.number().min(0).max(15),
  minFollowers: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{1,9}$/.test(v), 'Whole number only'),
  deadline: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a deadline')
    .refine((v) => v >= todayIst(1), 'Deadline must be tomorrow or later'),
  guidelines: z.string().trim().min(30, 'Add at least 30 characters of guidelines').max(5000),
});

type FormValues = z.infer<typeof schema>;
type FieldName = keyof FormValues;

const steps: { title: string; fields: FieldName[] }[] = [
  { title: 'Type', fields: ['type', 'pageId'] },
  { title: 'Basics', fields: ['title', 'contentType', 'deliverables'] },
  { title: 'Budget & slots', fields: ['amount', 'slots'] },
  { title: 'Criteria', fields: ['category', 'tiers', 'languages', 'locations', 'minEngagement', 'minFollowers'] },
  { title: 'Deadline & guidelines', fields: ['deadline', 'guidelines'] },
  { title: 'Review', fields: [] },
];

const defaults: FormValues = {
  type: 'paid',
  title: '',
  contentType: 'reel',
  deliverables: [],
  coverKey: undefined,
  pageId: undefined,
  amount: '',
  slots: 5,
  category: undefined,
  tiers: ['micro'],
  languages: [],
  locations: [],
  minEngagement: 0,
  minFollowers: '',
  deadline: todayIst(30),
  guidelines: '',
};

const feeRange = { paid: [0.12, 0.14], barter: [0.08, 0.15] } as const;

function toInput(v: FormValues): CampaignInput {
  const paise = rupeesToPaise(v.amount) ?? 0;
  const minFollowers = v.minFollowers ? Number(v.minFollowers) : undefined;
  return {
    title: v.title.trim(),
    type: v.type,
    contentType: v.contentType,
    coverKey: v.coverKey,
    ...(v.pageId ? { pageId: v.pageId } : {}),
    budgetPaise: v.type === 'paid' ? paise : undefined,
    productValuePaise: v.type === 'barter' ? paise : undefined,
    deliverables: v.deliverables.map((d) => d.trim()).filter(Boolean),
    slots: v.slots,
    deadline: v.deadline,
    guidelines: v.guidelines.trim(),
    criteria: {
      category: v.category,
      tiers: v.tiers as CreatorTier[],
      languages: v.languages,
      locations: v.locations,
      minEngagement: v.minEngagement > 0 ? v.minEngagement : undefined,
      minFollowers: minFollowers && minFollowers > 0 ? minFollowers : undefined,
    },
  };
}

function SectionLabel({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
      <h3 className="text-label text-on-surface">{children}</h3>
      {hint ? <span className="text-caption text-on-surface-variant">{hint}</span> : null}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="mt-1.5 px-2 text-caption text-danger">
      {message}
    </p>
  ) : null;
}

export function CampaignWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [askOpen, setAskOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [deliverableDraft, setDeliverableDraft] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'draft' | 'publish' | null>(null);
  const leavingRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const lookups = useLookups();
  const upload = useUpload('campaign_cover');
  const { page: activePage, pages } = useActivePage();
  const create = useCreateCampaign();
  const action = useCampaignAction();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<FormValues>,
    defaultValues: defaults,
    mode: 'onTouched',
  });
  const {
    register,
    watch,
    setValue,
    trigger,
    handleSubmit,
    formState: { errors, isDirty },
  } = form;
  const v = watch();

  const set = <K extends FieldName>(name: K, value: FormValues[K]) =>
    setValue(name, value as never, { shouldDirty: true, shouldValidate: !!errors[name] });

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty && !leavingRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  useEffect(() => {
    if (activePage && !form.getValues('pageId')) form.setValue('pageId', activePage.id);
  }, [activePage, form]);

  const paise = rupeesToPaise(v.amount) ?? 0;
  const subtotal = paise * v.slots;
  const [feeLo, feeHi] = feeRange[v.type];

  const languageLabel = useMemo(() => {
    const m = new Map((lookups.data?.languages ?? []).map((l) => [l.code, l.label]));
    return (code: string) => m.get(code) ?? code;
  }, [lookups.data]);
  const categoryLabel = useMemo(() => {
    const m = new Map((lookups.data?.categories ?? []).map((c) => [c.key, `${c.emoji} ${c.label}`]));
    return (key?: string) => (key ? (m.get(key) ?? titleCase(key)) : 'Any category');
  }, [lookups.data]);

  const citySuggestions = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    const names = Array.from(new Set((lookups.data?.cities ?? []).map((c) => c.name)));
    return names
      .filter((n) => !v.locations.includes(n) && (q === '' ? true : n.toLowerCase().includes(q)))
      .slice(0, 10);
  }, [lookups.data, locationQuery, v.locations]);

  const next = async () => {
    const fields = steps[step]?.fields ?? [];
    if (step === 1 && upload.isPending) {
      toast.info('Please wait for the cover upload to finish.');
      return;
    }
    const ok = fields.length === 0 ? true : await trigger(fields, { shouldFocus: true });
    if (ok) {
      setStep((s) => Math.min(s + 1, steps.length - 1));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  const back = () => setStep((s) => Math.max(0, s - 1));

  const goTo = async (target: number) => {
    if (target <= step) return setStep(target);
    for (let i = step; i < target; i++) {
      const fields = steps[i]?.fields ?? [];
      if (fields.length && !(await trigger(fields, { shouldFocus: true }))) {
        setStep(i);
        return;
      }
    }
    setStep(target);
  };

  const onPickCover = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Please choose an image (JPG, PNG or WebP).');
    if (file.size > MAX_COVER_BYTES) return toast.error('Cover must be 10 MB or smaller.');
    setCoverPreview(URL.createObjectURL(file));
    try {
      const key = await upload.mutateAsync(file);
      set('coverKey', key);
    } catch (e) {
      setCoverPreview(null);
      set('coverKey', undefined);
      toast.error(errorMessage(e, 'Cover upload failed.'));
    }
  };

  const removeCover = () => {
    setCoverPreview(null);
    set('coverKey', undefined);
    upload.reset();
    if (fileRef.current) fileRef.current.value = '';
  };

  const addDeliverable = () => {
    const d = deliverableDraft.trim();
    if (!d) return;
    if (v.deliverables.includes(d)) return setDeliverableDraft('');
    if (v.deliverables.length >= 10) return toast.info('Up to 10 deliverables.');
    set('deliverables', [...v.deliverables, d]);
    setDeliverableDraft('');
  };

  const addLocation = (name: string) => {
    const n = name.trim();
    if (!n || v.locations.includes(n)) return;
    set('locations', [...v.locations, n]);
    setLocationQuery('');
  };

  const toggleIn = <T extends string>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  const submit = (mode: 'draft' | 'publish') =>
    handleSubmit(
      async (values) => {
        setSubmitting(mode);
        try {
          const campaign = await create.mutateAsync(toInput(values));
          leavingRef.current = true;
          if (mode === 'publish') {
            try {
              await action.mutateAsync({ id: campaign.id, action: 'publish' });
              toast.success('Campaign published', { description: 'It may take a few minutes to pass review.' });
            } catch (e) {
              toast.error(`Saved as draft, but publishing failed: ${errorMessage(e)}`);
            }
          } else {
            toast.success('Draft saved');
          }
          router.push(routes.campaign(campaign.id));
        } catch (e) {
          toast.error(errorMessage(e));
          setSubmitting(null);
        }
      },
      (errs) => {
        const firstStep = steps.findIndex((s) => s.fields.some((f) => errs[f]));
        if (firstStep >= 0) setStep(firstStep);
        toast.error('Please fix the highlighted fields.');
      },
    )();

  const current = steps[step] ?? steps[0]!;
  const isLast = step === steps.length - 1;

  return (
    <div className="space-y-5">
      <PageHeader
        backHref={routes.campaigns}
        title="New campaign"
        subtitle={`Step ${step + 1} of ${steps.length} · ${current.title}`}
        actions={
          <>
            <PillButton
              size="sm"
              variant="secondary"
              trailingIcon={null}
              leadingIcon={<Sparkles />}
              className="hidden md:inline-flex"
              onClick={() => setAskOpen(true)}
            >
              Ask Velvet Pitch to build it
            </PillButton>
            <CircleIconButton
              label="Ask Velvet Pitch to build it"
              icon={<Sparkles />}
              className="md:hidden"
              onClick={() => setAskOpen(true)}
            />
          </>
        }
      />

      <ol className="-my-2 flex gap-1.5 overflow-x-auto py-2 scrollbar-none" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s.title} className="min-w-16 flex-1">
            <button
              type="button"
              onClick={() => void goTo(i)}
              aria-current={i === step ? 'step' : undefined}
              className="group flex w-full min-w-16 flex-col gap-1.5 text-left"
            >
              <span
                className={cn(
                  'h-1.5 w-full rounded-pill transition-colors',
                  i < step ? 'bg-primary' : i === step ? 'bg-accent' : 'bg-surface-muted',
                )}
              />
              <span
                className={cn(
                  'hidden truncate text-caption md:block',
                  i === step ? 'font-semibold text-on-surface' : 'text-on-surface-variant group-hover:text-on-surface',
                )}
              >
                {i + 1}. {s.title}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <GlassCard radius="xl" padding="lg" className="min-w-0">
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!isLast) void next();
            }}
            className="space-y-6"
          >
            {step === 0 ? (
              <div className="space-y-4">
                {pages.length ? (
                  <PillSelect
                    label="Publish under page"
                    hint="Creators see this page as the author of the campaign."
                    value={v.pageId ?? ''}
                    onChange={(e) => set('pageId', e.target.value || undefined)}
                    options={pages.map((p) => ({ value: p.id, label: p.name }))}
                  />
                ) : null}
                <h2 className="text-h2 text-on-surface">What kind of campaign?</h2>
                {(['paid', 'barter'] as const).map((t) => {
                  const active = v.type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set('type', t)}
                      className={cn(
                        'flex w-full items-center gap-4 rounded-card bg-surface-solid p-5 text-left ring-2 transition-[box-shadow,transform] active:scale-[0.99]',
                        active ? 'ring-primary' : 'ring-transparent hover:ring-outline',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-14 shrink-0 items-center justify-center rounded-full [&_svg]:size-6',
                          t === 'paid' ? 'bg-success-soft text-success' : 'bg-barter-soft text-barter',
                        )}
                      >
                        {t === 'paid' ? <IndianRupee /> : <ArrowLeftRight />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-title text-on-surface">{t === 'paid' ? 'Paid' : 'Barter'}</span>
                        <span className="mt-0.5 block text-body text-on-surface-variant">{agencyFeeText[t]}</span>
                      </span>
                      <span
                        aria-hidden
                        className={cn(
                          'flex size-7 shrink-0 items-center justify-center rounded-full border-2',
                          active ? 'border-primary bg-primary text-on-primary' : 'border-outline',
                        )}
                      >
                        {active ? <Check className="size-4" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {step === 1 ? (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-h2 text-on-surface">Campaign basics</h2>
                  <PillButton size="sm" variant="secondary" trailingIcon={null} leadingIcon={<Sparkles />} onClick={() => setAiOpen(true)}>
                    ✨ Write with AI
                  </PillButton>
                </div>
                <PillInput
                  label="Campaign title"
                  required
                  placeholder="e.g. Monsoon skincare launch"
                  maxLength={120}
                  error={errors.title?.message}
                  {...register('title')}
                />

                <div>
                  <SectionLabel>Content type</SectionLabel>
                  <SegmentedPills<ContentType>
                    ariaLabel="Content type"
                    value={v.contentType}
                    onChange={(c) => set('contentType', c)}
                    options={contentTypeOptions}
                  />
                </div>

                <div>
                  <SectionLabel hint={`${v.deliverables.length}/10`}>Deliverables</SectionLabel>
                  <PillInput
                    aria-label="Add deliverable"
                    placeholder="e.g. 1 Reel (30–45s)"
                    value={deliverableDraft}
                    maxLength={80}
                    onChange={(e) => setDeliverableDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addDeliverable();
                      }
                    }}
                    trailing={<CircleIconButton label="Add deliverable" icon={<Plus />} variant="ink" size="md" onClick={addDeliverable} />}
                  />
                  {v.deliverables.length > 0 ? (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {v.deliverables.map((d) => (
                        <li key={d} className="inline-flex h-10 items-center gap-2 rounded-pill bg-chip pl-4 pr-1.5 text-label text-on-surface">
                          {d}
                          <button
                            type="button"
                            aria-label={`Remove ${d}`}
                            onClick={() => set('deliverables', v.deliverables.filter((x) => x !== d))}
                            className="flex size-7 items-center justify-center rounded-full bg-surface-solid/70 hover:bg-surface-solid"
                          >
                            <X className="size-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <FieldError message={errors.deliverables?.message} />
                </div>

                <div>
                  <SectionLabel hint="16:9 · up to 10 MB">Cover image</SectionLabel>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    id="campaign-cover"
                    onChange={(e) => void onPickCover(e.target.files?.[0])}
                  />
                  {coverPreview ? (
                    <div className="relative aspect-video w-full overflow-hidden rounded-media bg-surface-muted">
                      <img src={coverPreview} alt="Cover preview" className="absolute inset-0 size-full object-cover" />
                      {upload.isPending ? (
                        <div className="absolute inset-x-4 bottom-4 rounded-pill bg-surface-solid/80 p-1 backdrop-blur">
                          <div
                            className="h-2 rounded-pill bg-primary transition-[width]"
                            style={{ width: `${Math.round(upload.progress * 100)}%` }}
                            role="progressbar"
                            aria-valuenow={Math.round(upload.progress * 100)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label="Upload progress"
                          />
                        </div>
                      ) : null}
                      <div className="absolute right-3 top-3 flex gap-2">
                        {v.coverKey ? (
                          <span className="inline-flex h-8 items-center gap-1 rounded-pill bg-success px-3 text-caption font-semibold text-white">
                            <Check className="size-3.5" /> Uploaded
                          </span>
                        ) : null}
                        <CircleIconButton label="Remove cover" icon={<Trash2 />} variant="solid" size="sm" onClick={removeCover} />
                      </div>
                    </div>
                  ) : (
                    <label
                      htmlFor="campaign-cover"
                      className="flex aspect-video w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-media border-2 border-dashed border-outline bg-surface-muted text-on-surface-variant transition-colors hover:border-accent hover:text-on-surface"
                    >
                      <ImagePlus className="size-8" />
                      <span className="text-label">Upload a cover</span>
                      <span className="text-caption">Optional — we’ll use a category cover otherwise</span>
                    </label>
                  )}
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-6">
                <h2 className="text-h2 text-on-surface">Budget & slots</h2>
                <PillInput
                  label={v.type === 'paid' ? 'Budget per creator' : 'Product value per creator'}
                  required
                  prefix="₹"
                  inputMode="decimal"
                  placeholder="5,000"
                  error={errors.amount?.message}
                  hint={v.type === 'paid' ? 'Paid to each creator after their post goes live.' : 'Declared retail value of the product/service each creator receives.'}
                  {...register('amount')}
                />
                <div>
                  <SectionLabel hint={`${v.slots} creator${v.slots === 1 ? '' : 's'}`}>Creator slots</SectionLabel>
                  <Slider label="Creator slots" value={v.slots} min={1} max={100} onValueChange={(n) => set('slots', n)} />
                </div>
                <div className="rounded-card bg-surface-solid p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-body text-on-surface-variant">
                      {v.type === 'paid' ? 'Creator budget' : 'Product value'} × {v.slots}
                    </span>
                    <span className="text-title tabular text-on-surface">{formatPaise(subtotal)}</span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-3">
                    <span className="text-body text-on-surface-variant">
                      Agency fee ({Math.round(feeLo * 100)}–{Math.round(feeHi * 100)}%)
                    </span>
                    <span className="text-body tabular text-on-surface">
                      {formatPaise(Math.round(subtotal * feeLo))} – {formatPaise(Math.round(subtotal * feeHi))}
                    </span>
                  </div>
                  <p className="mt-3 text-caption text-on-surface-variant">
                    Estimate excludes GST. Final fee is confirmed on your invoice.
                  </p>
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-6">
                <h2 className="text-h2 text-on-surface">Who should apply?</h2>
                <div>
                  <SectionLabel hint="Optional">Category</SectionLabel>
                  {lookups.isPending ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <FilterChips
                      ariaLabel="Category"
                      options={(lookups.data?.categories ?? []).map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))}
                      selected={v.category ? [v.category] : []}
                      onToggle={(k) => set('category', v.category === k ? undefined : k)}
                    />
                  )}
                </div>
                <div>
                  <SectionLabel>Follower tiers</SectionLabel>
                  <FilterChips<CreatorTier>
                    ariaLabel="Follower tiers"
                    options={tierOptions.map((t) => ({
                      value: t.value,
                      label: (
                        <span>
                          {t.label} <span className="opacity-60">{t.hint}</span>
                        </span>
                      ),
                    }))}
                    selected={v.tiers as CreatorTier[]}
                    onToggle={(t) => set('tiers', toggleIn(v.tiers as CreatorTier[], t))}
                  />
                  <FieldError message={errors.tiers?.message} />
                </div>
                <div>
                  <SectionLabel hint="Any if none selected">Languages</SectionLabel>
                  {lookups.isPending ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <FilterChips
                      ariaLabel="Languages"
                      options={(lookups.data?.languages ?? []).map((l) => ({ value: l.code, label: l.label }))}
                      selected={v.languages}
                      onToggle={(code) => set('languages', toggleIn(v.languages, code))}
                    />
                  )}
                </div>
                <div>
                  <SectionLabel hint="Any if none selected">Locations</SectionLabel>
                  <PillInput
                    aria-label="Search cities"
                    placeholder="Search a city or type a state / region"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addLocation(citySuggestions[0] ?? locationQuery);
                      }
                    }}
                    trailing={
                      <CircleIconButton
                        label="Add location"
                        icon={<Plus />}
                        variant="ink"
                        size="md"
                        disabled={!locationQuery.trim()}
                        onClick={() => addLocation(locationQuery)}
                      />
                    }
                  />
                  {v.locations.length > 0 ? (
                    <FilterChips
                      className="mt-3"
                      ariaLabel="Selected locations"
                      removable
                      options={v.locations.map((l) => ({ value: l, label: l }))}
                      selected={v.locations}
                      onToggle={(l) => set('locations', v.locations.filter((x) => x !== l))}
                    />
                  ) : null}
                  {citySuggestions.length > 0 ? (
                    <FilterChips
                      className="mt-3"
                      size="sm"
                      ariaLabel="City suggestions"
                      options={citySuggestions.map((n) => ({ value: n, label: n }))}
                      selected={[]}
                      onToggle={addLocation}
                    />
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <div>
                    <SectionLabel hint={v.minEngagement > 0 ? `${v.minEngagement.toFixed(1)}%` : 'Any'}>Min engagement</SectionLabel>
                    <Slider
                      label="Minimum engagement rate"
                      value={v.minEngagement}
                      min={0}
                      max={15}
                      step={0.5}
                      onValueChange={(n) => set('minEngagement', n)}
                    />
                  </div>
                  <PillInput
                    label="Min followers"
                    inputMode="numeric"
                    placeholder="e.g. 10000"
                    error={errors.minFollowers?.message}
                    hint={v.minFollowers && /^\d+$/.test(v.minFollowers) ? `${formatCount(Number(v.minFollowers))} followers` : 'Optional'}
                    {...register('minFollowers')}
                  />
                </div>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="space-y-6">
                <h2 className="text-h2 text-on-surface">Deadline & guidelines</h2>
                <PillInput
                  label="Application deadline"
                  type="date"
                  required
                  min={todayIst(1)}
                  max={todayIst(365)}
                  error={errors.deadline?.message}
                  {...register('deadline')}
                />
                <PillTextarea
                  label="Guidelines & T&Cs"
                  required
                  rows={8}
                  maxLength={5000}
                  placeholder="What creators must include, brand dos & don’ts, hashtags, review process, usage rights…"
                  error={errors.guidelines?.message}
                  hint={`${v.guidelines.trim().length} characters`}
                  {...register('guidelines')}
                />
                <Banner tone="warning" title="Keep it on-platform">
                  Phone numbers, emails, WhatsApp/Telegram links and UPI IDs are automatically removed from guidelines.
                </Banner>
              </div>
            ) : null}

            {step === 5 ? (
              <div className="space-y-5">
                <h2 className="text-h2 text-on-surface">Review & launch</h2>
                <dl className="divide-y divide-outline/70 rounded-card bg-surface-solid px-5">
                  {[
                    ['Type', <TypeBadge key="t" type={v.type} />],
                    ['Title', v.title || '—'],
                    ['Content type', titleCase(v.contentType)],
                    ['Deliverables', v.deliverables.join(', ') || '—'],
                    ['Cover', v.coverKey ? 'Uploaded' : 'Category default'],
                    [v.type === 'paid' ? 'Budget / creator' : 'Value / creator', paise ? formatPaise(paise) : '—'],
                    ['Slots', String(v.slots)],
                    ['Category', categoryLabel(v.category)],
                    ['Tiers', v.tiers.map((t) => tierLabel(t as CreatorTier)).join(', ')],
                    ['Languages', v.languages.map(languageLabel).join(', ') || 'Any'],
                    ['Locations', v.locations.join(', ') || 'Anywhere in India'],
                    ['Min engagement', v.minEngagement > 0 ? `${v.minEngagement.toFixed(1)}%` : 'Any'],
                    ['Min followers', v.minFollowers ? formatCount(Number(v.minFollowers)) : 'Any'],
                    ['Deadline', formatDate(v.deadline)],
                  ].map(([k, val]) => (
                    <div key={String(k)} className="flex items-start gap-4 py-3">
                      <dt className="w-36 shrink-0 text-body text-on-surface-variant">{k}</dt>
                      <dd className="min-w-0 flex-1 break-words text-body font-medium text-on-surface">{val}</dd>
                    </div>
                  ))}
                </dl>
                <div className="rounded-card bg-surface-solid p-5">
                  <p className="text-label text-on-surface">Guidelines</p>
                  <p className="mt-1 whitespace-pre-line text-body text-on-surface-variant">{v.guidelines}</p>
                </div>
                <Banner tone="info">Published campaigns are reviewed by Velvet Pitch before going live to creators.</Banner>
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center">
              {step > 0 ? (
                <PillButton variant="secondary" trailingIcon={null} onClick={back} className="sm:w-40" disabled={!!submitting}>
                  Back
                </PillButton>
              ) : null}
              <div className="flex-1" />
              {isLast ? (
                <>
                  <PillButton
                    variant="secondary"
                    trailingIcon={<Save />}
                    loading={submitting === 'draft'}
                    disabled={!!submitting}
                    onClick={() => void submit('draft')}
                  >
                    Save draft
                  </PillButton>
                  <PillButton
                    trailingIcon={<Rocket />}
                    loading={submitting === 'publish'}
                    disabled={!!submitting}
                    onClick={() => void submit('publish')}
                  >
                    Publish campaign
                  </PillButton>
                </>
              ) : (
                <PillButton type="submit" className="sm:min-w-56" disabled={step === 1 && upload.isPending}>
                  Continue
                </PillButton>
              )}
            </div>
          </form>
        </GlassCard>

        <aside className="hidden lg:block">
          <GlassCard radius="xl" className="sticky top-6 space-y-4" title="Summary" description="Updates as you go">
            <div className="relative aspect-video overflow-hidden rounded-media bg-surface-muted">
              {coverPreview ? (
                <img src={coverPreview} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <div className="absolute inset-0 bg-[linear-gradient(135deg,var(--accent-soft),var(--secondary-soft))]" />
              )}
              <TypeBadge type={v.type} className="absolute left-3 top-3" />
            </div>
            <p className="line-clamp-2 text-title text-on-surface">{v.title || 'Untitled campaign'}</p>
            <div className="space-y-2 text-body">
              <div className="flex justify-between gap-3">
                <span className="text-on-surface-variant">Per creator</span>
                <span className="tabular text-on-surface">{paise ? formatPaise(paise) : '—'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-on-surface-variant">Slots</span>
                <span className="tabular text-on-surface">{v.slots}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-on-surface-variant">Est. subtotal</span>
                <span className="tabular font-semibold text-on-surface">{formatPaise(subtotal)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-on-surface-variant">Deadline</span>
                <span className="text-on-surface">{formatDate(v.deadline)}</span>
              </div>
            </div>
          </GlassCard>
        </aside>
      </div>

      <AskVelvetSheet open={askOpen} onOpenChange={setAskOpen} />
      <AiBriefSheet
        open={aiOpen}
        onOpenChange={setAiOpen}
        category={v.category}
        amount={v.amount}
        onApply={(b) => {
          if (b.title) set('title', b.title.slice(0, 120));
          if ((contentValues as readonly string[]).includes(b.contentType)) set('contentType', b.contentType as FormValues['contentType']);
          const d = b.deliverables.split(/\n+/).map((x) => x.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 10);
          if (d.length) set('deliverables', d);
          if (b.guidelines) set('guidelines', b.guidelines.slice(0, 5000));
          if (b.suggestedSlots) set('slots', Math.min(100, Math.max(1, Math.round(b.suggestedSlots))));
          if (b.category && !v.category) set('category', b.category);
        }}
      />
    </div>
  );
}
