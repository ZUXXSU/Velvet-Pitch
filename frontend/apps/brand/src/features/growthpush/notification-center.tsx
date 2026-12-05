'use client';

import {
  PUSH_CATEGORIES,
  usePushConfig,
  usePushDeliveries,
  usePushDevices,
  usePushPreferences,
  useRemovePushDevice,
  useTestPush,
  useUpdatePushPreferences,
  type PushCategory,
  type PushPreferencesInput,
} from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PillButton, PillInput, SectionTitle, SkeletonList, StatusChip, SwitchRow, formatRelative, toast } from '@velvet/ui';
import { Bell, BellRing, Briefcase, Heart, IndianRupee, Megaphone, MessageCircle, Moon, Monitor, Smartphone, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { errorMessage } from '@/lib/errors';
import { enableWebPush, webPushPermission } from './web-push';

const CATEGORY_META: Record<PushCategory, { title: string; description: string; icon: ReactNode }> = {
  applications: { title: 'Applications', description: 'Shortlists, decisions and new applicants.', icon: <Briefcase /> },
  messages: { title: 'Messages', description: 'New chats and replies.', icon: <MessageCircle /> },
  social: { title: 'Social', description: 'Follows, likes, comments and mentions.', icon: <Heart /> },
  matches: { title: 'Matches', description: 'Campaigns and creators picked for you.', icon: <Sparkles /> },
  money: { title: 'Money', description: 'Payouts, invoices, credits and KYC.', icon: <IndianRupee /> },
  marketing: { title: 'Offers & news', description: 'Festive sales, promotions and tips.', icon: <Megaphone /> },
};

export function NotificationCenter() {
  const prefs = usePushPreferences();
  const update = useUpdatePushPreferences();
  const config = usePushConfig();
  const devices = usePushDevices();
  const remove = useRemovePushDevice();
  const test = useTestPush();
  const deliveries = usePushDeliveries(10);
  const qc = useQueryClient();
  const [permission, setPermission] = useState<string>('default');
  const [enabling, setEnabling] = useState(false);
  useEffect(() => setPermission(webPushPermission()), []);

  const save = (body: PushPreferencesInput) => update.mutate(body, { onError: (e) => toast.error(errorMessage(e)) });

  const onEnableWeb = async () => {
    setEnabling(true);
    try {
      const res = await enableWebPush(config.data?.vapidPublicKey ?? null);
      setPermission(webPushPermission());
      if (res === 'enabled') {
        toast.success('Browser notifications on');
        void qc.invalidateQueries({ queryKey: ['push', 'devices'] });
      } else if (res === 'denied') toast.error('Notifications are blocked in your browser settings');
      else if (res === 'unconfigured') toast.error('Web push is not configured on this server yet');
      else toast.error('This browser does not support push notifications');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setEnabling(false);
    }
  };

  const onTest = () =>
    test.mutate(undefined, {
      onSuccess: (r) => (r.deliveries.length ? toast.success(`Test sent to ${r.deliveries.length} device${r.deliveries.length === 1 ? '' : 's'}`) : toast.info('No devices registered yet')),
      onError: (e) => toast.error(errorMessage(e)),
    });

  if (prefs.isPending) return <SkeletonList rows={6} />;
  if (prefs.isError) return <ErrorState error={prefs.error} onRetry={() => void prefs.refetch()} />;
  const p = prefs.data;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="stagger-in space-y-5">
        <GlassCard radius="xl" padding="md" className="fade-up">
          <SwitchRow
            icon={<BellRing />}
            title="Push notifications"
            description="In-app notifications always stay in your inbox. This controls alerts on your phone and browser."
            checked={p.enabled}
            onCheckedChange={(v) => save({ enabled: v })}
          />
        </GlassCard>
        <GlassCard radius="xl" padding="md" className="fade-up">
          <SectionTitle className="mt-0" title="Categories" />
          <div className="divide-y divide-outline/40">
            {PUSH_CATEGORIES.map((c) => (
              <SwitchRow
                key={c}
                icon={CATEGORY_META[c].icon}
                title={CATEGORY_META[c].title}
                description={CATEGORY_META[c].description}
                checked={p.categories[c]}
                disabled={!p.enabled}
                onCheckedChange={(v) => save({ categories: { [c]: v } })}
              />
            ))}
          </div>
        </GlassCard>
        <GlassCard radius="xl" padding="md" className="fade-up">
          <SwitchRow
            icon={<Moon />}
            title="Quiet hours"
            description="Pushes wait until quiet hours end. Nothing is lost."
            checked={p.quietHours.enabled}
            onCheckedChange={(v) => save({ quietHours: { enabled: v } })}
          />
          {p.quietHours.enabled ? (
            <div className="fade-up grid gap-3 pt-2 sm:grid-cols-3">
              <PillInput type="time" label="From" value={p.quietHours.start} onChange={(e) => e.target.value && save({ quietHours: { start: e.target.value } })} />
              <PillInput type="time" label="Until" value={p.quietHours.end} onChange={(e) => e.target.value && save({ quietHours: { end: e.target.value } })} />
              <PillInput label="Time zone" value={p.quietHours.timezone} readOnly />
            </div>
          ) : null}
        </GlassCard>
      </div>
      <div className="stagger-in space-y-5">
        <GlassCard radius="xl" padding="md" className="fade-up space-y-3">
          <SectionTitle className="mt-0" title="This browser" />
          <p className="text-body text-on-surface-variant">
            {permission === 'granted' ? 'Notifications are allowed here.' : permission === 'denied' ? 'Notifications are blocked. Allow them in your browser site settings.' : permission === 'unsupported' ? 'This browser does not support push.' : 'Get alerts even when Velvet Pitch is closed.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <PillButton size="sm" leadingIcon={<Bell />} trailingIcon={null} onClick={() => void onEnableWeb()} disabled={enabling || permission === 'unsupported' || permission === 'denied'}>
              {permission === 'granted' ? 'Re-register' : 'Enable'}
            </PillButton>
            <PillButton size="sm" variant="secondary" trailingIcon={null} onClick={onTest} disabled={test.isPending}>
              Send test
            </PillButton>
          </div>
          {config.data?.mode === 'log' ? <p className="text-caption text-on-surface-variant">Delivery runs in log mode on this server.</p> : null}
        </GlassCard>
        <GlassCard radius="xl" padding="md" className="fade-up space-y-2">
          <SectionTitle className="mt-0" title="Devices" />
          {devices.isPending ? (
            <SkeletonList rows={2} />
          ) : (devices.data?.data ?? []).length === 0 ? (
            <EmptyState title="No devices yet" description="Open the app or enable browser alerts." />
          ) : (
            <ul className="space-y-2">
              {devices.data!.data.map((d) => (
                <li key={d.id} className="glass flex items-center gap-3 rounded-card p-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted [&_svg]:size-4">{d.platform === 'web' ? <Monitor /> : <Smartphone />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label font-semibold">{d.label}</span>
                    <span className="block text-caption text-on-surface-variant">Seen {formatRelative(d.lastSeenAt)}</span>
                  </span>
                  <PillButton size="sm" variant="ghost" aria-label="Remove device" trailingIcon={null} onClick={() => remove.mutate(d.id)}>
                    <Trash2 className="size-4" />
                  </PillButton>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
        <GlassCard radius="xl" padding="md" className="fade-up space-y-2">
          <SectionTitle className="mt-0" title="Recent pushes" />
          {(deliveries.data?.data ?? []).length === 0 ? (
            <p className="text-caption text-on-surface-variant">Nothing yet.</p>
          ) : (
            <ul className="space-y-2">
              {deliveries.data!.data.map((d) => (
                <li key={d.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-body">{d.title}</span>
                  <StatusChip status={d.status} label={d.status.replace('_', ' ')} />
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
