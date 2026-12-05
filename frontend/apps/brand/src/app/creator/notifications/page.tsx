'use client';

import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from '@velvet/api-client';
import { EmptyState, ErrorState, PageHeader, PillButton, SegmentedPills, SkeletonList, cn, formatRelative } from '@velvet/ui';
import { Bell } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { creatorDeepLink } from '@/lib/routes';

export default function CreatorNotificationsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const q = useNotifications({ unread: filter === 'unread' ? true : undefined, pageSize: 40 });
  const read = useMarkNotificationRead();
  const readAll = useMarkAllNotificationsRead();
  const list = q.data?.data ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        align="start"
        title="Notifications"
        actions={
          (q.data?.unread ?? 0) > 0 ? (
            <PillButton size="sm" variant="secondary" trailingIcon={null} loading={readAll.isPending} onClick={() => readAll.mutate()}>
              Mark all read
            </PillButton>
          ) : undefined
        }
      />
      <SegmentedPills
        ariaLabel="Notification filter"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'unread', label: 'Unread', count: q.data?.unread },
        ]}
      />
      {q.isPending ? (
        <SkeletonList rows={5} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : list.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState image="emptyNotifications" title="You're all caught up" description="Updates about your applications and payouts land here." />
        </div>
      ) : (
        <ul className="stagger-in grid grid-cols-1 gap-2">
          {list.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => {
                  if (!n.read) read.mutate(n.id);
                  const to = creatorDeepLink(n.deepLink);
                  if (to) router.push(to);
                }}
                className={cn('glass press flex w-full items-start gap-3 rounded-card p-4 text-left transition-transform hover:-translate-y-0.5', !n.read && 'ring-1 ring-accent/40')}
              >
                <span className="relative mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Bell className="size-4" />
                  {!n.read ? <span className="pop-in absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-live" aria-label="Unread" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-label font-semibold text-on-surface">{n.title}</span>
                  <span className="block text-body text-on-surface-variant">{n.body}</span>
                </span>
                <span className="shrink-0 text-caption text-on-surface-variant">{formatRelative(n.at)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
