'use client';

import { useCalendar, useCalendarFeed, useCalendarMutations, useRotateCalendarFeed, type CalendarItem } from '@velvet/api-client';
import { Banner, Dialog, ErrorState, GlassCard, PageHeader, PillButton, PillInput, PillSelect, PillTextarea, SegmentedPills, Switch, VelvetLoader, cn, pillButtonClass } from '@velvet/ui';
import { BellRing, CalendarPlus, Check, ChevronLeft, ChevronRight, Link2, Package, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

type View = 'month' | 'week' | 'agenda';
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfWeek = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const REMIND = [
  { value: '', label: 'No reminder' },
  { value: '0', label: 'At time' },
  { value: '15', label: '15 min before' },
  { value: '60', label: '1 hour before' },
  { value: '1440', label: '1 day before' },
];

function tone(i: CalendarItem) {
  if (i.source === 'deliverable') return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30';
  if (i.source === 'reminder') return 'bg-sky-500/15 text-sky-700 dark:text-sky-300';
  return 'bg-accent/15 text-accent-text';
}

function Chip({ item, onOpen }: { item: CalendarItem; onOpen: (i: CalendarItem) => void }) {
  return (
    <button type="button" onClick={() => onOpen(item)} className={cn('block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium transition hover:brightness-95', tone(item), item.done && 'line-through opacity-60')}>
      {item.title}
    </button>
  );
}

interface Draft {
  id?: string;
  title: string;
  notes: string;
  kind: 'planned_post' | 'reminder';
  platform: string;
  date: string;
  time: string;
  allDay: boolean;
  remind: string;
  done: boolean;
}

const blank = (date: string): Draft => ({ title: '', notes: '', kind: 'planned_post', platform: 'instagram', date, time: '18:00', allDay: false, remind: '60', done: false });

export default function CalendarPage() {
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState(() => new Date());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deliverable, setDeliverable] = useState<CalendarItem | null>(null);
  const [subscribe, setSubscribe] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(() => {
    if (view === 'week') {
      const s = startOfWeek(cursor);
      return { from: s, to: new Date(s.getTime() + 7 * DAY), days: Array.from({ length: 7 }, (_, i) => new Date(s.getTime() + i * DAY)) };
    }
    if (view === 'agenda') {
      const s = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      return { from: s, to: new Date(s.getTime() + 45 * DAY), days: [] as Date[] };
    }
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const s = startOfWeek(first);
    return { from: s, to: new Date(s.getTime() + 42 * DAY), days: Array.from({ length: 42 }, (_, i) => new Date(s.getTime() + i * DAY)) };
  }, [view, cursor]);

  const q = useCalendar(range.from.toISOString(), range.to.toISOString());
  const m = useCalendarMutations();
  const items = q.data?.items ?? [];
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const i of items) {
      const d = i.allDay ? i.startsAt.slice(0, 10) : ymd(new Date(i.startsAt));
      map.set(d, [...(map.get(d) ?? []), i]);
    }
    return map;
  }, [items]);

  const shift = (dir: number) => {
    const d = new Date(cursor);
    if (view === 'month') d.setMonth(d.getMonth() + dir);
    else d.setDate(d.getDate() + dir * (view === 'week' ? 7 : 30));
    setCursor(d);
  };

  const open = (i: CalendarItem) => {
    if (i.source === 'deliverable') return setDeliverable(i);
    const d = new Date(i.startsAt);
    const mins = i.remindAt ? Math.round((d.getTime() - new Date(i.remindAt).getTime()) / 60_000) : null;
    setDraft({
      id: i.id,
      title: i.title,
      notes: i.notes ?? '',
      kind: i.source === 'reminder' ? 'reminder' : 'planned_post',
      platform: i.platform ?? '',
      date: i.allDay ? i.startsAt.slice(0, 10) : ymd(d),
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      allDay: i.allDay,
      remind: mins == null ? '' : String(mins),
      done: i.done,
    });
  };

  const save = () => {
    if (!draft) return;
    if (!draft.title.trim()) return setError('Add a title');
    const startsAt = draft.allDay ? new Date(`${draft.date}T00:00:00Z`) : new Date(`${draft.date}T${draft.time}:00`);
    const body = {
      title: draft.title.trim(),
      notes: draft.notes.trim() || undefined,
      kind: draft.kind,
      platform: draft.kind === 'planned_post' ? draft.platform || undefined : undefined,
      startsAt: startsAt.toISOString(),
      allDay: draft.allDay,
      remindMinutesBefore: draft.remind === '' ? null : Number(draft.remind),
      done: draft.done,
    };
    const opts = { onSuccess: () => setDraft(null), onError: (e: unknown) => setError(errorMessage(e)) };
    setError(null);
    if (draft.id) m.update.mutate({ id: draft.id, ...body }, opts);
    else m.create.mutate(body, opts);
  };

  const label =
    view === 'month' ? cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : `${range.from.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${new Date(range.to.getTime() - DAY).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
  const today = ymd(new Date());

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        align="start"
        title="Content calendar"
        subtitle="Deliverables, planned posts and reminders in one place."
        actions={
          <div className="flex flex-wrap gap-2">
            <PillButton size="sm" variant="secondary" leadingIcon={<Link2 />} onClick={() => setSubscribe(true)}>
              Subscribe
            </PillButton>
            <PillButton size="sm" variant="accent" leadingIcon={<Plus />} onClick={() => setDraft(blank(ymd(cursor)))}>
              Add
            </PillButton>
          </div>
        }
      />
      <GlassCard radius="xl" padding="md" className="fade-up space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous" onClick={() => shift(-1)} className={pillButtonClass({ variant: 'ghost', size: 'sm' })}>
              <ChevronLeft className="size-4" />
            </button>
            <p className="min-w-0 text-title text-on-surface">{label}</p>
            <button type="button" aria-label="Next" onClick={() => shift(1)} className={pillButtonClass({ variant: 'ghost', size: 'sm' })}>
              <ChevronRight className="size-4" />
            </button>
            <PillButton size="sm" variant="ghost" onClick={() => setCursor(new Date())}>
              Today
            </PillButton>
          </div>
          <SegmentedPills<View> size="sm" ariaLabel="View" value={view} onChange={setView} options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'agenda', label: 'Agenda' }]} />
        </div>
        <div className="flex flex-wrap gap-3 text-caption text-on-surface-variant">
          <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full bg-amber-500" /> Deliverable due</span>
          <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full bg-accent" /> Planned post</span>
          <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full bg-sky-500" /> Reminder</span>
        </div>
        {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
        {q.isLoading ? <VelvetLoader /> : null}
        {view !== 'agenda' ? (
          <div className="overflow-x-auto">
            <div className={cn('grid min-w-[560px] grid-cols-7 gap-1', view === 'week' && 'min-w-[640px]')}>
              {WEEKDAYS.map((w) => (
                <div key={w} className="px-1 pb-1 text-center text-caption font-semibold text-on-surface-variant">
                  {w}
                </div>
              ))}
              {range.days.map((d) => {
                const k = ymd(d);
                const list = byDay.get(k) ?? [];
                const muted = view === 'month' && d.getMonth() !== cursor.getMonth();
                return (
                  <div
                    key={k}
                    className={cn('group flex flex-col gap-1 rounded-xl p-1.5 transition hover:bg-accent/5', view === 'week' ? 'min-h-56' : 'min-h-24', muted ? 'opacity-45' : 'bg-surface/40', k === today && 'ring-2 ring-accent/60')}
                  >
                    <button type="button" onClick={() => setDraft(blank(k))} className="flex items-center justify-between text-caption text-on-surface-variant" aria-label={`Add on ${k}`}>
                      <span className={cn('font-semibold', k === today && 'text-accent-text')}>{d.getDate()}</span>
                      <Plus className="size-3 opacity-0 transition group-hover:opacity-100" />
                    </button>
                    {list.slice(0, view === 'week' ? 12 : 3).map((i) => (
                      <Chip key={i.id} item={i} onOpen={open} />
                    ))}
                    {view === 'month' && list.length > 3 ? <span className="text-[10px] text-on-surface-variant">+{list.length - 3} more</span> : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <ul className="stagger-in space-y-2">
            {items.length === 0 && !q.isLoading ? <p className="py-8 text-center text-label text-on-surface-variant">Nothing scheduled in the next 45 days.</p> : null}
            {items.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => open(i)} className="glass flex w-full flex-wrap items-center gap-3 rounded-card p-3 text-left transition hover:-translate-y-0.5">
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', tone(i))}>
                    {i.source === 'deliverable' ? <Package className="size-4" /> : i.source === 'reminder' ? <BellRing className="size-4" /> : <CalendarPlus className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('block truncate text-label font-semibold text-on-surface', i.done && 'line-through opacity-60')}>{i.title}</span>
                    <span className="block truncate text-caption text-on-surface-variant">
                      {new Date(i.startsAt).toLocaleString('en-IN', i.allDay ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                      {i.brandName ? ` · ${i.brandName}` : ''}
                      {i.platform ? ` · ${i.platform}` : ''}
                    </span>
                  </span>
                  {i.done ? <Check className="size-4 text-emerald-500" /> : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)} title={draft?.id ? 'Edit entry' : 'New entry'} size="md">
        {draft ? (
          <div className="space-y-3">
            {error ? <Banner tone="danger">{error}</Banner> : null}
            <SegmentedPills<'planned_post' | 'reminder'>
              size="sm"
              value={draft.kind}
              onChange={(kind) => setDraft({ ...draft, kind })}
              options={[{ value: 'planned_post', label: 'Planned post' }, { value: 'reminder', label: 'Reminder' }]}
            />
            <PillInput label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={140} />
            {draft.kind === 'planned_post' ? (
              <PillSelect
                label="Platform"
                value={draft.platform}
                onChange={(e) => setDraft({ ...draft, platform: e.target.value })}
                options={['instagram', 'youtube', 'facebook', 'x', 'linkedin', 'other'].map((p) => ({ value: p, label: p.charAt(0).toUpperCase() + p.slice(1) }))}
              />
            ) : null}
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <PillInput label="Date" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
              {draft.allDay ? null : <PillInput label="Time" type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />}
            </div>
            <Switch label="All day" checked={draft.allDay} onCheckedChange={(allDay) => setDraft({ ...draft, allDay })} />
            <PillSelect label="Reminder" value={draft.remind} onChange={(e) => setDraft({ ...draft, remind: e.target.value })} options={REMIND} />
            <PillTextarea label="Notes" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} rows={3} />
            {draft.id ? <Switch label="Done" checked={draft.done} onCheckedChange={(done) => setDraft({ ...draft, done })} /> : null}
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              {draft.id ? (
                <PillButton size="md" variant="danger" leadingIcon={<Trash2 />} loading={m.remove.isPending} onClick={() => m.remove.mutate(draft.id!, { onSuccess: () => setDraft(null) })}>
                  Delete
                </PillButton>
              ) : (
                <span />
              )}
              <PillButton size="md" variant="accent" loading={m.create.isPending || m.update.isPending} onClick={save}>
                Save
              </PillButton>
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog open={!!deliverable} onOpenChange={(o) => !o && setDeliverable(null)} title={deliverable?.title ?? ''} description={deliverable?.brandName ?? undefined} size="sm">
        {deliverable ? (
          <div className="space-y-3">
            <p className="text-label text-on-surface">Due {new Date(deliverable.startsAt).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            {deliverable.notes ? <p className="text-body text-on-surface-variant">{deliverable.notes}</p> : null}
            {deliverable.applicationId ? (
              <Link href={routes.creator.application(deliverable.applicationId)} className={pillButtonClass({ variant: 'accent', size: 'md', fullWidth: true })}>
                Open application
              </Link>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <SubscribeDialog open={subscribe} onOpenChange={setSubscribe} />
    </div>
  );
}

function SubscribeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const feed = useCalendarFeed();
  const rotate = useRotateCalendarFeed();
  const [copied, setCopied] = useState(false);
  const url = feed.data?.url ?? '';
  const webcal = url.replace(/^https?:\/\//, 'webcal://');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Subscribe to your calendar" description="Keep deliverables and planned posts in Google or Apple Calendar." size="md">
      <div className="space-y-3">
        {feed.isLoading ? <VelvetLoader /> : null}
        {url ? (
          <>
            <PillInput label="Calendar feed (.ics)" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
            <div className="flex flex-wrap gap-2">
              <PillButton size="sm" variant="secondary" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}>
                {copied ? 'Copied' : 'Copy link'}
              </PillButton>
              <a href={webcal} className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
                Apple Calendar
              </a>
              <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer" className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
                Google Calendar
              </a>
            </div>
            <p className="text-caption text-on-surface-variant">Anyone with this link can see your schedule. Reset it if it leaks.</p>
            <PillButton size="sm" variant="ghost" loading={rotate.isPending} onClick={() => rotate.mutate()}>
              Reset link
            </PillButton>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
