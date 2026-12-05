'use client';

import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications, type Notification, type NotificationType } from '@velvet/api-client';
import {
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  Pagination,
  PillButton,
  SegmentedPills,
  SkeletonList,
  cn,
  formatRelative,
  toast,
  toneClass,
  type Tone,
} from '@velvet/ui';
import {
  BadgeCheck,
  Bell,
  CheckCheck,
  Coins,
  FileBarChart,
  Megaphone,
  ReceiptText,
  ShieldCheck,
  Star,
  UserPlus,
  Wallet,
  XCircle,
  Clock,
  Heart,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsStringLiteral, useQueryState } from 'nuqs';
import { errorMessage } from '@/lib/errors';
import { deepLinkToRoute } from '@/lib/routes';

const PAGE_SIZE = 20;
const filters = ['all', 'unread'] as const;

const typeMeta: Record<NotificationType, { icon: LucideIcon; tone: Tone }> = {
  applicant: { icon: UserPlus, tone: 'info' },
  shortlisted: { icon: Star, tone: 'warning' },
  rejected: { icon: XCircle, tone: 'danger' },
  payout: { icon: Wallet, tone: 'success' },
  credits: { icon: Coins, tone: 'warning' },
  new_campaign: { icon: Megaphone, tone: 'accent' },
  reminder: { icon: Clock, tone: 'neutral' },
  invoice: { icon: ReceiptText, tone: 'barter' },
  report: { icon: FileBarChart, tone: 'info' },
  kyc: { icon: ShieldCheck, tone: 'success' },
  system: { icon: BadgeCheck, tone: 'neutral' },
  social: { icon: Heart, tone: 'accent' },
};

export default function NotificationsPage() {
  const router = useRouter();
  const [filter, setFilter] = useQueryState('filter', parseAsStringLiteral(filters).withDefault('all'));
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const list = useNotifications({ page, pageSize: PAGE_SIZE, unread: filter === 'unread' ? true : undefined });
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const items = list.data?.data ?? [];
  const total = list.data?.meta.total ?? 0;

  const open = (n: Notification) => {
    if (!n.read) markRead.mutate(n.id);
    const target = deepLinkToRoute(n.deepLink);
    if (target) router.push(target);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        align="start"
        title="Notifications"
        subtitle="Applicants, campaign updates, invoices and reports."
        actions={
          <PillButton
            size="md"
            variant="secondary"
            trailingIcon={<CheckCheck />}
            loading={markAll.isPending}
            disabled={items.length === 0}
            onClick={() =>
              markAll.mutate(undefined, {
                onSuccess: () => toast.success('All caught up'),
                onError: (e) => toast.error(errorMessage(e)),
              })
            }
          >
            Mark all read
          </PillButton>
        }
      />

      <SegmentedPills
        ariaLabel="Filter notifications"
        value={filter}
        onChange={(v) => {
          void setFilter(v);
          void setPage(null);
        }}
        options={[
          { value: 'all', label: 'All' },
          { value: 'unread', label: 'Unread' },
        ]}
      />

      <GlassCard padding="sm">
        {list.isPending ? (
          <SkeletonList rows={6} />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            image="emptyNotifications"
            title={filter === 'unread' ? 'You’re all caught up' : 'No notifications yet'}
            description="New applicants, live posts and invoices will show up here."
          />
        ) : (
          <ul className="divide-y divide-outline/50">
            {items.map((n) => {
              const meta = typeMeta[n.type] ?? { icon: Bell, tone: 'neutral' as Tone };
              const Icon = meta.icon;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => open(n)}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-card px-3 py-3.5 text-left transition-colors hover:bg-surface-muted',
                      !n.read && 'bg-accent-soft/30',
                    )}
                  >
                    <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-full', toneClass[meta.tone])}>
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-body text-on-surface', !n.read ? 'font-semibold' : 'font-medium')}>{n.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-caption text-on-surface-variant">{n.body}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-2">
                      <span className="text-caption text-on-surface-variant">{formatRelative(n.at)}</span>
                      {!n.read ? <span aria-label="Unread" className="size-2.5 rounded-full bg-accent" /> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {total > PAGE_SIZE ? (
          <Pagination
            className="border-t border-outline px-3 pt-3"
            page={page}
            totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
            total={total}
            pageSize={PAGE_SIZE}
            onPageChange={(p) => void setPage(p)}
          />
        ) : null}
      </GlassCard>
    </div>
  );
}
