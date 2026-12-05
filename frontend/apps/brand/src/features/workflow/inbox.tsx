'use client';

import { useInbox, type WorkflowSide } from '@velvet/api-client';
import { Avatar, CountBadge, EmptyState, ErrorState, GlassCard, PageHeader, PillInput, Skeleton, formatDateTime } from '@velvet/ui';
import { Ban, MessageCircle, Search, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

export function Inbox({ side, threadHref }: { side: WorkflowSide; threadHref: (id: string) => string }) {
  const inbox = useInbox(side);
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const all = inbox.data?.data ?? [];
    const needle = q.trim().toLowerCase();
    return needle ? all.filter((c) => `${c.counterpartName} ${c.campaignTitle}`.toLowerCase().includes(needle)) : all;
  }, [inbox.data, q]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader title="Messages" subtitle="Chats open once a collaboration is shortlisted" align="start" />
      <PillInput aria-label="Search conversations" placeholder="Search by name or campaign" leadingIcon={<Search className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} />
      {inbox.isLoading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-card" />
          ))}
        </div>
      ) : inbox.isError ? (
        <GlassCard>
          <ErrorState error={inbox.error} onRetry={() => void inbox.refetch()} />
        </GlassCard>
      ) : rows.length === 0 ? (
        <GlassCard>
          <EmptyState image="emptySearch" title="No conversations yet" description="When a brand shortlists a creator, a private chat opens here." />
        </GlassCard>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((c, i) => (
            <li key={c.id} className="fade-up" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <Link href={threadHref(c.id)} className="block rounded-card focus-visible:outline-2">
                <GlassCard padding="sm" interactive className="flex items-center gap-3">
                  <Avatar src={c.counterpartAvatarUrl} name={c.counterpartName} size={48} kind={side === 'creator' ? 'brand' : 'creator'} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className={`truncate text-label ${c.unread ? 'font-bold text-on-surface' : 'text-on-surface'}`}>{c.counterpartName}</p>
                      {c.blocked ? <Ban className="size-3.5 shrink-0 text-danger" aria-label="Blocked" /> : null}
                      {!c.masked ? <ShieldCheck className="size-3.5 shrink-0 text-success" aria-label="Hired" /> : null}
                    </div>
                    <p className="truncate text-caption text-on-surface-variant">{c.campaignTitle}</p>
                    <p className={`truncate text-body ${c.unread ? 'text-on-surface' : 'text-on-surface-variant'}`}>{c.lastMessage ?? 'Say hello 👋'}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-caption text-on-surface-variant">{c.lastMessageAt ? formatDateTime(c.lastMessageAt) : ''}</span>
                    {c.unread ? <CountBadge count={c.unread} /> : <MessageCircle className="size-4 text-on-surface-variant" aria-hidden />}
                  </div>
                </GlassCard>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
