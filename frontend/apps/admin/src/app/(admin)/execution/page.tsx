'use client';

import { useAdminExecution, useUpdateStageWithLink, type Application, type ApplicationStatus } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  CountBadge,
  Dialog,
  ErrorState,
  PageHeader,
  PillButton,
  PillInput,
  PillTextarea,
  Skeleton,
  cn,
  daysUntil,
  formatDate,
  formatPaise,
  formatRelative,
  toast,
} from '@velvet/ui';
import { ArrowRight, CalendarClock, ExternalLink, GripVertical, StickyNote } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type DragEvent } from 'react';
import { RequirePermission } from '@/components/guards';
import { ApplicationTimeline } from '@/features/execution/application-timeline';
import { errorMessage } from '@/lib/errors';
import { executionStages } from '@/lib/labels';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 25;

type Stage = 'shortlisted' | 'content_submitted' | 'live' | 'completed';

interface Move {
  app: Application;
  to: Stage;
  noteOnly?: boolean;
}

function Column({
  stage,
  label,
  onDropApp,
  onMove,
  onNote,
  dragOver,
  setDragOver,
}: {
  stage: Stage;
  label: string;
  onDropApp: (id: string, from: Stage, to: Stage) => void;
  onMove: (m: Move) => void;
  onNote: (a: Application) => void;
  dragOver: Stage | null;
  setDragOver: (s: Stage | null) => void;
}) {
  const [page, setPage] = useState(1);
  const q = useAdminExecution({ stage, page, pageSize: PAGE_SIZE });
  const apps = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(() => {
    if (q.data && page > totalPages) setPage(totalPages);
  }, [q.data, page, totalPages]);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const raw = e.dataTransfer.getData('application/x-velvet-app');
    if (!raw) return;
    try {
      const { id, from } = JSON.parse(raw) as { id: string; from: Stage };
      if (from !== stage) onDropApp(id, from, stage);
    } catch {
    }
  };

  return (
    <section
      aria-label={label}
      onDragOver={(e) => {
        e.preventDefault();
        if (dragOver !== stage) setDragOver(stage);
      }}
      onDragLeave={() => setDragOver(null)}
      onDrop={onDrop}
      className={cn(
        'glass flex min-h-[60dvh] w-[300px] shrink-0 flex-col rounded-card p-3 transition-shadow lg:w-auto lg:min-w-0 lg:flex-1',
        dragOver === stage && 'ring-2 ring-accent',
      )}
    >
      <header className="mb-3 flex items-center justify-between px-2">
        <h2 className="text-title text-on-surface">{label}</h2>
        <CountBadge count={total || apps.length} />
      </header>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-28 rounded-[24px]" />
          <Skeleton className="h-28 rounded-[24px]" />
        </div>
      ) : apps.length ? (
        <ul className="flex flex-col gap-2">
          {apps.map((a) => (
            <ExecCard key={a.id} app={a} stage={stage} onMove={onMove} onNote={onNote} />
          ))}
        </ul>
      ) : (
        <p className="flex flex-1 items-center justify-center rounded-[24px] border border-dashed border-outline p-6 text-center text-caption text-on-surface-variant">
          Drop cards here
        </p>
      )}
      {totalPages > 1 ? (
        <footer className="mt-3 flex items-center justify-between gap-2 px-1">
          <PillButton size="sm" variant="secondary" trailingIcon={null} disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Prev
          </PillButton>
          <span className="text-caption text-on-surface-variant tabular">
            {page} / {totalPages}
          </span>
          <PillButton size="sm" variant="secondary" trailingIcon={null} disabled={!q.data?.hasMore} onClick={() => setPage((p) => p + 1)}>
            Next
          </PillButton>
        </footer>
      ) : null}
    </section>
  );
}

function ExecCard({ app, stage, onMove, onNote }: { app: Application; stage: Stage; onMove: (m: Move) => void; onNote: (a: Application) => void }) {
  const days = daysUntil(app.campaign.deadline);
  const overdue = days !== null && days < 0 && stage !== 'completed';
  const lastNote = [...app.timeline].reverse().find((t) => /note/i.test(t.event));
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-velvet-app', JSON.stringify({ id: app.id, from: stage }));
        e.dataTransfer.effectAllowed = 'move';
      }}
      className="cursor-grab rounded-[24px] bg-surface-solid p-3 shadow-sm ring-1 ring-outline active:cursor-grabbing"
    >
      <div className="flex items-start gap-2.5">
        <GripVertical className="mt-2 size-4 shrink-0 text-on-surface-variant" aria-hidden />
        <Avatar src={app.creator?.avatarUrl} name={app.creator?.name} size={36} />
        <div className="min-w-0 flex-1">
          {app.creator ? (
            <Link href={routes.creator(app.creator.id)} className="block truncate text-label text-on-surface hover:underline">
              {app.creator.name}
            </Link>
          ) : null}
          <Link href={routes.campaign(app.campaign.id)} className="block truncate text-caption text-on-surface-variant hover:underline">
            {app.campaign.title} · {app.campaign.brand?.name}
          </Link>
        </div>
        <ActionMenu
          size="sm"
          variant="ghost"
          items={[
            ...executionStages
              .filter((s) => s.value !== stage)
              .map((s) => ({ key: s.value, label: `Move to ${s.label}`, icon: <ArrowRight />, onSelect: () => onMove({ app, to: s.value as Stage }) })),
            { key: 'note', label: 'Add note', icon: <StickyNote />, onSelect: () => onNote(app) },
          ]}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 pl-6 text-caption">
        <span className={cn('inline-flex items-center gap-1 rounded-pill px-2 py-0.5', overdue ? 'bg-danger-soft text-danger' : 'bg-surface-muted text-on-surface-variant')}>
          <CalendarClock className="size-3.5" />
          {formatDate(app.campaign.deadline, { short: true })}
          {days !== null && stage !== 'completed' ? ` · ${days < 0 ? `${-days}d late` : `${days}d`}` : ''}
        </span>
        {app.payout ? <span className="tabular text-on-surface-variant">{formatPaise(app.payout.amountPaise)}</span> : null}
        {app.liveLink ? (
          <a href={app.liveLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent-text hover:underline">
            <ExternalLink className="size-3.5" /> Post
          </a>
        ) : null}
      </div>
      {lastNote ? (
        <p className="mt-2 line-clamp-2 pl-6 text-caption text-on-surface-variant">
          {lastNote.actor ? `${lastNote.actor}: ` : ''}
          {lastNote.event.replace(/^note:?\s*/i, '')} · {formatRelative(lastNote.at)}
        </p>
      ) : null}
    </li>
  );
}

function ExecutionView() {
  const update = useUpdateStageWithLink();
  const [dragOver, setDragOver] = useState<Stage | null>(null);
  const [move, setMove] = useState<Move | null>(null);
  const [note, setNote] = useState('');
  const [liveLink, setLiveLink] = useState('');
  const [pending, setPending] = useState<{ id: string; to: Stage } | null>(null);

  const openMove = (m: Move) => {
    setNote('');
    setLiveLink(m.app.liveLink ?? '');
    setMove(m);
  };

  const onDropApp = (id: string, _from: Stage, to: Stage) => {
    if (to === 'live' || to === 'completed') {
      setPending({ id, to });
      setNote('');
      setLiveLink('');
      return;
    }
    update.mutate({ id, status: to }, { onSuccess: () => toast.success('Stage updated'), onError: (e) => toast.error(errorMessage(e)) });
  };

  const targetStatus: ApplicationStatus | null = move ? (move.noteOnly ? (move.app.status as ApplicationStatus) : move.to) : pending?.to ?? null;
  const targetId = move?.app.id ?? pending?.id ?? null;
  const needsLink = targetStatus === 'live' && !move?.noteOnly;
  const validLink = !needsLink || liveLink.trim() === '' || /^https?:\/\/\S+$/.test(liveLink.trim());

  const confirm = () => {
    if (!targetId || !targetStatus) return;
    update.mutate(
      { id: targetId, status: targetStatus, note: note.trim() || undefined, liveLink: needsLink && liveLink.trim() ? liveLink.trim() : undefined },
      {
        onSuccess: () => {
          toast.success(move?.noteOnly ? 'Note added' : 'Stage updated');
          setMove(null);
          setPending(null);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  const open = !!move || !!pending;

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Execution" subtitle="Drag cards between stages or use the card menu. Deadlines are campaign deadlines." />
      <div className="scrollbar-none -my-4 flex gap-3 overflow-x-auto px-3 py-4">
        {executionStages.map((s) => (
          <Column
            key={s.value}
            stage={s.value as Stage}
            label={s.label}
            onDropApp={onDropApp}
            onMove={openMove}
            onNote={(a) => openMove({ app: a, to: a.status as Stage, noteOnly: true })}
            dragOver={dragOver}
            setDragOver={setDragOver}
          />
        ))}
      </div>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!o) {
            setMove(null);
            setPending(null);
          }
        }}
        title={move?.noteOnly ? 'Add note' : `Move to ${executionStages.find((s) => s.value === targetStatus)?.label ?? ''}`}
        description={move ? `${move.app.creator?.name ?? 'Creator'} · ${move.app.campaign.title}` : undefined}
        footer={
          <PillButton fullWidth loading={update.isPending} disabled={!validLink || (move?.noteOnly && !note.trim())} onClick={confirm}>
            {move?.noteOnly ? 'Save note' : 'Update stage'}
          </PillButton>
        }
      >
        <div className="space-y-4">
          {needsLink ? (
            <PillInput
              label="Live post link"
              type="url"
              placeholder="https://www.instagram.com/reel/…"
              value={liveLink}
              onChange={(e) => setLiveLink(e.target.value)}
              error={validLink ? null : 'Enter a full URL'}
              hint="Starts post tracking for views and engagement."
            />
          ) : null}
          <ApplicationTimeline id={open ? move?.app.id : null} />
          <PillTextarea label="Note" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Visible to staff on this application’s timeline" />
        </div>
      </Dialog>
    </div>
  );
}

export default function ExecutionPage() {
  return (
    <RequirePermission permission={P.applicationExecute}>
      <ExecutionView />
    </RequirePermission>
  );
}
