'use client';

import { creatorToolsApi, usePublicBio } from '@velvet/api-client';
import { cn } from '@velvet/ui';
import { ExternalLink } from 'lucide-react';
import { FlairBadges } from './flair';

export const BIO_THEME_CLASS: Record<string, { wrap: string; link: string; label: string }> = {
  velvet: { wrap: 'glass', link: 'bg-surface/70 text-on-surface hover:bg-accent/10', label: 'Velvet' },
  noir: { wrap: 'bg-neutral-950 text-white', link: 'bg-white/10 text-white hover:bg-white/20', label: 'Noir' },
  rose_gold: { wrap: 'bg-linear-to-br from-rose-200 via-amber-100 to-rose-300 text-rose-950', link: 'bg-white/60 text-rose-950 hover:bg-white/80', label: 'Rose gold' },
  aurora: { wrap: 'bg-linear-to-br from-indigo-500 via-fuchsia-500 to-emerald-400 text-white', link: 'bg-white/20 text-white hover:bg-white/30', label: 'Aurora' },
  pearl: { wrap: 'bg-linear-to-br from-white to-slate-100 text-slate-900 ring-1 ring-slate-200', link: 'bg-white text-slate-900 shadow-sm hover:shadow-md', label: 'Pearl' },
};

export function BioLinksView({ theme, links, onOpen }: { theme: string; links: { id: string; title: string; url: string }[]; onOpen?: (id: string, url: string) => void }) {
  const t = BIO_THEME_CLASS[theme] ?? BIO_THEME_CLASS.velvet!;
  if (!links.length) return null;
  return (
    <div className={cn('fade-up space-y-2 rounded-3xl p-4', t.wrap)}>
      {links.map((l, i) => (
        <a
          key={l.id}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={(e) => {
            if (!onOpen) return;
            e.preventDefault();
            onOpen(l.id, l.url);
          }}
          style={{ animationDelay: `${i * 40}ms` }}
          className={cn('fade-up flex min-h-12 items-center justify-between gap-3 rounded-full px-5 py-3 text-label font-semibold transition-all hover:-translate-y-0.5', t.link)}
        >
          <span className="min-w-0 truncate">{l.title}</span>
          <ExternalLink className="size-4 shrink-0 opacity-70" aria-hidden />
        </a>
      ))}
    </div>
  );
}

export function PublicBioLinks({ handle }: { handle: string }) {
  const q = usePublicBio(handle);
  if (!q.data?.links.length) return null;
  return (
    <BioLinksView
      theme={q.data.theme}
      links={q.data.links}
      onOpen={(id, url) => {
        void creatorToolsApi.clickLink(id).catch(() => undefined);
        window.open(url, '_blank', 'noopener,noreferrer');
      }}
    />
  );
}

export function PublicFlairBadges({ handle }: { handle: string }) {
  const q = usePublicBio(handle);
  return <FlairBadges flair={q.data?.flair} />;
}
