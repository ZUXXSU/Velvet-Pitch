'use client';

import { usePrivacyNotice } from '@velvet/api-client';
import { GlassCard, GradientShell, VelvetLogo, PageHeader, formatDate } from '@velvet/ui';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { routes } from '@/lib/routes';

export interface LegalSection {
  heading: string;
  body: string[];
}

export function LegalPage({ title, updated, sections, showNotice = false }: { title: string; updated: string; sections: LegalSection[]; showNotice?: boolean }) {
  const notice = usePrivacyNotice();
  return (
    <GradientShell>
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6">
        <div className="mb-4 flex items-center justify-between">
          <Link href={routes.home} aria-label="Velvet Pitch home">
            <VelvetLogo size={36} compact />
          </Link>
        </div>
        <PageHeader title={title} subtitle={`Last updated ${formatDate(updated)}`} align="start" />
        <GlassCard radius="xl" padding="lg" className="mt-4 space-y-8">
          {showNotice && notice.data ? (
            <div className="rounded-[20px] bg-accent-soft/60 p-4">
              <p className="text-label text-on-surface">Current privacy notice version {notice.data.version}</p>
              <p className="mt-2 text-label text-on-surface">
                Grievance officer: {notice.data.grievanceOfficer.name}
              </p>
              <a
                href={`mailto:${notice.data.grievanceOfficer.email}`}
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1.5 text-label font-semibold text-accent-text"
              >
                {notice.data.grievanceOfficer.email} <ExternalLink className="size-4" />
              </a>
              {notice.data.grievanceOfficer.address ? (
                <p className="mt-1 text-caption text-on-surface-variant">{notice.data.grievanceOfficer.address}</p>
              ) : null}
              <a
                href={notice.data.noticeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex items-center gap-1.5 text-label font-semibold text-accent-text"
              >
                Read the full privacy notice <ExternalLink className="size-4" />
              </a>
            </div>
          ) : null}
          {sections.map((s) => (
            <section key={s.heading}>
              <h2 className="text-title text-on-surface">{s.heading}</h2>
              <div className="mt-2 space-y-2">
                {s.body.map((p) => (
                  <p key={p} className="text-body text-on-surface-variant">
                    {p}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </GlassCard>
      </div>
    </GradientShell>
  );
}
