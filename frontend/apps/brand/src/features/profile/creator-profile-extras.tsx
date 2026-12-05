'use client';

import { useCreatorReviews, useEntitlements, useKyc, usePortfolio, useSocials, type CreatorProfile, type KycStatus } from '@velvet/api-client';
import { EmptyState, GlassCard, SectionTitle, SkeletonCard, StatusChip, formatCount, pillButtonClass, titleCase } from '@velvet/ui';
import { Bookmark, Camera, ChevronRight, Crown, FileText, Flame, Gem, Gift, Heart, Palette, PlayCircle, Rocket, ShieldCheck, Store, UserRound } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ReviewsList } from '@/features/trust/reviews-list';
import { routes } from '@/lib/routes';
import { PortfolioGrid } from './portfolio-grid';

const kycLabel: Record<KycStatus, string> = {
  not_started: 'Not started',
  pending: 'Under review',
  verified: 'Verified',
  rejected: 'Action needed',
  skipped: 'Skipped',
};

function LinkRow({ href, icon, title, hint, trailing }: { href: string; icon: ReactNode; title: string; hint?: string; trailing?: ReactNode }) {
  return (
    <Link href={href} className="press flex min-w-0 items-center gap-3 rounded-card bg-surface-muted/60 p-3 [&_svg]:size-5">
      <span className="shrink-0 text-accent-text">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-label font-semibold text-on-surface">{title}</span>
        {hint ? <span className="block truncate text-caption text-on-surface-variant">{hint}</span> : null}
      </span>
      {trailing}
      <ChevronRight className="shrink-0 text-on-surface-variant" />
    </Link>
  );
}

export function CreatorProfileExtras({ profile }: { profile: CreatorProfile }) {
  const kyc = useKyc();
  const socials = useSocials();
  const portfolio = usePortfolio();
  const ents = useEntitlements();
  const reviews = useCreatorReviews(profile.id);
  const c = routes.creator;
  const kycStatus = kyc.data?.overallStatus ?? profile.kycStatus;
  const accounts = socials.data ?? profile.socials ?? [];
  const items = [...(portfolio.data ?? [])].sort((a, b) => a.position - b.position);

  const perks = [
    { href: c.plans, icon: <Crown />, title: 'Plans', hint: ents.data?.plan.name ?? 'Upgrade' },
    { href: c.gems, icon: <Gem />, title: 'Gems', hint: 'Shop & wallet' },
    { href: c.rewards, icon: <Flame />, title: 'Rewards', hint: 'Streak & missions' },
    { href: c.referrals, icon: <Gift />, title: 'Refer', hint: 'Earn 100 gems' },
    { href: c.boosts, icon: <Rocket />, title: 'Boosts', hint: 'Spotlight your profile' },
    { href: c.store, icon: <Store />, title: 'Store', hint: 'Wallet, plan & orders' },
  ];

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <LinkRow
          href={c.kyc}
          icon={<ShieldCheck />}
          title="KYC status"
          hint={kycLabel[kycStatus] ?? titleCase(kycStatus)}
          trailing={<StatusChip status={kycStatus} label={kycLabel[kycStatus]} />}
        />
        <LinkRow href={c.socials} icon={<Camera />} title="Social accounts" hint={`${accounts.filter((s) => s.connected).length} connected`} />
      </div>

      {accounts.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Social accounts" />
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {accounts.map((s) => {
              const Icon = s.platform === 'youtube' ? PlayCircle : Camera;
              return (
                <li key={s.platform} className="flex min-w-0 items-center gap-3 rounded-card bg-surface-muted/60 p-3">
                  <Icon className="size-5 shrink-0 text-accent-text" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label font-semibold text-on-surface">{s.username ? `@${s.username.replace(/^@/, '')}` : titleCase(s.platform)}</span>
                    <span className="block truncate text-caption text-on-surface-variant">
                      {titleCase(s.platform)}
                      {typeof s.followers === 'number' ? ` · ${formatCount(s.followers)} followers` : ''}
                    </span>
                  </span>
                  <StatusChip status={s.status} label={s.connected ? (s.status === 'reauth_required' ? 'Reconnect' : 'Connected') : 'Not connected'} />
                </li>
              );
            })}
          </ul>
        </GlassCard>
      ) : null}

      <section aria-label="Velvet perks" className="space-y-3">
        <SectionTitle title="Velvet perks" />
        <div className="stagger-in grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
          {perks.map((p) => (
            <LinkRow key={p.title} {...p} />
          ))}
        </div>
      </section>

      <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle title="Portfolio" />
          <Link href={c.portfolio} className={pillButtonClass({ variant: 'ghost', size: 'sm' })}>
            See all
          </Link>
        </div>
        {portfolio.isPending ? (
          <SkeletonCard lines={2} />
        ) : items.length ? (
          <PortfolioGrid items={items} limit={6} />
        ) : (
          <EmptyState
            compact
            image="emptySearch"
            title="No work yet"
            description="Add your best collaborations to stand out to brands."
            action={
              <Link href={c.portfolio} className={pillButtonClass({ size: 'sm' })}>
                Add portfolio item
              </Link>
            }
          />
        )}
      </GlassCard>

      <section aria-label="Reviews from brands" className="space-y-3">
        <SectionTitle title="Reviews from brands" />
        <ReviewsList query={reviews} canReply />
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <LinkRow href={`${c.home}?tab=saved`} icon={<Bookmark />} title="Saved opportunities" />
        <LinkRow href={c.following} icon={<Heart />} title="Following" />
        <LinkRow href={c.invoices} icon={<FileText />} title="Invoices" />
        <LinkRow href={c.accountStatus} icon={<UserRound />} title="Account status" />
        <LinkRow href={c.appearance} icon={<Palette />} title="Appearance" />
      </div>
    </>
  );
}
