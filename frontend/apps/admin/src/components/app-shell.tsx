'use client';

import { useAdminOverview } from '@velvet/api-client';
import { ActionMenu, Avatar, CircleIconButton, PageTransition, VelvetLogo, ThemeToggle, cn } from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, Settings, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { activeNavKey, navGroups, type NavGroup } from '@/lib/nav';
import { normalizeOverview } from '@/lib/overview';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const COLLAPSE_KEY = 'velvet.admin.railCollapsed';

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

function RailNav({
  groups,
  activeKey,
  collapsed,
  badges,
  onNavigate,
}: {
  groups: NavGroup[];
  activeKey: string | null;
  collapsed: boolean;
  badges: Record<string, number>;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Admin navigation" className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.key} className="flex flex-col gap-1">
          {!collapsed ? <p className="px-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">{g.label}</p> : null}
          {g.items.map((item) => {
            const active = item.key === activeKey;
            const Icon = item.icon;
            const badge = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={onNavigate}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group icon-3d relative flex items-center gap-3 rounded-pill transition-colors duration-150',
                  collapsed ? 'mx-auto size-12 justify-center' : 'h-11 pl-1.5 pr-3',
                  active ? 'glass-rose chip-pop depth-1' : 'text-on-surface hover:bg-[var(--glass-fill-strong)]',
                )}
              >
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full',
                    active ? 'bg-transparent' : 'glass-flat shadow-none',
                  )}
                >
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                {!collapsed ? <span className="min-w-0 flex-1 truncate text-label">{item.label}</span> : <span className="sr-only">{item.label}</span>}
                {badge > 0 ? (
                  <span
                    className={cn(
                      'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular',
                      active ? 'bg-white text-accent-text' : 'glass-rose shadow-[0_1px_3px_rgb(0_0_0/0.12)]',
                      collapsed && 'absolute -right-0.5 -top-0.5 h-5',
                      !collapsed && 'h-5',
                    )}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, hasPermission } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState('');
  const overview = useAdminOverview();
  const activeKey = activeNavKey(pathname);

  useEffect(() => {
    setCollapsed(readCollapsed());
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        window.localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
      }
      return !c;
    });
  };

  const groups = useMemo(
    () =>
      navGroups
        .map((g) => ({ ...g, items: g.items.filter((i) => !i.permission || hasPermission(i.permission)) }))
        .filter((g) => g.items.length > 0),
    [hasPermission],
  );

  const badges = normalizeOverview(overview.data).counts;

  const onLogout = async () => {
    await logout();
    router.replace(routes.login);
  };

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    if (hasPermission(P.creatorRead)) router.push(`${routes.creators}?q=${encodeURIComponent(q)}`);
    else if (hasPermission(P.brandRead)) router.push(`${routes.brands}?q=${encodeURIComponent(q)}`);
    else if (hasPermission(P.campaignRead)) router.push(`${routes.campaigns}?q=${encodeURIComponent(q)}`);
  };

  const canSearch = hasPermission(P.creatorRead) || hasPermission(P.brandRead) || hasPermission(P.campaignRead);

  return (
    <div className="relative min-h-dvh">
      <aside
        className={cn(
          'glass-strong depth-3 fixed inset-y-3 left-3 z-40 hidden flex-col rounded-[36px] py-4 transition-[width] duration-200 md:flex',
          collapsed ? 'w-[76px]' : 'w-[76px] xl:w-[248px]',
        )}
      >
        <div className={cn('mb-4 flex items-center px-3', collapsed ? 'justify-center' : 'justify-center xl:justify-between xl:px-4')}>
          <Link href={routes.overview} aria-label="Velvet Pitch Admin home" className="rounded-full">
            <VelvetLogo size={40} showText={false} />
          </Link>
          {!collapsed ? (
            <span className="font-brand hidden px-1 py-1 text-[26px] leading-[1.35] text-on-surface xl:inline">Velvet Pitch <span className="font-sans text-caption font-semibold">Admin</span></span>
          ) : null}
        </div>
        <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto px-3 py-3">
          <div className={cn(collapsed ? '' : 'xl:hidden')}>
            <RailNav groups={groups} activeKey={activeKey} collapsed badges={badges} />
          </div>
          {!collapsed ? (
            <div className="hidden xl:block">
              <RailNav groups={groups} activeKey={activeKey} collapsed={false} badges={badges} />
            </div>
          ) : null}
        </div>
        <div className="mt-3 hidden justify-center px-3 xl:flex">
          <button
            type="button"
            onClick={toggleCollapsed}
            className="glass press glint relative inline-flex size-11 items-center justify-center rounded-full text-on-surface"
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          >
            {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
        </div>
      </aside>

      {drawer ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" aria-label="Close navigation" className="fade-in absolute inset-0 bg-[rgb(43_15_32/0.32)] backdrop-blur-[3px]" onClick={() => setDrawer(false)} />
          <div className="glass-strong depth-3 absolute inset-y-3 left-3 flex w-[260px] flex-col rounded-[32px] !bg-[var(--glass-fill-solid)] py-4 animate-[vp-drawer-in_var(--dur-spring)_var(--ease-spring)]">
            <div className="mb-4 flex items-center justify-between px-4">
              <VelvetLogo size={36} showText={false} />
              <button
                type="button"
                onClick={() => setDrawer(false)}
                aria-label="Close navigation"
                className="glass press glint relative inline-flex size-10 items-center justify-center rounded-full text-on-surface"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto px-3 py-3">
              <RailNav groups={groups} activeKey={activeKey} collapsed={false} badges={badges} onNavigate={() => setDrawer(false)} />
            </div>
          </div>
        </div>
      ) : null}

      <div className={cn('min-w-0 px-4 pb-12 pt-3 md:pl-[100px] md:pr-6', collapsed ? '' : 'xl:pl-[272px]')}>
        <header className="glass-strong depth-2 sticky top-3 z-30 mb-6 flex items-center gap-2 rounded-pill p-1.5">
          <CircleIconButton label="Open navigation" icon={<Menu />} variant="ghost" size="md" className="md:hidden" onClick={() => setDrawer(true)} />
          {canSearch ? (
            <form onSubmit={onSearch} role="search" className="flex min-w-0 flex-1 items-center gap-2 rounded-pill bg-surface-solid px-4 shadow-[inset_0_1px_2px_rgba(43,15,32,0.06),0_0_0_1px_var(--outline)] focus-within:ring-2 focus-within:ring-accent/50">
              <Search className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search creators, handles, brands…"
                aria-label="Search"
                className="h-11 min-w-0 flex-1 bg-transparent text-body text-on-surface outline-none placeholder:text-on-surface-variant"
              />
            </form>
          ) : (
            <div className="flex-1" />
          )}
          <span className="glass-edge hidden items-center gap-1.5 rounded-pill bg-success-soft px-3 py-1.5 text-caption font-medium text-success lg:inline-flex">
            <ShieldCheck className="size-3.5" /> MFA session
          </span>
          <ThemeToggle variant="icon" iconVariant="ghost" size="md" />
          <ActionMenu
            label="Account"
            variant="ghost"
            size="md"
            icon={<Avatar src={user?.avatarUrl} name={user?.name} size={40} />}
            items={[
              {
                key: 'who',
                label: (
                  <span className="flex flex-col">
                    <span className="text-label text-on-surface">{user?.name}</span>
                    <span className="text-caption text-on-surface-variant">{user?.adminRoles.map((r) => r.replace(/_/g, ' ')).join(', ') || 'Staff'}</span>
                  </span>
                ),
                onSelect: () => router.push(routes.settings),
              },
              { key: 'settings', label: 'Settings', icon: <Settings />, onSelect: () => router.push(routes.settings) },
              { key: 'logout', label: 'Sign out', icon: <LogOut />, destructive: true, onSelect: () => void onLogout() },
            ]}
          />
        </header>
        <main id="main" className="mx-auto w-full max-w-[1440px]">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
