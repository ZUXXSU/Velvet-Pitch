'use client';

import { useUnreadMessages, useUnreadNotificationCount } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  CircleIconButton,
  FloatingPillNav,
  VelvetLoader,
  VelvetLogo,
  ThemeToggle,
  circleIconButtonClass,
  type PillNavItem,
  PageTransition,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { BarChart3, Bell, MessageCircle, Compass, Crown, Gem, Gift, Home, Medal, Rocket, Trophy, LayoutTemplate, LogOut, Megaphone, Receipt, Search, Settings, UserRound, Users, UsersRound, Store, ShieldAlert, Palette, ShieldCheck, BadgeCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { PageSwitcher } from '@/components/page-switcher';
import { BrandSwitcher } from '@/components/brand-switcher';
import { EnforcementNotice } from '@/features/trust/enforcement-notice';
import { PaywallHost } from '@/features/growth/paywall-host';
import { PendingReferral } from '@/features/growth/redeem-referral';
import { routes } from '@/lib/routes';

function activeKeyFor(pathname: string | null): string | null {
  const seg = (pathname ?? '/').split('/').filter(Boolean)[0];
  return seg ?? null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const unread = useUnreadNotificationCount();
  const unreadMessages = useUnreadMessages('brand');
  const activeKey = activeKeyFor(pathname);

  const items: PillNavItem[] = [
    { key: 'dashboard', href: routes.dashboard, label: t('dashboard'), icon: Home },
    { key: 'campaigns', href: routes.campaigns, label: t('campaigns'), icon: Megaphone },
    { key: 'applicants', href: routes.applicants, label: t('applicants'), icon: Users },
    { key: 'feed', href: routes.feed, label: t('feed'), icon: Compass },
    { key: 'messages', href: routes.messages, label: 'Messages', icon: MessageCircle, badge: unreadMessages, railOnly: true },
    { key: 'reports', href: routes.reports, label: t('reports'), icon: BarChart3, railOnly: true },
    { key: 'pages', href: routes.myPages, label: t('pages'), icon: LayoutTemplate, railOnly: true },
    { key: 'boosts', href: routes.boosts, label: 'Boosts', icon: Rocket, railOnly: true },
    { key: 'gems', href: routes.gems, label: 'Gems', icon: Gem, railOnly: true },
    { key: 'notifications', href: routes.notifications, label: t('notifications'), icon: Bell, badge: unread, railOnly: true },
    { key: 'team', href: routes.team, label: t('team'), icon: UsersRound, railOnly: true },
    { key: 'billing', href: routes.billing, label: t('billing'), icon: Receipt, railOnly: true },
    { key: 'settings', href: routes.settings, label: t('settings'), icon: Settings },
  ];

  const onLogout = async () => {
    await logout();
    router.replace(routes.login);
  };

  return (
    <div className="relative min-h-dvh">
      <FloatingPillNav
        items={items}
        activeKey={activeKey}
        ariaLabel={t('primary')}
        railHeader={
          <Link href={routes.dashboard} aria-label="Velvet Pitch home" className="mb-1 block rounded-full">
            <VelvetLogo size={44} showText={false} />
          </Link>
        }
        railFooter={
          <>
            <ThemeToggle variant="icon" iconVariant="solid" size="md" />
            <CircleIconButton label={t('logout')} icon={<LogOut />} variant="solid" size="md" onClick={onLogout} />
          </>
        }
      />

      <div className="mx-auto w-full max-w-[1320px] px-5 pb-36 pt-4 lg:pb-12 lg:pl-[124px] lg:pr-8 lg:pt-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link href={routes.dashboard} className="min-w-0 shrink lg:hidden" aria-label="Velvet Pitch home">
            <VelvetLogo size={36} compact />
          </Link>
          <div className="hidden min-w-0 lg:block">
            <p className="text-caption text-on-surface-variant">Signed in as</p>
            <p className="truncate text-label text-on-surface">{user?.name}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link href={routes.search()} aria-label={t('search')} className={circleIconButtonClass('muted', 'lg')}>
              <Search className="size-[22px]" />
            </Link>
            <BrandSwitcher />
            <PageSwitcher />
            <Link href={routes.messages} aria-label="Messages" className={circleIconButtonClass('muted', 'lg', 'lg:hidden')}>
              <MessageCircle className="size-[22px]" />
              {unreadMessages > 0 ? (<span className="pop-in absolute right-2 top-2 min-w-4 rounded-full bg-live px-1 text-center text-[10px] font-bold leading-4 text-white ring-2 ring-white" aria-label={` unread messages`}>{unreadMessages > 99 ? '99+' : unreadMessages}</span>) : null}
            </Link>
            <Link
              href={routes.notifications}
              aria-label={t('notifications')}
              className={circleIconButtonClass('muted', 'lg', 'lg:hidden')}
            >
              <Bell className="size-[22px]" />
              {unread > 0 ? (
                <span className="pop-in absolute right-3 top-3 size-2.5 rounded-full bg-live ring-2 ring-white shadow-[0_0_8px_var(--live)]" aria-label={`${unread} unread`} />
              ) : null}
            </Link>
            <ActionMenu
              label="Account"
              icon={<Avatar src={user?.avatarUrl} name={user?.name} size={44} />}
              variant="ghost"
              items={[
                { key: 'settings', label: t('settings'), icon: <Settings />, onSelect: () => router.push(routes.settings) },
                { key: 'pages', label: t('pages'), icon: <LayoutTemplate />, onSelect: () => router.push(routes.myPages) },
                { key: 'find-creators', label: 'Find creators', icon: <Search />, onSelect: () => router.push(routes.findCreators) },
                { key: 'saved-searches', label: 'Saved searches', icon: <Bell />, onSelect: () => router.push(routes.savedSearches) },
                { key: 'showcase', label: 'Collab showcase', icon: <Trophy />, onSelect: () => router.push(routes.showcase) },
                { key: 'plans', label: 'Plans', icon: <Crown />, onSelect: () => router.push(routes.plans) },
                { key: 'gems', label: 'Gem shop', icon: <Gem />, onSelect: () => router.push(routes.gems) },
                { key: 'boosts', label: 'Boosts', icon: <Rocket />, onSelect: () => router.push(routes.boosts) },
                { key: 'sponsored', label: 'Sponsored results', icon: <BarChart3 />, onSelect: () => router.push(routes.sponsored) },
                { key: 'referrals', label: 'Referrals', icon: <Gift />, onSelect: () => router.push(routes.referrals) },
                { key: 'rewards', label: 'Rewards', icon: <Trophy />, onSelect: () => router.push(routes.rewards) },
                { key: 'leaderboard', label: 'Leaderboard', icon: <Medal />, onSelect: () => router.push(routes.leaderboard) },
                { key: 'referral-board', label: 'Referral leaderboard', icon: <Gift />, onSelect: () => router.push(routes.referralLeaderboard) },
                { key: 'notification-settings', label: 'Notification settings', icon: <Bell />, onSelect: () => router.push(routes.notificationSettings) },
                { key: 'reports', label: t('reports'), icon: <BarChart3 />, onSelect: () => router.push(routes.reports) },
                { key: 'roi', label: 'ROI analytics', icon: <BarChart3 />, onSelect: () => router.push(routes.roi) },
                { key: 'templates', label: 'Campaign templates', icon: <LayoutTemplate />, onSelect: () => router.push(routes.templates) },
                { key: 'agency', label: 'Agency access', icon: <UserRound />, onSelect: () => router.push(routes.agencyAccess) },
                { key: 'team', label: t('team'), icon: <UserRound />, onSelect: () => router.push(routes.team) },
                { key: 'billing', label: t('billing'), icon: <Receipt />, onSelect: () => router.push(routes.billing) },
                { key: 'protection', label: 'Payment protection', icon: <ShieldCheck />, onSelect: () => router.push(routes.protection) },
                { key: 'trust-verify', label: 'Verify business', icon: <BadgeCheck />, onSelect: () => router.push(routes.trustVerify) },
                { key: 'store', label: 'Store & wallet', icon: <Store />, onSelect: () => router.push(routes.store) },
                { key: 'account-status', label: 'Account status', icon: <ShieldAlert />, onSelect: () => router.push(routes.accountStatus) },
                { key: 'appearance', label: 'Appearance', icon: <Palette />, onSelect: () => router.push(routes.appearance) },
                { key: 'logout', label: t('logout'), icon: <LogOut />, destructive: true, onSelect: () => void onLogout() },
              ]}
            />
          </div>
        </div>
        <EnforcementNotice />
        <main id="main">
          <PageTransition>{children}</PageTransition>
        </main>
        <PendingReferral />
        <PaywallHost plansHref={routes.plans} />
      </div>
    </div>
  );
}

export function PageLoading() {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center" aria-busy>
      <VelvetLoader size={72} />
    </div>
  );
}
