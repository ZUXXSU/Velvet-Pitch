'use client';

import { useStoreOrders, useSubscription, useSubscriptionActions } from '@velvet/api-client';
import {
  ConfirmDialog,
  GlassCard,
  PillButton,
  SectionTitle,
  SegmentedPills,
  SkeletonCard,
  StatusChip,
  formatDate,
  formatPaise,
  toast,
} from '@velvet/ui';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { periods } from './money';

export function SubscriptionPanel() {
  const sub = useSubscription();
  const orders = useStoreOrders();
  const { cancel, resume, pause } = useSubscriptionActions();
  const [confirm, setConfirm] = useState(false);
  const [cycles, setCycles] = useState<'1' | '2' | '3'>('1');
  const onErr = (e: unknown) => toast.error(errorMessage(e));

  if (sub.isPending) return <SkeletonCard lines={3} />;
  const s = sub.data;

  return (
    <div className="space-y-4">
      <GlassCard radius="xl" padding="lg" className="fade-up space-y-4" aria-label="Your subscription">
        <SectionTitle title="Your subscription" />
        {s ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-display text-h2 text-on-surface">{s.plan.name}</p>
              <StatusChip status={s.status} label={s.status.replace('_', ' ')} />
              <span className="text-label text-on-surface-variant">{periods.find((p) => p.value === s.period)?.label}</span>
            </div>
            <p className="text-body text-on-surface-variant">
              {s.status === 'trialing' && s.trialEndsAt
                ? `Trial ends ${formatDate(s.trialEndsAt)}`
                : s.status === 'paused' && s.pausedUntil
                  ? `Paused until ${formatDate(s.pausedUntil)}`
                  : s.cancelAtPeriodEnd
                    ? `Ends ${formatDate(s.currentPeriodEnd)}`
                    : `Renews ${formatDate(s.renewsAt ?? s.currentPeriodEnd)}`}
              {s.pendingChange ? ` · switching to ${s.pendingChange.planKey.replace(/_/g, ' ')} at period end` : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              {s.cancelAtPeriodEnd ? (
                <PillButton size="sm" trailingIcon={null} loading={resume.isPending} onClick={() => resume.mutate(undefined, { onError: onErr, onSuccess: () => toast.success('Subscription resumed') })}>
                  Resume
                </PillButton>
              ) : (
                <PillButton size="sm" variant="ghost" trailingIcon={null} onClick={() => setConfirm(true)}>
                  Cancel
                </PillButton>
              )}
              {s.status === 'active' && s.channel === 'web' ? (
                <span className="inline-flex items-center gap-2">
                  <SegmentedPills
                    ariaLabel="Pause cycles"
                    size="sm"
                    value={cycles}
                    onChange={setCycles}
                    options={[
                      { value: '1', label: '1' },
                      { value: '2', label: '2' },
                      { value: '3', label: '3' },
                    ]}
                  />
                  <PillButton
                    size="sm"
                    variant="secondary"
                    trailingIcon={null}
                    loading={pause.isPending}
                    onClick={() => pause.mutate(Number(cycles), { onError: onErr, onSuccess: () => toast.success('Subscription paused') })}
                  >
                    Pause
                  </PillButton>
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <p className="text-body text-on-surface-variant">You are on the free plan. Pick a plan below to unlock more.</p>
        )}
      </GlassCard>
      {orders.data?.data.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3" aria-label="Purchases">
          <SectionTitle title="Purchases & invoices" />
          <ul className="stagger-in space-y-2">
            {orders.data.data.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 rounded-card bg-surface-muted/60 p-3">
                <span className="min-w-0 flex-1 truncate text-label text-on-surface">{o.itemName}</span>
                <span className="text-caption text-on-surface-variant">{formatDate(o.paidAt ?? o.createdAt)}</span>
                <span className="tabular text-label font-semibold text-on-surface">{formatPaise(o.totalPaise)}</span>
                <StatusChip status={o.status} />
              </li>
            ))}
          </ul>
        </GlassCard>
      ) : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Cancel your subscription?"
        description="You keep every perk until the end of this billing period."
        confirmLabel="Cancel at period end"
        destructive
        loading={cancel.isPending}
        onConfirm={() =>
          cancel.mutate(undefined, {
            onSuccess: () => {
              setConfirm(false);
              toast.success('Subscription will end at period end');
            },
            onError: onErr,
          })
        }
      />
    </div>
  );
}
