'use client';

import type { NetworkActor } from '@velvet/api-client';
import { Avatar, titleCase } from '@velvet/ui';
import { BadgeCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { routes } from '@/lib/routes';

export function actorHref(a: NetworkActor): string {
  return a.kind === 'creator' ? routes.creatorPublic(a.handle ?? '') : routes.publicPage(a.slug ?? '');
}

export function ActorRow({ actor, trailing, onNavigate }: { actor: NetworkActor; trailing?: ReactNode; onNavigate?: () => void }) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-card bg-surface-muted/60 p-2.5">
      <Link href={actorHref(actor)} onClick={onNavigate} className="press flex min-w-0 flex-1 items-center gap-3">
        <Avatar src={actor.avatarUrl} name={actor.name} size={40} kind={actor.kind === 'page' ? 'brand' : 'creator'} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1 text-label font-semibold text-on-surface">
            <span className="truncate">{actor.name}</span>
            {actor.verified ? <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-accent" /> : null}
          </span>
          <span className="block truncate text-caption text-on-surface-variant">
            {actor.kind === 'creator' ? `@${actor.handle ?? ''}` : 'Brand'}
            {actor.category ? ` · ${titleCase(actor.category)}` : ''}
            {actor.city ? ` · ${actor.city}` : ''}
          </span>
        </span>
      </Link>
      {trailing}
    </li>
  );
}

export function ActorCard({ actor, badge }: { actor: NetworkActor; badge?: ReactNode }) {
  return (
    <Link
      href={actorHref(actor)}
      className="press card-solid flex w-36 shrink-0 snap-start flex-col items-center gap-2 rounded-card-xl p-3 text-center transition-transform hover:-translate-y-0.5"
    >
      <span className="relative">
        <Avatar src={actor.avatarUrl} name={actor.name} size={64} kind={actor.kind === 'page' ? 'brand' : 'creator'} ring />
        {badge ? <span className="absolute -right-1 -top-1">{badge}</span> : null}
      </span>
      <span className="flex w-full min-w-0 items-center justify-center gap-1 text-label font-semibold text-on-surface">
        <span className="truncate">{actor.name}</span>
        {actor.verified ? <BadgeCheck aria-label="Verified" className="size-3.5 shrink-0 text-accent" /> : null}
      </span>
      <span className="w-full truncate text-caption text-on-surface-variant">
        {actor.category ? titleCase(actor.category) : actor.kind === 'page' ? 'Brand' : `@${actor.handle ?? ''}`}
        {actor.city ? ` · ${actor.city}` : ''}
      </span>
    </Link>
  );
}

export function ActorRail({ title, actors, action }: { title: string; actors: NetworkActor[]; action?: ReactNode }) {
  if (!actors.length) return null;
  return (
    <section aria-label={title} className="fade-up min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-title text-on-surface">{title}</h2>
        {action}
      </div>
      <div className="stagger-in -mb-6 flex snap-x gap-3 overflow-x-auto pb-6 pt-6 [scrollbar-width:none]">
        {actors.map((a) => (
          <ActorCard key={`${a.kind}-${a.id}`} actor={a} />
        ))}
      </div>
    </section>
  );
}
