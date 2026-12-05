'use client';

import { useCreatorProfile, useLookups, useUpdateCreatorProfile } from '@velvet/api-client';
import {
  Avatar,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SkeletonCard,
  SparkleBurst,
  StatTile,
  TrustBadge,
  formatCount,
  formatPercent,
  paiseToRupees,
  pillButtonClass,
  rupeesToPaise,
  toast,
} from '@velvet/ui';
import { Eye, Heart, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { PathToVerified } from '@/features/trust/path-to-verified';
import { tierLabel } from '@/lib/labels';
import { routes } from '@/lib/routes';
import { CreatorProfileExtras } from '@/features/profile/creator-profile-extras';
import { ShareButton } from '@/features/profile/share-button';
import Link from 'next/link';

export default function CreatorProfilePage() {
  const q = useCreatorProfile();
  const lookups = useLookups();
  const update = useUpdateCreatorProfile();
  const [v, setV] = useState({ name: '', bio: '', category: '', city: '', rate: '' });
  const [burst, setBurst] = useState(0);
  const p = q.data;

  useEffect(() => {
    if (p) setV({ name: p.name, bio: p.bio ?? '', category: p.category, city: p.city ?? '', rate: p.ratePaise ? String(paiseToRupees(p.ratePaise)) : '' });
  }, [p]);

  if (q.isPending) return <SkeletonCard media lines={6} />;
  if (q.isError || !p) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;

  const save = () =>
    update.mutate(
      { name: v.name.trim(), bio: v.bio.trim() || null, category: v.category, city: v.city.trim(), ratePaise: v.rate ? rupeesToPaise(v.rate) : null },
      {
        onSuccess: () => {
          setBurst((n) => n + 1);
          toast.success('Profile saved');
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        align="start"
        title="Profile"
        subtitle="How brands see you. Your contact details always stay private."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={routes.creatorPublic(p.handle)} className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
              View public profile
            </Link>
            <ShareButton path={routes.creatorPublic(p.handle)} title={`${p.name} on Velvet Pitch`} />
          </div>
        }
      />
      <GlassCard radius="xl" padding="lg" className="fade-up flex flex-wrap items-center gap-4">
        <span className="pop-in">
          <Avatar src={p.avatarUrl} name={p.name} size={88} ring premium={p.premium} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-h2 text-on-surface">{p.name}</h2>
          <p className="truncate text-label text-on-surface-variant">
            {p.handle} · {tierLabel(p.tier)}
          </p>
        </div>
        <TrustBadge score={p.trustScore} band={p.trustBand} />
      </GlassCard>
      <div className="stagger-in grid grid-cols-3 gap-3">
        <StatTile icon={<Users />} label="Followers" value={formatCount(p.followers)} />
        <StatTile icon={<Heart />} label="Engagement" value={formatPercent(p.engagementRate)} />
        <StatTile icon={<Eye />} label="Avg views" value={formatCount(p.avgViews)} />
      </div>
      <PathToVerified side="creator" />
      <CreatorProfileExtras profile={p} />
      <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
        <PillInput label="Name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <PillTextarea label="Bio" rows={4} maxLength={600} value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <PillSelect
            label="Category"
            value={v.category}
            onChange={(e) => setV({ ...v, category: e.target.value })}
            options={(lookups.data?.categories ?? []).map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))}
          />
          <PillInput label="City" value={v.city} onChange={(e) => setV({ ...v, city: e.target.value })} />
        </div>
        <PillInput label="Base rate per post" prefix="₹" inputMode="decimal" value={v.rate} onChange={(e) => setV({ ...v, rate: e.target.value })} />
        <div className="relative flex justify-end">
          <SparkleBurst trigger={burst} />
          <PillButton loading={update.isPending} onClick={save}>
            Save profile
          </PillButton>
        </div>
      </GlassCard>
    </div>
  );
}
