'use client';

import { uploadsApi, useDraftMutations, useDrafts, type ContentDraft, type WorkflowSide } from '@velvet/api-client';
import { Banner, EmptyState, ErrorState, GlassCard, PageHeader, PillSelect, PillTextarea, Sheet, Skeleton, StatusChip, formatDateTime, pillButtonClass, toast } from '@velvet/ui';
import { CheckCircle2, Clock, History, ImagePlus, MessageSquareText, RotateCcw, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

const STATUS_LABEL: Record<ContentDraft['status'], string> = {
  in_review: 'In review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  superseded: 'Earlier version',
};

function fmtTs(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function DraftCard({ side, draft, applicationId, latest }: { side: WorkflowSide; draft: ContentDraft; applicationId: string; latest: boolean }) {
  const m = useDraftMutations(side, applicationId);
  const [note, setNote] = useState('');
  const [stamp, setStamp] = useState<number | null>(null);
  const [changesOpen, setChangesOpen] = useState(false);
  const [changes, setChanges] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const open = draft.status === 'in_review' || draft.status === 'changes_requested';

  const addComment = async () => {
    if (!note.trim()) return;
    try {
      await m.comment.mutateAsync({ draftId: draft.id, body: note.trim(), timestampSec: stamp });
      setNote('');
      setStamp(null);
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <GlassCard padding="md" className={`fade-up flex flex-col gap-4 ${latest ? '' : 'opacity-80'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-title text-on-surface">Version {draft.version}</p>
        <div className="flex items-center gap-2">
          <StatusChip status={draft.status === 'approved' ? 'approved' : draft.status === 'changes_requested' ? 'rejected' : draft.status === 'in_review' ? 'pending' : 'draft'} label={STATUS_LABEL[draft.status]} />
          <span className="text-caption text-on-surface-variant">{formatDateTime(draft.createdAt)}</span>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {draft.media.map((x, i) =>
          x.type.startsWith('video/') ? (
            <video
              key={i}
              ref={i === 0 ? videoRef : undefined}
              src={x.url}
              controls
              playsInline
              className="aspect-[4/5] w-full rounded-media bg-black object-contain"
            />
          ) : (
            <a key={i} href={x.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-media">
              <img src={x.url} alt={`Draft ${draft.version} media ${i + 1}`} className="aspect-[4/5] w-full object-cover transition-transform duration-500 hover:scale-[1.03]" />
            </a>
          ),
        )}
      </div>
      {draft.caption ? <p className="whitespace-pre-wrap break-words text-body text-on-surface">{draft.caption}</p> : null}
      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-1.5 text-label text-on-surface">
          <MessageSquareText className="size-4" aria-hidden /> Notes
        </p>
        {draft.comments.length === 0 ? <p className="text-caption text-on-surface-variant">No notes yet.</p> : null}
        <ul className="flex flex-col gap-2">
          {draft.comments.map((c) => (
            <li key={c.id} className={`rounded-card px-3 py-2 ${c.side === 'brand' ? 'glass-strong' : 'bg-[var(--glass-fill-strong)]'}`}>
              <p className="flex flex-wrap items-center gap-2 text-caption text-on-surface-variant">
                <span className="font-semibold text-on-surface">{c.side === 'brand' ? 'Brand' : 'Creator'}</span>
                {c.timestampSec !== null ? (
                  <button
                    type="button"
                    className="rounded-pill bg-accent/15 px-2 py-0.5 font-mono text-accent-text"
                    onClick={() => {
                      if (videoRef.current) {
                        videoRef.current.currentTime = c.timestampSec ?? 0;
                        void videoRef.current.play();
                      }
                    }}
                  >
                    <Clock className="mr-1 inline size-3" aria-hidden />
                    {fmtTs(c.timestampSec)}
                  </button>
                ) : null}
                <span>{formatDateTime(c.createdAt)}</span>
              </p>
              <p className="whitespace-pre-wrap break-words text-body text-on-surface">{c.body}</p>
            </li>
          ))}
        </ul>
        {latest && draft.status !== 'superseded' ? (
          <div className="flex flex-col gap-2">
            <PillTextarea aria-label="Add a note" rows={2} maxLength={2000} placeholder="Add a note" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="flex flex-wrap items-center gap-2">
              {draft.media.some((x) => x.type.startsWith('video/')) ? (
                <button type="button" className={pillButtonClass({ variant: 'secondary', size: 'sm' })} onClick={() => setStamp(videoRef.current ? Math.round(videoRef.current.currentTime * 10) / 10 : 0)}>
                  <Clock className="size-4" aria-hidden /> {stamp !== null ? `At ${fmtTs(stamp)}` : 'Pin to current time'}
                </button>
              ) : null}
              <button type="button" className={pillButtonClass({ variant: 'secondary', size: 'sm' })} disabled={!note.trim() || m.comment.isPending} onClick={() => void addComment()}>
                Post note
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {side === 'brand' && latest && open ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={pillButtonClass({ variant: 'ink', size: 'md' })}
            disabled={m.approve.isPending}
            onClick={() =>
              m.approve.mutate(draft.id, { onSuccess: () => toast.success('Draft approved', { description: 'The creator can now post and submit the live link.' }), onError: (e) => toast.error(e) })
            }
          >
            <CheckCircle2 className="size-4" aria-hidden /> Approve
          </button>
          {draft.status === 'in_review' ? (
            <button type="button" className={pillButtonClass({ variant: 'secondary', size: 'md' })} onClick={() => setChangesOpen(true)}>
              <RotateCcw className="size-4" aria-hidden /> Request changes
            </button>
          ) : null}
        </div>
      ) : null}
      <Sheet
        open={changesOpen}
        onOpenChange={setChangesOpen}
        title="Request changes"
        footer={
          <button
            type="button"
            className={pillButtonClass({ variant: 'ink', fullWidth: true })}
            disabled={!changes.trim() || m.requestChanges.isPending}
            onClick={() =>
              m.requestChanges.mutate(
                { draftId: draft.id, note: changes.trim() },
                {
                  onSuccess: () => {
                    setChangesOpen(false);
                    setChanges('');
                    toast.success('Changes requested');
                  },
                  onError: (e) => toast.error(e),
                },
              )
            }
          >
            Send to creator
          </button>
        }
      >
        <PillTextarea label="What should change?" rows={5} maxLength={2000} value={changes} onChange={(e) => setChanges(e.target.value)} />
      </Sheet>
    </GlassCard>
  );
}

function UploadSheet({ open, onOpenChange, applicationId, deliverables }: { open: boolean; onOpenChange: (v: boolean) => void; applicationId: string; deliverables: { id: string; label: string }[] }) {
  const m = useDraftMutations('creator', applicationId);
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState('');
  const [deliverableId, setDeliverableId] = useState<string>(deliverables[0]?.id ?? '');
  const [progress, setProgress] = useState<number | null>(null);

  const submit = async () => {
    try {
      const keys: string[] = [];
      for (const [i, f] of files.entries()) {
        keys.push(await uploadsApi.uploadFile('content_proof', f, (p) => setProgress((i + p) / files.length)));
      }
      await m.create.mutateAsync({ deliverableId: deliverableId || null, caption, mediaKeys: keys });
      toast.success('Draft shared for review');
      setFiles([]);
      setCaption('');
      onOpenChange(false);
    } catch (e) {
      toast.error(e);
    } finally {
      setProgress(null);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Share a draft"
      description="Upload images or a video with your caption. The brand reviews before you post."
      footer={
        <button type="button" className={pillButtonClass({ variant: 'ink', fullWidth: true })} disabled={!files.length || progress !== null} onClick={() => void submit()}>
          {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : 'Send for review'}
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        {deliverables.length ? (
          <PillSelect label="Deliverable" options={deliverables.map((d) => ({ value: d.id, label: d.label }))} value={deliverableId} onChange={(e) => setDeliverableId(e.target.value)} />
        ) : null}
        <label className="glass-strong flex cursor-pointer flex-col items-center gap-2 rounded-card border border-dashed border-white/30 px-4 py-6 text-center">
          <ImagePlus className="size-6 text-accent-text" aria-hidden />
          <span className="text-label text-on-surface">{files.length ? `${files.length} file${files.length > 1 ? 's' : ''} selected` : 'Choose images or a video'}</span>
          <span className="text-caption text-on-surface-variant">JPG, PNG, WEBP, MP4 or MOV · up to 10 files</span>
          <input type="file" hidden multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 10))} />
        </label>
        <PillTextarea label="Caption" rows={4} maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} />
      </div>
    </Sheet>
  );
}

export function DraftsReview({ side, applicationId, backHref, submitHref }: { side: WorkflowSide; applicationId: string; backHref: string; submitHref?: string }) {
  const q = useDrafts(side, applicationId);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deliverable, setDeliverable] = useState<string>('all');
  const groups = useMemo(() => {
    const rows = q.data?.data ?? [];
    return deliverable === 'all' ? rows : rows.filter((d) => (d.deliverableId ?? 'none') === deliverable);
  }, [q.data, deliverable]);
  const latestIds = useMemo(() => {
    const seen = new Set<string>();
    const ids = new Set<string>();
    for (const d of q.data?.data ?? []) {
      const k = d.deliverableId ?? 'none';
      if (!seen.has(k)) {
        seen.add(k);
        ids.add(d.id);
      }
    }
    return ids;
  }, [q.data]);
  const approved = (q.data?.data ?? []).some((d) => d.status === 'approved');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader
        backHref={backHref}
        align="start"
        title="Content drafts"
        subtitle={q.data?.campaignTitle}
        actions={
          q.data?.canUpload ? (
            <button type="button" className={pillButtonClass({ variant: 'ink', size: 'md' })} onClick={() => setUploadOpen(true)}>
              <Upload className="size-4" aria-hidden /> New draft
            </button>
          ) : undefined
        }
      />
      {side === 'creator' && approved && q.data?.applicationStatus === 'shortlisted' ? (
        <Banner tone="success" title="Approved — time to post" action={submitHref ? <a className={pillButtonClass({ variant: 'ink', size: 'sm' })} href={submitHref}>Submit live link</a> : undefined}>
          Publish the approved version and submit the live link so tracking can start.
        </Banner>
      ) : null}
      {(q.data?.deliverables.length ?? 0) > 1 ? (
        <PillSelect
          aria-label="Deliverable"
          options={[{ value: 'all', label: 'All deliverables' }, ...(q.data?.deliverables ?? []).map((d) => ({ value: d.id, label: d.label }))]}
          value={deliverable}
          onChange={(e) => setDeliverable(e.target.value)}
        />
      ) : null}
      {q.isLoading ? (
        <Skeleton className="h-96 w-full rounded-card" />
      ) : q.isError ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : groups.length === 0 ? (
        <GlassCard>
          <EmptyState image="emptySearch" title="No drafts yet" description={side === 'creator' ? 'Share a draft so the brand can review it before you post.' : 'The creator has not shared a draft yet.'} />
        </GlassCard>
      ) : (
        <>
          {groups.map((d) => (
            <DraftCard key={d.id} side={side} draft={d} applicationId={applicationId} latest={latestIds.has(d.id)} />
          ))}
          <p className="flex items-center justify-center gap-1.5 text-caption text-on-surface-variant">
            <History className="size-3.5" aria-hidden /> {groups.length} version{groups.length > 1 ? 's' : ''} in history
          </p>
        </>
      )}
      {side === 'creator' && q.data ? <UploadSheet open={uploadOpen} onOpenChange={setUploadOpen} applicationId={applicationId} deliverables={q.data.deliverables} /> : null}
    </div>
  );
}
