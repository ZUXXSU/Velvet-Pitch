'use client';

import { useAdminBrandDetail, useAdminCampaigns, useUpdateAdminBrand, useVerifyBrand, type AdminBrand } from '@velvet/api-client';
import {
  Avatar,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  GlassCard,
  ImageWithFallback,
  PageHeader,
  PillButton,
  PillInput,
  PillTextarea,
  Sheet,
  SkeletonCard,
  StatusChip,
  TypeBadge,
  categoryCover,
  formatCount,
  formatDate,
  formatPaise,
  formatRelative,
  pillButtonClass,
  toast,
} from '@velvet/ui';
import { BadgeCheck, Pencil, Plus, ScrollText } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { KeyValue, KeyValueGrid } from '@/features/shared/kv';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

function BrandView() {
  const id = useIdParam();
  const can = useCan();
  const brand = useAdminBrandDetail(id);
  const campaigns = useAdminCampaigns({ brandId: id ?? undefined, pageSize: 50, sort: '-createdAt' });
  const verify = useVerifyBrand();
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  if (!id) return <GlassCard><EmptyState image="emptySearch" title="No brand selected" /></GlassCard>;
  if (brand.isPending) return <div className="space-y-4"><SkeletonCard media lines={3} /><SkeletonCard lines={6} /></div>;
  if (brand.isError || !brand.data) {
    return (
      <GlassCard>
        <ErrorState error={brand.error} onRetry={() => void brand.refetch()} />
      </GlassCard>
    );
  }
  const b = brand.data;
  const team = b.team ?? [];
  const list = campaigns.data?.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        backHref={routes.brands}
        title={b.name}
        subtitle={`${b.category} · joined ${formatDate(b.createdAt)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {can(P.auditRead) ? (
              <Link href={routes.auditFor('brand', b.id)} className={pillButtonClass({ size: 'md', variant: 'secondary' })}>
                <ScrollText className="mr-1.5 size-4" /> Audit
              </Link>
            ) : null}
            {can(P.brandUpdate) ? (
              <PillButton size="md" variant="secondary" trailingIcon={<Pencil />} onClick={() => setEditOpen(true)}>
                Edit
              </PillButton>
            ) : null}
            {can(P.brandVerify) && !b.verified ? (
              <PillButton size="md" trailingIcon={<BadgeCheck />} onClick={() => setVerifyOpen(true)}>
                Verify brand
              </PillButton>
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <GlassCard padding="none" radius="xl" className="overflow-hidden">
            <div className="relative h-32 w-full">
              <ImageWithFallback src={b.coverUrl} fallback={categoryCover(b.category)} alt="" fill />
            </div>
            <div className="flex items-end gap-4 p-5">
              <Avatar src={b.logoUrl} name={b.name} kind="brand" category={b.category} size={80} ring className="-mt-14" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="min-w-0 break-words text-h2 text-on-surface">{b.name}</h2>
                  <StatusChip status={b.verified ? 'verified' : 'pending'} label={b.verified ? `Verified${b.verifiedAt ? ` ${formatDate(b.verifiedAt)}` : ''}` : 'Not verified'} size="sm" />
                  {b.status && b.status !== 'active' ? <StatusChip status={b.status} size="sm" /> : null}
                </div>
                {b.about ? <p className="mt-1 line-clamp-2 text-body text-on-surface-variant">{b.about}</p> : null}
              </div>
            </div>
            <div className="border-t border-outline/60 p-5">
              <KeyValueGrid>
                <KeyValue label="Legal name" value={b.legalName} />
                <KeyValue label="GSTIN" value={b.gstin ? <span className="font-mono">{b.gstin}</span> : '—'} />
                <KeyValue label="Location" value={[b.city, b.state].filter(Boolean).join(', ') || '—'} />
                <KeyValue
                  label="Website"
                  value={
                    b.website ? (
                      <a href={b.website} target="_blank" rel="noopener noreferrer" className="text-accent-text hover:underline">
                        {b.website.replace(/^https?:\/\//, '')}
                      </a>
                    ) : (
                      '—'
                    )
                  }
                />
                <KeyValue label="Billing email" value={b.billingEmail} />
                <KeyValue label="Campaigns" value={`${formatCount(b.liveCampaignsCount ?? b.liveCampaigns)} live · ${formatCount(b.campaignsCount)} total`} />
              </KeyValueGrid>
            </div>
          </GlassCard>

          <GlassCard
            title="Campaigns"
            actions={
              can(P.campaignCreate) ? (
                <Link href={routes.newCampaign(b.id)} className={pillButtonClass({ size: 'sm' })}>
                  <Plus className="mr-1 size-4" /> On behalf
                </Link>
              ) : null
            }
          >
            {campaigns.isPending ? (
              <SkeletonCard lines={4} className="bg-transparent shadow-none" />
            ) : list.length ? (
              <ul className="divide-y divide-outline/60">
                {list.map((c) => (
                  <li key={c.id}>
                    <Link href={routes.campaign(c.id)} className="flex items-center gap-3 py-3 hover:opacity-80">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-label text-on-surface">{c.title}</p>
                        <p className="truncate text-caption text-on-surface-variant">
                          {c.slotsFilled}/{c.slots} slots · {formatCount(c.applicantsCount)} applicants · due {formatDate(c.deadline)}
                        </p>
                      </div>
                      <span className="hidden text-caption tabular text-on-surface-variant sm:inline">
                        {formatPaise(c.type === 'paid' ? c.budgetPaise : c.productValuePaise)}
                      </span>
                      <TypeBadge type={c.type} />
                      <StatusChip status={c.status} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact image="emptyCampaigns" title="No campaigns yet" />
            )}
          </GlassCard>
        </div>

        <GlassCard title="Members" description={`${formatCount(b.membersCount ?? b.members ?? team.length)} people`}>
          {team.length ? (
            <ul className="divide-y divide-outline/60">
              {team.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-3">
                  <Avatar name={m.name ?? m.email} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-label text-on-surface">{m.name ?? m.email}</p>
                    <p className="truncate text-caption text-on-surface-variant">
                      {m.email}
                      {m.lastActiveAt ? ` · active ${formatRelative(m.lastActiveAt)}` : ''}
                    </p>
                  </div>
                  <StatusChip status="active" label={m.role.replace(/_/g, ' ')} size="sm" />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact image="emptyApplicants" title="No members yet" description="The owner invite may still be pending." />
          )}
        </GlassCard>
      </div>

      <ConfirmDialog
        open={verifyOpen}
        onOpenChange={setVerifyOpen}
        title={`Verify ${b.name}?`}
        description="Confirm the GSTIN and company documents were checked. Verified brands get a badge visible to creators."
        confirmLabel="Verify"
        loading={verify.isPending}
        onConfirm={() =>
          verify.mutate(b.id, {
            onSuccess: () => {
              toast.success('Brand verified');
              setVerifyOpen(false);
              void brand.refetch();
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
      <EditBrandSheet open={editOpen} onOpenChange={setEditOpen} brand={b} onSaved={() => void brand.refetch()} />
    </div>
  );
}

function EditBrandSheet({
  open,
  onOpenChange,
  brand,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  brand: AdminBrand & { legalName?: string; billingEmail?: string };
  onSaved: () => void;
}) {
  const update = useUpdateAdminBrand();
  const [form, setForm] = useState({ name: '', legalName: '', website: '', about: '', billingEmail: '' });
  useEffect(() => {
    if (open)
      setForm({
        name: brand.name,
        legalName: brand.legalName ?? '',
        website: brand.website ?? '',
        about: brand.about ?? '',
        billingEmail: brand.billingEmail ?? '',
      });
  }, [open, brand]);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = () =>
    update.mutate(
      {
        id: brand.id,
        body: {
          name: form.name.trim(),
          legalName: form.legalName.trim() || null,
          website: form.website.trim() || null,
          about: form.about.trim() || null,
          billingEmail: form.billingEmail.trim() || null,
        } as unknown as Partial<AdminBrand>,
      },
      {
        onSuccess: () => {
          toast.success('Brand updated');
          onSaved();
          onOpenChange(false);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit brand"
      footer={
        <PillButton fullWidth loading={update.isPending} disabled={form.name.trim().length < 2} onClick={save}>
          Save changes
        </PillButton>
      }
    >
      <div className="space-y-4">
        <PillInput label="Brand name" value={form.name} onChange={set('name')} />
        <PillInput label="Legal name" value={form.legalName} onChange={set('legalName')} />
        <PillInput label="Website" type="url" value={form.website} onChange={set('website')} />
        <PillInput label="Billing email" type="email" value={form.billingEmail} onChange={set('billingEmail')} />
        <PillTextarea label="About" rows={4} value={form.about} onChange={set('about')} />
      </div>
    </Sheet>
  );
}

export default function BrandViewPage() {
  return (
    <RequirePermission permission={P.brandRead}>
      <BrandView />
    </RequirePermission>
  );
}
