'use client';

import { PUSH_CATEGORIES, useAdminPushOverview } from '@velvet/api-client';
import { ErrorState, GlassCard, PageHeader, SectionTitle, SkeletonList, StatTile, StatusChip, formatCount } from '@velvet/ui';
import { BellRing, Monitor, Smartphone } from 'lucide-react';

export function PushOverview() {
  const q = useAdminPushOverview();
  const d = q.data;
  const total = (d?.devices ?? []).reduce((a, r) => a + r.count, 0);
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Push notifications" subtitle="Providers, registered devices and delivery health." />
      {q.isPending ? (
        <SkeletonList rows={4} />
      ) : q.isError || !d ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : (
        <>
          <div className="stagger-in grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile icon={<BellRing />} label="Mode" value={d.mode === 'live' ? 'Live' : 'Log only'} hint={d.mode === 'log' ? 'No provider credentials set' : undefined} />
            {(['apns', 'fcm', 'webpush'] as const).map((p) => (
              <StatTile key={p} icon={p === 'webpush' ? <Monitor /> : <Smartphone />} label={p.toUpperCase()} value={d.providers[p] ? 'Configured' : 'Not set'} tone={d.providers[p] ? 'success' : 'neutral'} />
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <GlassCard className="fade-up">
              <SectionTitle className="mt-0" title={`Devices (${formatCount(total)})`} />
              <ul className="space-y-2">
                {d.devices.map((r) => (
                  <li key={`${r.provider}-${r.platform}`} className="flex justify-between text-body">
                    <span>
                      {r.provider} · {r.platform}
                    </span>
                    <span className="tabular font-semibold">{formatCount(r.count)}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
            <GlassCard className="fade-up">
              <SectionTitle className="mt-0" title="Deliveries, last 7 days" />
              <ul className="space-y-2">
                {d.deliveries7d.map((r) => (
                  <li key={r.status} className="flex items-center justify-between gap-2 text-body">
                    <StatusChip status={r.status} label={r.status.replace('_', ' ')} />
                    <span className="tabular font-semibold">{formatCount(r.count)}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
            <GlassCard className="fade-up">
              <SectionTitle className="mt-0" title="Category opt-outs" />
              <ul className="space-y-2">
                {PUSH_CATEGORIES.map((c) => (
                  <li key={c} className="flex justify-between text-body capitalize">
                    <span>{c}</span>
                    <span className="tabular font-semibold">{formatCount(d.optOuts[c] ?? 0)}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
          </div>
          <GlassCard className="fade-up space-y-1 text-caption text-on-surface-variant">
            <p>APNs: APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY, APNS_BUNDLE_ID, APNS_HOST.</p>
            <p>FCM: FCM_PROJECT_ID, FCM_CREDENTIALS. Web push: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.</p>
          </GlassCard>
        </>
      )}
    </div>
  );
}
