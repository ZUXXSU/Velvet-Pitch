'use client';

import type { Mention } from '@velvet/api-client';
import Link from 'next/link';
import { Fragment } from 'react';
import { routes } from '@/lib/routes';

const TOKEN = /(^|[^a-z0-9_@])@([a-z0-9][a-z0-9._-]{1,59})/gi;

export function mentionHref(m: Pick<Mention, 'type' | 'key'>): string {
  return m.type === 'page' ? routes.publicPage(m.key) : routes.creatorPublic(m.key);
}

export function RichText({ text, mentions, className }: { text: string; mentions: Mention[]; className?: string }) {
  const map = new Map(mentions.map((m) => [m.key.toLowerCase(), m]));
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const start = (match.index ?? 0) + match[1]!.length;
    const raw = match[2]!;
    const key = raw.toLowerCase().replace(/[._-]+$/, '');
    const m = map.get(key);
    if (!m) continue;
    parts.push(text.slice(last, start));
    parts.push(
      <Link key={`${start}-${key}`} href={mentionHref(m)} className="font-semibold text-accent-text hover:underline" title={m.name}>
        @{key}
      </Link>,
    );
    last = start + 1 + key.length;
  }
  parts.push(text.slice(last));
  return (
    <p className={className ?? 'whitespace-pre-line break-words text-body text-on-surface'}>
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </p>
  );
}
