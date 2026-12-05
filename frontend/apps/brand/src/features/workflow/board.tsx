'use client';

import { useBoard, useBoardMove, type BoardCardItem, type BoardColumnKey, type BoardMoveTarget } from '@velvet/api-client';
import { Avatar, Checkbox, ConfirmDialog, EmptyState, ErrorState, GlassCard, PageHeader, PillInput, PillSelect, Skeleton, StatusChip, formatCount, pillButtonClass, toast } from '@velvet/ui';
import { MessageCircle, Search, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const COLUMNS: { key: BoardColumnKey; label: string; drop: BoardMoveTarget | null }[] = [
  { key: 'applied', label: 'Applied', drop: null },
  { key: 'shortlisted', label: 'Shortlisted', drop: 'shortlisted' },
  { key: 'hired', label: 'Hired', drop: 'hired' },
  { key: 'content', label: 'Content', drop: null },
  { key: 'done', label: 'Done', drop: null },
];

const TIERS = [
  { value: '', label: 'All tiers' },
  { value: 'nano', label: 'Nano' },
  { value: 'micro', label: 'Micro' },
  { value: 'mid', label: 'Mid' },
  { value: 'macro', label: 'Macro' },
  { value: 'mega', label: 'Mega' },
];

const DRAFT_LABEL: Record<string, string> = { in_review: 'Draft in review', changes_requested: 'Changes requested', approved: 'Draft approved' };

export function ShortlistBoard({
  campaignId,
  backHref,
  applicantHref,
  threadHref,
  draftsHref,
}: {
  campaignId: string;
  backHref: string;
  applicantHref: (id: string) => string;
  threadHref: (id: string) => string;
  draftsHref: (id: string) => string;
}) {
  const [qText, setQText] = useState('');
  const [q, setQ] = useState('');
  const [tier, setTier] = useState('');
  const [city, setCity] = useState('');
  const board = useBoard(campaignId, { q: q || undefined, tier: tier || undefined, city: city || undefined });
  const move = useBoardMove(campaignId);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<BoardColumnKey | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQ(qText.trim()), 300);
    return () => clearTimeout(t);
  }, [qText]);

  const run = async (ids: string[], to: BoardMoveTarget) => {
    if (!ids.length) return;
    try {
      const r = await move.mutateAsync({ applicationIds: ids, to });
      if (r.failed.length) toast.error(`${r.failed.length} could not move`, { description: r.failed[0]?.message });
      if (r.ok.length) toast.success(`${r.ok.length} moved to ${to}`);
      setSelected(new Set());
    } catch (e) {
      toast.error(e);
    }
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const onDrop = (col: (typeof COLUMNS)[number]) => {
    setOver(null);
    if (!dragging || !col.drop) return;
    const ids = selected.has(dragging) ? [...selected] : [dragging];
    setDragging(null);
    void run(ids, col.drop);
  };

  const cols = board.data?.columns;

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader backHref={backHref} align="start" title="Shortlist board" subtitle={board.data ? `${board.data.campaign.title} · ${board.data.campaign.slotsFilled}/${board.data.campaign.slots} slots` : undefined} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <PillInput aria-label="Search creators" placeholder="Search name or handle" leadingIcon={<Search className="size-4" />} value={qText} onChange={(e) => setQText(e.target.value)} />
        <PillSelect aria-label="Tier" options={TIERS} value={tier} onChange={(e) => setTier(e.target.value)} />
        <PillInput aria-label="City" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
      </div>
      {selected.size ? (
        <GlassCard padding="sm" className="pop-in sticky top-2 z-20 flex flex-wrap items-center gap-2">
          <span className="text-label text-on-surface">{selected.size} selected</span>
          <button type="button" className={pillButtonClass({ variant: 'secondary', size: 'sm' })} disabled={move.isPending} onClick={() => void run([...selected], 'shortlisted')}>
            Shortlist
          </button>
          <button type="button" className={pillButtonClass({ variant: 'ink', size: 'sm' })} disabled={move.isPending} onClick={() => void run([...selected], 'hired')}>
            Hire
          </button>
          <button type="button" className={pillButtonClass({ variant: 'danger', size: 'sm' })} disabled={move.isPending} onClick={() => setRejectOpen(true)}>
            Reject
          </button>
          <button type="button" aria-label="Clear selection" className="ml-auto rounded-full p-2 text-on-surface-variant hover:bg-[var(--glass-fill-strong)]" onClick={() => setSelected(new Set())}>
            <X className="size-4" />
          </button>
        </GlassCard>
      ) : null}
      {board.isLoading ? (
        <div className="flex gap-3 overflow-hidden">
          {COLUMNS.map((c) => (
            <Skeleton key={c.key} className="h-96 w-72 shrink-0 rounded-card" />
          ))}
        </div>
      ) : board.isError ? (
        <GlassCard>
          <ErrorState error={board.error} onRetry={() => void board.refetch()} />
        </GlassCard>
      ) : (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0 xl:grid xl:grid-cols-5 xl:overflow-visible">
          {COLUMNS.map((col) => {
            const items = cols?.[col.key] ?? [];
            const droppable = !!col.drop && !!dragging;
            return (
              <section
                key={col.key}
                aria-label={col.label}
                onDragOver={(e) => {
                  if (!col.drop) return;
                  e.preventDefault();
                  setOver(col.key);
                }}
                onDragLeave={() => setOver((o) => (o === col.key ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  onDrop(col);
                }}
                className={`glass flex w-[78vw] max-w-[300px] shrink-0 snap-start flex-col gap-2 rounded-card p-2 transition-[box-shadow,transform] duration-200 sm:w-72 xl:w-auto xl:max-w-none ${
                  over === col.key ? 'scale-[1.01] ring-2 ring-[var(--accent)]' : droppable ? 'ring-1 ring-[var(--accent)]/40' : ''
                }`}
              >
                <header className="flex items-center justify-between px-2 pt-1">
                  <h2 className="text-label text-on-surface">{col.label}</h2>
                  <span className="rounded-pill bg-[var(--glass-fill-strong)] px-2 text-caption text-on-surface-variant">{items.length}</span>
                </header>
                <div className="flex min-h-24 flex-col gap-2">
                  {items.length === 0 ? <EmptyState compact title="Empty" description={col.drop ? 'Drag creators here' : undefined} /> : null}
                  {items.map((card) => (
                    <BoardCardView
                      key={card.applicationId}
                      card={card}
                      selected={selected.has(card.applicationId)}
                      onToggle={() => toggle(card.applicationId)}
                      draggable={card.column === 'applied' || card.column === 'shortlisted' || card.column === 'hired'}
                      dragging={dragging === card.applicationId}
                      onDragStart={() => setDragging(card.applicationId)}
                      onDragEnd={() => {
                        setDragging(null);
                        setOver(null);
                      }}
                      applicantHref={applicantHref}
                      threadHref={threadHref}
                      draftsHref={draftsHref}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={`Reject ${selected.size} creator${selected.size > 1 ? 's' : ''}?`}
        description="They will be notified and removed from the board."
        confirmLabel="Reject"
        destructive
        loading={move.isPending}
        onConfirm={() => {
          setRejectOpen(false);
          void run([...selected], 'rejected');
        }}
      />
    </div>
  );
}

function BoardCardView({
  card,
  selected,
  onToggle,
  draggable,
  dragging,
  onDragStart,
  onDragEnd,
  applicantHref,
  threadHref,
  draftsHref,
}: {
  card: BoardCardItem;
  selected: boolean;
  onToggle: () => void;
  draggable: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  applicantHref: (id: string) => string;
  threadHref: (id: string) => string;
  draftsHref: (id: string) => string;
}) {
  return (
    <article
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.applicationId);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`glass-strong fade-up flex flex-col gap-2 rounded-card p-3 transition-[opacity,transform,box-shadow] duration-200 ${draggable ? 'cursor-grab active:cursor-grabbing' : ''} ${
        dragging ? 'scale-95 opacity-50' : 'hover:-translate-y-0.5 hover:shadow-soft'
      } ${selected ? 'ring-2 ring-[var(--accent)]' : ''}`}
    >
      <div className="flex items-start gap-2">
        {draggable ? <Checkbox checked={selected} onCheckedChange={onToggle} label={`Select ${card.name}`} /> : null}
        <Avatar src={card.avatarUrl} name={card.name} size={36} />
        <Link href={applicantHref(card.applicationId)} className="min-w-0 flex-1">
          <p className="truncate text-label text-on-surface">{card.name}</p>
          <p className="truncate text-caption text-on-surface-variant">
            @{card.handle.replace(/^@/, '')} · {formatCount(card.followers)}
          </p>
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusChip status={card.tier} label={card.tier} />
        {card.city ? <span className="truncate text-caption text-on-surface-variant">{card.city}</span> : null}
      </div>
      {card.column === 'hired' ? (
        <Link href={applicantHref(card.applicationId)} className="inline-flex w-fit items-center gap-1 rounded-pill bg-success-soft px-2 py-0.5 text-caption font-semibold text-on-surface">
          <ShieldCheck className="size-3.5" aria-hidden />
          Payment protection
        </Link>
      ) : null}
      {card.draftStatus || card.conversationId ? (
        <div className="flex flex-wrap items-center gap-2">
          {card.draftStatus && DRAFT_LABEL[card.draftStatus] ? (
            <Link href={draftsHref(card.applicationId)} className="rounded-pill bg-accent/15 px-2 py-0.5 text-caption text-accent-text">
              {DRAFT_LABEL[card.draftStatus]} v{card.draftVersion}
            </Link>
          ) : null}
          {card.conversationId ? (
            <Link href={threadHref(card.conversationId)} aria-label={`Message ${card.name}`} className="ml-auto rounded-full p-1.5 text-on-surface-variant hover:bg-[var(--glass-fill)]">
              <MessageCircle className="size-4" />
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
