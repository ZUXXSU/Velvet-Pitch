'use client';

import { useSocialActions, useSocials, type SocialPlatform } from '@velvet/api-client';
import { ErrorState, PageHeader, PillButton, SkeletonList, StatusChip, formatCount, formatRelative, toast } from '@velvet/ui';
import { Camera, Link2, PlaySquare } from 'lucide-react';
import { errorMessage } from '@/lib/errors';

const platforms: { key: SocialPlatform; label: string; icon: typeof Camera }[] = [
  { key: 'instagram', label: 'Instagram', icon: Camera },
  { key: 'youtube', label: 'YouTube', icon: PlaySquare },
];

export default function SocialsPage() {
  const q = useSocials();
  const { connect, disconnect } = useSocialActions();

  const onConnect = (p: SocialPlatform) =>
    connect.mutate(p, {
      onSuccess: (r) => window.location.assign(r.authUrl),
      onError: (e) => toast.error(errorMessage(e)),
    });

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader align="start" title="Social accounts" subtitle="Connect once; we track your posts and stats automatically." />
      {q.isPending ? (
        <SkeletonList rows={2} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <ul className="stagger-in grid grid-cols-1 gap-3">
          {platforms.map(({ key, label, icon: Icon }) => {
            const acc = q.data.find((s) => s.platform === key);
            const live = acc?.connected && acc.status === 'active';
            return (
              <li key={key} className="glass flex flex-wrap items-center gap-4 rounded-card-xl p-5">
                <span className="icon-3d flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Icon className="size-6" />
                </span>
                <div className="min-w-[10rem] flex-1">
                  <p className="text-title text-on-surface">{label}</p>
                  <p className="text-caption text-on-surface-variant">
                    {acc?.connected
                      ? `@${acc.username.replace(/^@/, '')}${acc.followers != null ? ` · ${formatCount(acc.followers)} followers` : ''}${acc.lastSyncedAt ? ` · synced ${formatRelative(acc.lastSyncedAt)}` : ''}`
                      : 'Not connected'}
                  </p>
                </div>
                {acc ? <StatusChip status={acc.status} label={acc.status.replace('_', ' ')} /> : null}
                {live ? (
                  <PillButton size="sm" variant="ghost" trailingIcon={null} loading={disconnect.isPending && disconnect.variables === key} onClick={() => disconnect.mutate(key)}>
                    Disconnect
                  </PillButton>
                ) : (
                  <PillButton size="sm" trailingIcon={null} leadingIcon={<Link2 />} loading={connect.isPending && connect.variables === key} onClick={() => onConnect(key)}>
                    {acc?.status === 'reauth_required' ? 'Reconnect' : 'Connect'}
                  </PillButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
