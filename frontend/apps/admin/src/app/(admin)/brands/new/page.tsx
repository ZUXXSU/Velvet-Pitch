'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLookups, useOnboardBrand } from '@velvet/api-client';
import { Banner, GlassCard, PageHeader, PillButton, PillInput, PillSelect, PillTextarea, SectionTitle, SwitchRow, toast } from '@velvet/ui';
import { Building2, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { RequirePermission, useCan } from '@/components/guards';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const opt = (s: z.ZodString) => s.optional().or(z.literal(''));

const schema = z.object({
  name: z.string().trim().min(2, 'Enter the brand name').max(120),
  legalName: opt(z.string().trim().max(200)),
  gstin: opt(
    z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Invalid GSTIN'),
  ),
  category: z.string().min(2, 'Pick a category'),
  city: opt(z.string().trim().max(80)),
  state: opt(z.string().trim().max(80)),
  website: opt(z.string().trim().url('Enter a full URL, e.g. https://brand.in')),
  about: opt(z.string().trim().max(2000)),
  billingEmail: opt(z.string().trim().email('Enter a valid email')),
  ownerName: opt(z.string().trim().min(2).max(80)),
  ownerEmail: z.string().trim().email('Enter the owner’s work email'),
  verified: z.boolean(),
});
type Values = z.infer<typeof schema>;

const blank = (v?: string) => (v && v.trim() ? v.trim() : undefined);

function NewBrandView() {
  const router = useRouter();
  const can = useCan();
  const lookups = useLookups();
  const onboard = useOnboardBrand();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', legalName: '', gstin: '', category: '', city: '', state: '', website: '', about: '', billingEmail: '', ownerName: '', ownerEmail: '', verified: false },
  });
  const e = form.formState.errors;
  const cities = lookups.data?.cities ?? [];
  const states = [...new Set(cities.map((c) => c.state))].sort();

  const submit = form.handleSubmit((v) =>
    onboard.mutate(
      {
        name: v.name.trim(),
        legalName: blank(v.legalName),
        gstin: blank(v.gstin)?.toUpperCase(),
        category: v.category,
        city: blank(v.city),
        state: blank(v.state),
        website: blank(v.website),
        about: blank(v.about),
        billingEmail: blank(v.billingEmail),
        owner: { name: blank(v.ownerName), email: v.ownerEmail.trim() },
        verified: can(P.brandVerify) ? v.verified : undefined,
      },
      {
        onSuccess: (b) => {
          toast.success(`${b.name} onboarded`, { description: 'An invite was sent to the owner.' });
          router.replace(routes.brand(b.id));
        },
        onError: (err) => form.setError('root', { message: errorMessage(err) }),
      },
    ),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader align="start" backHref={routes.brands} title="Onboard a brand" subtitle="Create the workspace and invite its owner." />
      <form onSubmit={submit} noValidate>
        <GlassCard radius="xl" padding="lg" className="space-y-6">
          {e.root?.message ? <Banner tone="danger">{e.root.message}</Banner> : null}
          <SectionTitle title="Company" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PillInput label="Brand name" leadingIcon={<Building2 />} required error={e.name?.message} {...form.register('name')} />
            <PillInput label="Legal name" error={e.legalName?.message} {...form.register('legalName')} />
            <PillInput label="GSTIN" placeholder="27ABCDE1234F1Z5" className="uppercase" error={e.gstin?.message} {...form.register('gstin')} />
            <PillSelect
              label="Category"
              required
              placeholder="Select category"
              options={(lookups.data?.categories ?? []).map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))}
              error={e.category?.message}
              {...form.register('category')}
            />
            <PillSelect label="State" placeholder="Select state" options={states.map((s) => ({ value: s, label: s }))} {...form.register('state')} />
            <PillSelect
              label="City"
              placeholder="Select city"
              options={cities.filter((c) => !form.watch('state') || c.state === form.watch('state')).map((c) => ({ value: c.name, label: c.name }))}
              {...form.register('city')}
            />
            <PillInput label="Website" type="url" placeholder="https://" error={e.website?.message} {...form.register('website')} />
            <PillInput label="Billing email" type="email" error={e.billingEmail?.message} {...form.register('billingEmail')} />
          </div>
          <PillTextarea label="About" rows={3} error={e.about?.message} {...form.register('about')} />
          <SectionTitle title="Owner" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PillInput label="Owner name" error={e.ownerName?.message} {...form.register('ownerName')} />
            <PillInput label="Owner work email" type="email" required leadingIcon={<Mail />} error={e.ownerEmail?.message} {...form.register('ownerEmail')} />
          </div>
          {can(P.brandVerify) ? (
            <Controller
              control={form.control}
              name="verified"
              render={({ field }) => (
                <SwitchRow title="Mark as verified" description="Only if GSTIN and documents were checked offline" checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
          ) : null}
          <PillButton type="submit" fullWidth loading={onboard.isPending}>
            Create brand & send invite
          </PillButton>
        </GlassCard>
      </form>
    </div>
  );
}

export default function NewBrandPage() {
  return (
    <RequirePermission permission={P.brandCreate}>
      <NewBrandView />
    </RequirePermission>
  );
}
