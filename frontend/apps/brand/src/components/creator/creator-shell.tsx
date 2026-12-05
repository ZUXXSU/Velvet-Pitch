'use client';

import { useCreatorCredits, useUnreadMessages, useUnreadNotificationCount } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  CircleIconButton,
  FloatingPillNav,
  PageTransition,
  ThemeToggle,
  VelvetLogo,
  circleIconButtonClass,
  type PillNavItem,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
  MessageCircle,
  Compass,
  Crown,
  Gem,
  Gift,
  Medal,
  Rocket,
  Trophy,
  Hash,
  Heart,
  Images,
  LogOut,
  Receipt,
  Search,
  Settings,
  Share2,
  Sparkles,
  UserRound,
  Wallet,
  Store,
  ShieldCheck,
  ShieldAlert,
  FileText,
  Palette,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { routes } from '@/lib/routes';
import { EnforcementNotice } from '@/features/trust/enforcement-notice';
import { PaywallHost } from '@/features/growth/paywall-host';
import { PendingReferral } from '@/features/growth/redeem-referral';

function activeKeyFor(pathname: string | null): string {
  const seg = (pathname ?? '/').split('/').filter(Boolean)[1];
  if (!seg || seg === 'campaign') return 'discover';
  return seg;
}

export function CreatorShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const unread = useUnreadNotificationCount();
  const unreadMessages = useUnreadMessages('creator');
  const credits = useCreatorCredits();
  const c = routes.creator;

  const items: PillNavItem[] = [
    { key: 'discover', href: c.home, label: 'Discover', icon: Compass },
    { key: 'applications', href: c.applications, label: 'Applications', icon: BriefcaseBusiness },
    { key: 'messages', href: c.messages, label: 'Messages', icon: MessageCircle, badge: unreadMessages, railOnly: true },
    { key: 'analytics', href: c.analytics, label: 'Analytics', icon: BarChart3 },
    { key: 'payouts', href: c.payouts, label: 'Payouts', icon: Wallet },
    { key: 'notifications', href: c.notifications, label: 'Notifications', icon: Bell, badge: unread, railOnly: true },
    { key: 'portfolio', href: c.portfolio, label: 'Portfolio', icon: Images, railOnly: true },
    { key: 'hashtags', href: c.hashtags, label: 'Hashtags', icon: Hash, railOnly: true },
    { key: 'boosts', href: c.boosts, label: 'Boosts', icon: Rocket, railOnly: true },
    { key: 'gems', href: c.gems, label: 'Gems', icon: Gem, railOnly: true },
    { key: 'profile', href: c.profile, label: 'Profile', icon: UserRound },
  ];

  const onLogout = async () => {
    await logout();
    router.replace(routes.login);
  };

  return (
    <div className="relative min-h-dvh">
      <FloatingPillNav
        items={items}
        activeKey={activeKeyFor(pathname)}
        ariaLabel="Creator"
        railHeader={
          <Link href={c.home} aria-label="Velvet Pitch home" className="mb-1 block rounded-full">
            <VelvetLogo size={44} showText={false} />
          </Link>
        }
        railFooter={
          <>
            <ThemeToggle variant="icon" iconVariant="solid" size="md" />
            <CircleIconButton label="Log out" icon={<LogOut />} variant="solid" size="md" onClick={onLogout} />
          </>
        }
      />
      <div className="mx-auto w-full max-w-[1320px] px-5 pb-36 pt-4 lg:pb-12 lg:pl-[124px] lg:pr-8 lg:pt-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link href={c.home} className="min-w-0 shrink lg:hidden" aria-label="Velvet Pitch home">
            <VelvetLogo size={36} compact />
          </Link>
          <div className="hidden min-w-0 lg:block">
            <p className="text-caption text-on-surface-variant">Creator</p>
            <p className="truncate text-label text-on-surface">{user?.name}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {credits.data ? (
              <Link
                href={c.credits}
                title="Application credits · buy more"
                className="pearl hidden items-center gap-1 rounded-pill bg-chip px-3 py-2 text-label font-semibold tabular text-on-surface sm:inline-flex"
              >
                <Sparkles className="size-4 text-gold" /> {credits.data.balance}
              </Link>
            ) : null}
            <Link href={c.search()} aria-label="Search" className={circleIconButtonClass('muted', 'lg')}>
              <Search className="size-[22px]" />
            </Link>
            <Link href={c.messages} aria-label="Messages" className={circleIconButtonClass('muted', 'lg', 'lg:hidden')}>
              <MessageCircle className="size-[22px]" />
              {unreadMessages > 0 ? (<span className="pop-in absolute right-2 top-2 min-w-4 rounded-full bg-live px-1 text-center text-[10px] font-bold leading-4 text-white ring-2 ring-white" aria-label={` unread messages`}>{unreadMessages > 99 ? '99+' : unreadMessages}</span>) : null}
            </Link>
            <ActionMenu
              label="Account"
              icon={<Avatar src={user?.avatarUrl} name={user?.name} size={44} />}
              variant="ghost"
              items={[
                { key: 'plans', label: 'Plans', icon: <Crown />, onSelect: () => router.push(c.plans) },
                { key: 'gems', label: 'Gem shop', icon: <Gem />, onSelect: () => router.push(c.gems) },
                { key: 'credits', label: 'Buy credits', icon: <Sparkles />, onSelect: () => router.push(c.credits) },
                { key: 'boosts', label: 'Boost my profile', icon: <Rocket />, onSelect: () => router.push(c.boosts) },
                { key: 'referrals', label: 'Referrals', icon: <Gift />, onSelect: () => router.push(c.referrals) },
                { key: 'rewards', label: 'Rewards', icon: <Trophy />, onSelect: () => router.push(c.rewards) },
                { key: 'leaderboard', label: 'Leaderboard', icon: <Medal />, onSelect: () => router.push(c.leaderboard) },
                { key: 'referral-board', label: 'Referral leaderboard', icon: <Gift />, onSelect: () => router.push(c.referralLeaderboard) },
                { key: 'sponsored', label: 'Sponsored results', icon: <Rocket />, onSelect: () => router.push(c.sponsored) },
                { key: 'notification-settings', label: 'Notification settings', icon: <Bell />, onSelect: () => router.push(c.notificationSettings) },
                { key: 'profile', label: 'Profile', icon: <UserRound />, onSelect: () => router.push(c.profile) },
                { key: 'socials', label: 'Social accounts', icon: <Share2 />, onSelect: () => router.push(c.socials) },
                { key: 'portfolio', label: 'Portfolio', icon: <Images />, onSelect: () => router.push(c.portfolio) },
                { key: 'rate', label: 'Rate card', icon: <Receipt />, onSelect: () => router.push(c.rateCard) },
                { key: 'media-kit', label: 'Media kit', icon: <FileText />, onSelect: () => router.push(c.mediaKit) },
                { key: 'calendar', label: 'Content calendar', icon: <Bell />, onSelect: () => router.push(c.calendar) },
                { key: 'earnings', label: 'Earnings', icon: <Receipt />, onSelect: () => router.push(c.earnings) },
                { key: 'link-in-bio', label: 'Link in bio', icon: <Share2 />, onSelect: () => router.push(c.linkInBio) },
                { key: 'saved-searches', label: 'Saved searches', icon: <Bell />, onSelect: () => router.push(c.savedSearches) },
                { key: 'showcase', label: 'Collab showcase', icon: <Trophy />, onSelect: () => router.push(c.showcase) },
                { key: 'hashtags', label: 'Hashtag intel', icon: <Hash />, onSelect: () => router.push(c.hashtags) },
                { key: 'following', label: 'Following', icon: <Heart />, onSelect: () => router.push(c.following) },
                { key: 'notifications', label: 'Notifications', icon: <Bell />, onSelect: () => router.push(c.notifications) },
                { key: 'store', label: 'Store & wallet', icon: <Store />, onSelect: () => router.push(c.store) },
                { key: 'kyc', label: 'KYC', icon: <ShieldCheck />, onSelect: () => router.push(c.kyc) },
                { key: 'invoices', label: 'Invoices', icon: <FileText />, onSelect: () => router.push(c.invoices) },
                { key: 'protection', label: 'Payment protection', icon: <ShieldCheck />, onSelect: () => router.push(c.protection) },
                { key: 'account-status', label: 'Account status', icon: <ShieldAlert />, onSelect: () => router.push(c.accountStatus) },
                { key: 'appearance', label: 'Appearance', icon: <Palette />, onSelect: () => router.push(c.appearance) },
                { key: 'settings', label: 'Settings', icon: <Settings />, onSelect: () => router.push(c.settings) },
                { key: 'switch', label: 'Switch space', icon: <Sparkles />, onSelect: () => router.push(routes.space) },
                { key: 'logout', label: 'Log out', icon: <LogOut />, destructive: true, onSelect: () => void onLogout() },
              ]}
            />
          </div>
        </div>
        <EnforcementNotice />
        <main id="main">
          <PageTransition>{children}</PageTransition>
        </main>
        <PendingReferral />
      <PaywallHost plansHref={routes.creator.plans} />
      </div>
    </div>
  );
}
