'use client';

import { useAudit, useAuditVerify, type AuditEntry, type AuditVerifyResult } from '@velvet/api-client';
import {
  Banner,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  Sheet,
  formatCount,
  formatDateTime,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { ExternalLink, Filter, Link2, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs';
import { useEffect, useState } from 'react';
import { RequirePermission } from '@/components/guards';
import { JsonView } from '@/features/shared/json-view';
import { KeyValue, KeyValueGrid } from '@/features/shared/kv';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 50;

type Entry = AuditEntry & {
  actor?: { id: string; name?: string; kind?: string };
  actorType?: string;
  actorRole?: string;
  reasonCode?: string;
  diff?: unknown;
  requestId?: string;
  hash?: string;
};

function entityHref(type: string, id: string): string | null {
  switch (type) {
    case 'creator':
    case 'creator_contact':
      return routes.creator(id);
    case 'brand':
      return routes.brand(id);
    case 'campaign':
      return routes.campaign(id);
    case 'kyc':
    case 'creator_kyc':
      return routes.kycView(id);
    default:
      return null;
  }
}

function AuditView() {
  const [state, setState] = useQueryStates(
    {
      entityType: parseAsString,
      entityId: parseAsString,
      actorId: parseAsString,
      action: parseAsString,
      from: parseAsString,
      to: parseAsString,
      page: parseAsInteger.withDefault(1),
    },
    { history: 'replace' },
  );
  const [form, setForm] = useState({ entityType: '', entityId: '', actorId: '', action: '', from: '', to: '' });
  const [open, setOpen] = useState<Entry | null>(null);
  const [result, setResult] = useState<AuditVerifyResult | null>(null);
  const verify = useAuditVerify();

  useEffect(() => {
    setForm({
      entityType: state.entityType ?? '',
      entityId: state.entityId ?? '',
      actorId: state.actorId ?? '',
      action: state.action ?? '',
      from: state.from ?? '',
      to: state.to ?? '',
    });
  }, [state.entityType, state.entityId, state.actorId, state.action, state.from, state.to]);

  const audit = useAudit({
    entityType: state.entityType ?? undefined,
    entityId: state.entityId ?? undefined,
    actorId: state.actorId ?? undefined,
    from: state.from ?? undefined,
    to: state.to ?? undefined,
    page: state.page,
    pageSize: PAGE_SIZE,
    ...(state.action ? { action: state.action } : {}),
  } as Parameters<typeof useAudit>[0]);

  const apply = () =>
    void setState({
      entityType: form.entityType.trim() || null,
      entityId: form.entityId.trim() || null,
      actorId: form.actorId.trim() || null,
      action: form.action.trim() || null,
      from: form.from || null,
      to: form.to || null,
      page: null,
    });

  const clear = () => void setState({ entityType: null, entityId: null, actorId: null, action: null, from: null, to: null, page: null });
  const hasFilters = !!(state.entityType || state.entityId || state.actorId || state.action || state.from || state.to);

  const runVerify = (fromId?: number) =>
    verify.mutate(
      { fromId, limit: 50_000 },
      {
        onSuccess: (r) => {
          setResult(r);
          if (r.valid) toast.success(r.complete ? 'Hash chain intact' : `Verified ${formatCount(r.checked)} entries`);
          else toast.error('Hash chain broken', { description: r.brokenAt ? `At entry #${r.brokenAt.id}: ${r.brokenAt.reason.replace(/_/g, ' ')}` : undefined });
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  const columns: DataTableColumn<Entry>[] = [
    { id: 'at', header: 'When', cell: (e) => <span className="whitespace-nowrap tabular">{formatDateTime(e.at)}</span> },
    {
      id: 'actor',
      header: 'Actor',
      cell: (e) => {
        const id = e.actor?.id ?? e.actorId;
        const name = e.actor?.name ?? e.actorName ?? e.actorType ?? 'system';
        return id ? (
          <button
            type="button"
            className="truncate text-left text-label text-on-surface hover:underline"
            onClick={(ev) => {
              ev.stopPropagation();
              void setState({ actorId: id, page: null });
            }}
          >
            {name}
          </button>
        ) : (
          <span className="text-caption text-on-surface-variant">{name}</span>
        );
      },
    },
    { id: 'action', header: 'Action', cell: (e) => <span className="font-mono text-caption text-on-surface">{e.action}</span> },
    {
      id: 'entity',
      header: 'Entity',
      cell: (e) => (
        <button
          type="button"
          className="truncate text-left text-caption text-on-surface-variant hover:text-on-surface hover:underline"
          onClick={(ev) => {
            ev.stopPropagation();
            void setState({ entityType: e.entityType, entityId: e.entityId || null, page: null });
          }}
        >
          {e.entityType}
          {e.entityId ? ` · ${e.entityId.slice(0, 8)}` : ''}
        </button>
      ),
    },
    { id: 'reason', header: 'Reason', hideOnMobile: true, cell: (e) => e.reasonCode?.replace(/_/g, ' ') ?? '—' },
    { id: 'ip', header: 'IP', hideOnMobile: true, cell: (e) => <span className="font-mono text-caption">{e.ip ?? '—'}</span> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Audit log"
        subtitle="Append-only, hash-chained record of staff and system actions."
        actions={
          <PillButton size="md" trailingIcon={<ShieldCheck />} loading={verify.isPending} onClick={() => runVerify()}>
            Verify chain
          </PillButton>
        }
      />
      {result ? (
        <Banner
          tone={result.valid ? 'success' : 'danger'}
          title={result.valid ? (result.complete ? 'Hash chain intact' : 'Partial verification passed') : 'Hash chain broken'}
          action={
            <div className="flex gap-2">
              {result.valid && !result.complete && result.nextFromId ? (
                <PillButton size="sm" variant="secondary" trailingIcon={null} loading={verify.isPending} onClick={() => runVerify(Number(result.nextFromId))}>
                  Continue
                </PillButton>
              ) : null}
              <button type="button" aria-label="Dismiss" onClick={() => setResult(null)} className="inline-flex size-8 items-center justify-center rounded-full hover:bg-surface-solid">
                <X className="size-4" />
              </button>
            </div>
          }
        >
          {result.valid
            ? `Checked ${formatCount(result.checked)} entries (#${result.fromId ?? '—'}–#${result.toId ?? '—'}) in ${result.durationMs} ms.${result.headHash ? ` Head ${result.headHash.slice(0, 16)}…` : ''}`
            : `Mismatch at entry #${result.brokenAt?.id} (${result.brokenAt?.action}, ${result.brokenAt ? formatDateTime(result.brokenAt.at) : ''}): ${result.brokenAt?.reason.replace(/_/g, ' ')}. Escalate to compliance.`}
        </Banner>
      ) : null}
      <GlassCard padding="md" className="space-y-3">
        <div className="stagger-in grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <PillInput label="Entity type" placeholder="creator" value={form.entityType} onChange={(e) => setForm((f) => ({ ...f, entityType: e.target.value }))} />
          <PillInput label="Entity ID" value={form.entityId} onChange={(e) => setForm((f) => ({ ...f, entityId: e.target.value }))} />
          <PillInput label="Actor ID" value={form.actorId} onChange={(e) => setForm((f) => ({ ...f, actorId: e.target.value }))} />
          <PillInput label="Action prefix" placeholder="kyc." value={form.action} onChange={(e) => setForm((f) => ({ ...f, action: e.target.value }))} />
          <PillInput label="From" type="date" value={form.from} onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))} />
          <PillInput label="To" type="date" value={form.to} onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))} />
        </div>
        <div className="flex gap-2">
          <PillButton size="md" trailingIcon={<Filter />} onClick={apply}>
            Apply
          </PillButton>
          {hasFilters ? (
            <PillButton size="md" variant="ghost" trailingIcon={null} onClick={clear}>
              Clear
            </PillButton>
          ) : null}
          {state.entityType && state.entityId && entityHref(state.entityType, state.entityId) ? (
            <Link href={entityHref(state.entityType, state.entityId) as string} className="ml-auto inline-flex items-center gap-1 self-center text-label text-accent-text hover:underline">
              <Link2 className="size-4" /> Open entity
            </Link>
          ) : null}
        </div>
      </GlassCard>
      {audit.isError && !audit.data ? (
        <GlassCard>
          <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={(audit.data?.data ?? []) as Entry[]}
          getRowId={(e) => e.id}
          loading={audit.isPending}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={audit.data?.meta.total ?? 0}
          onPageChange={(p) => void setState({ page: p })}
          onRowClick={setOpen}
          emptyState={<EmptyState image="emptySearch" title="No audit entries" description="Try a wider date range or fewer filters." />}
          caption="Audit log"
        />
      )}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open?.action ?? ''} description={open ? formatDateTime(open.at) : undefined} size="lg">
        {open ? (
          <div className="space-y-5">
            <KeyValueGrid className="md:grid-cols-2">
              <KeyValue label="Actor" value={open.actor?.name ?? open.actorName ?? open.actorType ?? 'system'} />
              <KeyValue label="Role" value={open.actorRole} />
              <KeyValue label="Entity" value={`${open.entityType}${open.entityId ? ` · ${open.entityId}` : ''}`} />
              <KeyValue label="Reason" value={open.reasonCode} />
              <KeyValue label="IP" value={open.ip} />
              <KeyValue label="Request" value={open.requestId} />
            </KeyValueGrid>
            {entityHref(open.entityType, open.entityId) ? (
              <Link href={entityHref(open.entityType, open.entityId) as string} className="inline-flex items-center gap-1 text-label text-accent-text hover:underline">
                <ExternalLink className="size-4" /> Open {open.entityType}
              </Link>
            ) : null}
            {open.diff !== undefined ? (
              <section>
                <h3 className="mb-2 text-label text-on-surface">Change</h3>
                <JsonView value={open.diff} />
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <section>
                  <h3 className="mb-2 text-label text-on-surface">Before</h3>
                  <JsonView value={open.before} />
                </section>
                <section>
                  <h3 className="mb-2 text-label text-on-surface">After</h3>
                  <JsonView value={open.after} />
                </section>
              </div>
            )}
            {open.hash ? (
              <p className="break-all font-mono text-[11px] text-on-surface-variant">
                hash {open.hash}
              </p>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

export default function AuditPage() {
  return (
    <RequirePermission permission={P.auditRead}>
      <AuditView />
    </RequirePermission>
  );
}
