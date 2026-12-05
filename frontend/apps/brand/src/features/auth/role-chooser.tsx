'use client';

import type { Session } from '@velvet/api-client';
import { Avatar, cn } from '@velvet/ui';
import { ChevronRight, Sparkles } from 'lucide-react';
import { routes } from '@/lib/routes';

export type Destination = { key: string; label: string; caption: string; to: string; brandId?: string; switchTo?: boolean; avatar?: string | null };

export function destinations(s: Session): Destination[] {
  const out: Destination[] = [];
  if (s.roles.includes('creator')) {
    out.push({ key: 'creator', label: s.creator?.name ?? s.user.name, caption: 'Creator · discover, apply and get paid', to: routes.creator.home, avatar: s.creator?.avatarUrl });
  }
  for (const m of s.brandMemberships) {
    if (m.status && m.status !== 'active') continue;
    out.push({
      key: `brand:${m.brandId}`,
      label: m.name,
      caption: `Brand · ${m.role.replace('_', ' ')}${m.pages.length ? ` · ${m.pages.length} page${m.pages.length > 1 ? 's' : ''}` : ''}`,
      to: routes.dashboard,
      brandId: m.brandId,
      switchTo: !m.active,
      avatar: m.logoUrl,
    });
  }
  return out;
}

export function autoDestination(s: Session): string | null {
  const d = destinations(s);
  if (d.length === 1 && !d[0]!.switchTo) return d[0]!.to;
  if (d.length === 0) return s.roles.includes('brand') ? routes.dashboard : routes.creator.home;
  return null;
}

export function RoleChooser({ options, busyKey, onChoose }: { options: Destination[]; busyKey?: string | null; onChoose: (d: Destination) => void }) {
  return (
    <ul aria-label="Your spaces" className="stagger-in grid grid-cols-1 gap-3">
      {options.map((o) => (
        <li key={o.key}>
          <button
            type="button"
            onClick={() => onChoose(o)}
            disabled={!!busyKey}
            aria-busy={busyKey === o.key}
            className={cn(
              'glass press flex w-full items-center gap-4 rounded-card p-4 text-left transition-transform hover:-translate-y-0.5 disabled:opacity-60',
              busyKey === o.key && 'ring-2 ring-accent',
            )}
          >
            <Avatar src={o.avatar} name={o.label} size={52} kind={o.brandId ? 'brand' : 'creator'} ring />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-title text-on-surface">{o.label}</span>
              <span className="block text-caption capitalize text-on-surface-variant">{o.caption}</span>
            </span>
            {o.brandId ? <ChevronRight className="size-5 text-on-surface-variant" /> : <Sparkles className="size-5 text-accent" />}
          </button>
        </li>
      ))}
    </ul>
  );
}
