'use client';

import { useAdminApplication } from '@velvet/api-client';
import { SkeletonList, formatRelative } from '@velvet/ui';
import { ExternalLink } from 'lucide-react';

const label = (v: string) => v.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function ApplicationTimeline({ id }: { id: string | null | undefined }) {
  const q = useAdminApplication(id);
  if (!id) return null;
  if (q.isPending) return <SkeletonList rows={2} />;
  if (q.isError || !q.data) return null;
  const a = q.data;
  const events = [...a.timeline].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 5);
  return (
    <div className="space-y-2 rounded-card bg-surface-muted/60 p-3">
      <p className="text-label font-semibold text-on-surface">Recent activity</p>
      {a.liveLink ? (
        <a href={a.liveLink} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 break-all text-caption font-medium text-accent-text">
          <ExternalLink className="size-3.5 shrink-0" /> {a.liveLink}
        </a>
      ) : null}
      {events.length ? (
        <ul className="space-y-1">
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`} className="flex flex-wrap justify-between gap-x-3 text-caption text-on-surface-variant">
              <span className="min-w-0 break-words text-on-surface">
                {label(e.event)}
                {e.actor ? ` · ${e.actor}` : ''}
              </span>
              <span className="tabular">{formatRelative(e.at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-caption text-on-surface-variant">No activity yet.</p>
      )}
    </div>
  );
}
