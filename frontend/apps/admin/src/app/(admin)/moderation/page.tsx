'use client';

import { useModeration, useResolveModerationWithNote, type ModerationItem } from '@velvet/api-client';
import {
  Avatar,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  Pagination,
  PillButton,
  SegmentedPills,
  SkeletonList,
  StatusChip,
  formatDateTime,
  formatRelative,
  toast,
} from '@velvet/ui';
import { Check, EyeOff, Gavel } from 'lucide-react';
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState, type ReactNode } from 'react';
import { RequirePermission } from '@/components/guards';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';

const PAGE_SIZE = 15;
const statuses = ['pending', 'allowed', 'masked', 'struck'] as const;
const statusLabel: Record<(typeof statuses)[number], string> = { pending: 'Pending', allowed: 'Allowed', masked: 'Masked', struck: 'Struck' };

type Detector = { type?: string; kind?: string; match?: string; value?: string; text?: string; score?: number };
type Item = ModerationItem & {
  field?: string;
  masked?: string;
  original?: string;
  detectors?: Detector[] | Record<string, unknown>;
  score?: number;
  action?: string;
  user?: { id: string; name?: string; kind?: string; status?: string; activeStrikes?: number };
};

function detectorsOf(item: Item): { label: string; match?: string }[] {
  const d = item.detectors;
  const arr: Detector[] = Array.isArray(d) ? d : d && typeof d === 'object' ? Object.entries(d).map(([k, v]) => ({ type: k, match: typeof v === 'string' ? v : undefined })) : [];
  const out = arr.map((x) => ({ label: (x.type ?? x.kind ?? 'match').replace(/_/g, ' '), match: x.match ?? x.value ?? x.text }));
  for (const m of item.matches ?? []) if (!out.some((o) => o.match === m)) out.push({ label: 'match', match: m });
  return out;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  const clean = [...new Set(terms.filter((t) => t && t.length > 1))];
  const pattern = [...clean.map(escapeRe), '\\[contact removed\\]', '[•●*]{3,}'].join('|');
  const re = new RegExp(`(${pattern})`, 'gi');
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(text.slice(last, i));
    parts.push(
      <mark key={`${i}-${m[0]}`} className="rounded-md bg-danger-soft px-1 font-semibold text-danger ring-1 ring-danger/30">
        {m[0]}
      </mark>,
    );
    last = i + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <p className="whitespace-pre-wrap break-words text-body text-on-surface">{parts}</p>;
}

function ModerationView() {
  const [state, setState] = useQueryStates(
    { status: parseAsStringLiteral(statuses).withDefault('pending'), page: parseAsInteger.withDefault(1) },
    { history: 'replace' },
  );
  const q = useModeration({ status: state.status, page: state.page, pageSize: PAGE_SIZE, sort: 'createdAt' });
  const resolve = useResolveModerationWithNote();
  const [striking, setStriking] = useState<Item | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const act = (item: Item, action: 'allow' | 'mask' | 'strike', note?: string) => {
    setBusyId(item.id);
    resolve.mutate(
      { id: item.id, action, note },
      {
        onSuccess: (r) => {
          toast.success(action === 'allow' ? 'Allowed' : action === 'mask' ? 'Masked' : 'Strike recorded', {
            description: r?.suspended ? 'Strike threshold reached — the account was suspended.' : r?.strikes ? `${r.strikes} active strikes` : undefined,
          });
          setStriking(null);
        },
        onError: (e) => toast.error(errorMessage(e)),
        onSettled: () => setBusyId(null),
      },
    );
  };

  const items = (q.data?.data ?? []) as Item[];
  const total = q.data?.meta.total ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Moderation" subtitle="Text flagged by the contact-leak detector. Decide whether to allow, mask or strike." />
      <SegmentedPills value={state.status} onChange={(v) => void setState({ status: v, page: null })} options={statuses.map((s) => ({ value: s, label: statusLabel[s] }))} />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonList rows={4} />
      ) : items.length ? (
        <div className="space-y-3">
          {items.map((item) => {
            const det = detectorsOf(item);
            const text = item.excerpt ?? item.original ?? item.masked ?? '';
            return (
              <GlassCard key={item.id} className="min-w-0 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  {item.user ? <Avatar name={item.user.name} size={36} /> : null}
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="flex min-w-0 items-baseline gap-1 text-label text-on-surface">
                      <span className="min-w-0 truncate">{item.user?.name ?? 'Unknown user'}</span>
                      {item.user?.kind ? <span className="shrink-0 text-caption text-on-surface-variant">· {item.user.kind.replace(/_/g, ' ')}</span> : null}
                    </p>
                    <p className="truncate text-caption text-on-surface-variant">
                      {item.entityType.replace(/_/g, ' ')}
                      {item.field ? `.${item.field}` : ''} · <span title={formatDateTime(item.createdAt)}>{formatRelative(item.createdAt)}</span>
                      {typeof item.score === 'number' ? ` · score ${Math.round(item.score * 100) / 100}` : ''}
                    </p>
                  </div>
                  {item.user?.activeStrikes ? <StatusChip status="on_hold" label={`${item.user.activeStrikes} strikes`} size="sm" /> : null}
                  {state.status !== 'pending' ? <StatusChip status={state.status === 'allowed' ? 'completed' : 'rejected'} label={statusLabel[state.status]} size="sm" /> : null}
                </div>
                <div className="rounded-[20px] bg-surface-solid p-4 ring-1 ring-outline">
                  <Highlighted text={text} terms={det.map((d) => d.match ?? '')} />
                </div>
                {det.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {det.map((d, i) => (
                      <span key={`${d.label}-${i}`} className="rounded-pill bg-danger-soft px-2.5 py-0.5 text-caption font-medium capitalize text-danger">
                        {d.label}
                      </span>
                    ))}
                  </div>
                ) : null}
                {state.status === 'pending' ? (
                  <div className="flex flex-wrap gap-2">
                    <PillButton size="sm" variant="secondary" trailingIcon={<Check />} disabled={busyId === item.id} onClick={() => act(item, 'allow')}>
                      Allow
                    </PillButton>
                    <PillButton size="sm" variant="secondary" trailingIcon={<EyeOff />} loading={busyId === item.id && resolve.variables?.action === 'mask'} disabled={busyId === item.id} onClick={() => act(item, 'mask')}>
                      Mask
                    </PillButton>
                    <PillButton size="sm" variant="danger" trailingIcon={<Gavel />} disabled={busyId === item.id || !item.user} onClick={() => setStriking(item)}>
                      Mask & strike
                    </PillButton>
                  </div>
                ) : null}
              </GlassCard>
            );
          })}
          <Pagination page={state.page} pageSize={PAGE_SIZE} total={total} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} onPageChange={(p) => void setState({ page: p })} />
        </div>
      ) : (
        <GlassCard>
          <EmptyState image="emptyNotifications" title={state.status === 'pending' ? 'All clear' : 'Nothing here'} description="Flagged text shows up here for review." />
        </GlassCard>
      )}
      <ReasonDialog
        open={!!striking}
        onOpenChange={(o) => {
          if (!o) setStriking(null);
        }}
        title="Mask and add a strike?"
        description={`Three active strikes suspend the account.${striking?.user?.activeStrikes ? ` ${striking.user.name ?? 'User'} has ${striking.user.activeStrikes}.` : ''}`}
        label="Note"
        required={false}
        confirmLabel="Strike"
        destructive
        loading={resolve.isPending}
        onConfirm={(note) => striking && act(striking, 'strike', note || undefined)}
      />
    </div>
  );
}

export default function ModerationPage() {
  return (
    <RequirePermission permission={P.moderationManage}>
      <ModerationView />
    </RequirePermission>
  );
}
