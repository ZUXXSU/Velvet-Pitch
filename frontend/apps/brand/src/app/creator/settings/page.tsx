'use client';

import { useCreatorSettings, useUpdateCreatorSettings, type CreatorSettings } from '@velvet/api-client';
import { ErrorState, GlassCard, PageHeader, SectionTitle, SegmentedPills, SkeletonList, SwitchRow, ThemeToggle, toast } from '@velvet/ui';
import { ChevronRight, Flag } from 'lucide-react';
import Link from 'next/link';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const rows: { key: keyof CreatorSettings['notifications']; title: string; description: string }[] = [
  { key: 'newCampaigns', title: 'New campaigns', description: 'Opportunities that match your profile' },
  { key: 'applicationUpdates', title: 'Application updates', description: 'Shortlists, decisions and reminders' },
  { key: 'payouts', title: 'Payouts', description: 'When money is on the way or paid' },
  { key: 'reminders', title: 'Deadline reminders', description: 'Before content is due' },
  { key: 'email', title: 'Email', description: 'Send updates to your email' },
  { key: 'whatsapp', title: 'WhatsApp', description: 'Send updates on WhatsApp' },
  { key: 'push', title: 'Push', description: 'Mobile app notifications' },
];

export default function CreatorSettingsPage() {
  const q = useCreatorSettings();
  const update = useUpdateCreatorSettings();
  const patch = (body: Parameters<typeof update.mutate>[0]) => update.mutate(body, { onError: (e) => toast.error(errorMessage(e)) });

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader align="start" title="Settings" />
      {q.isPending ? (
        <SkeletonList rows={6} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
            <SectionTitle title="Notifications" />
            <div className="stagger-in space-y-1">
              {rows.map((r) => (
                <SwitchRow
                  key={r.key}
                  title={r.title}
                  description={r.description}
                  checked={q.data.notifications[r.key]}
                  onCheckedChange={(c) => patch({ notifications: { [r.key]: c } })}
                />
              ))}
            </div>
          </GlassCard>
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
            <SectionTitle title="Language & appearance" />
            <SegmentedPills
              ariaLabel="Language"
              value={q.data.language}
              onChange={(v) => patch({ language: v })}
              options={[
                { value: 'en', label: 'English' },
                { value: 'hi', label: 'हिन्दी' },
              ]}
            />
            <ThemeToggle />
          </GlassCard>
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-2">
            <SectionTitle title="Trust & safety" />
            <Link href={routes.creator.myReports} className="flex items-center gap-4 rounded-[20px] px-2 py-3 transition-colors hover:bg-surface-muted">
              <Flag className="size-5 shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block text-label text-on-surface">My reports</span>
                <span className="block text-caption text-on-surface-variant">Reports you filed and their outcome</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-on-surface-variant" />
            </Link>
          </GlassCard>
        </>
      )}
    </div>
  );
}
