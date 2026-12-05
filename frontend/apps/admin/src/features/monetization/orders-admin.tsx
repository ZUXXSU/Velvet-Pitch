'use client';

import { adminStoreApi, isApiError, type StoreOrder } from '@velvet/api-client';
import {
  Banner,
  DataTable,
  Dialog,
  DrawCheck,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SegmentedPills,
  StatusChip,
  SwitchRow,
  formatDateTime,
  formatPaise,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { toPaise } from './shared';

const tabs = ['orders', 'subscriptions', 'grant'] as const;
const PAGE = 20;

export function refundErrorMessage(e: unknown): string {
  if (isApiError(e) && e.code === 'GEMS_SPENT') return 'The buyer has already spent some of these gems. Turn on "Force" to refund anyway.';
  return errorMessage(e);
}

export function RefundDialog({ order, onClose }: { order: StoreOrder; onClose: () => void }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [force, setForce] = useState(false);
  const refund = useMutation({
    mutationFn: () => adminStoreApi.refund(order.id, { reason: reason.trim(), amountPaise: amount ? (toPaise(amount) ?? undefined) : undefined, force: force || undefined }),
    onSuccess: () => {
      toast.success('Refund issued ✦');
      void qc.invalidateQueries({ queryKey: ['admin', 'store', 'orders'] });
      onClose();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Refund ${order.itemName}`}
      description={`Paid ${formatPaise(order.totalPaise)}. A credit note is issued automatically.`}
      footer={
        <PillButton fullWidth variant="danger" disabled={reason.trim().length < 5} loading={refund.isPending} onClick={() => refund.mutate()}>
          Refund
        </PillButton>
      }
    >
      <div className="space-y-3">
        {refund.isError ? <Banner tone="danger">{refundErrorMessage(refund.error)}</Banner> : null}
        <PillTextarea label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        <PillInput label="Amount (blank = full)" prefix="₹" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <SwitchRow title="Force" description="Refund even if gems were spent" checked={force} onCheckedChange={setForce} />
      </div>
    </Dialog>
  );
}

function Orders() {
  const [status, setStatus] = useQueryState('status', parseAsString.withDefault(''));
  const [qText, setQText] = useQueryState('q', parseAsString.withDefault(''));
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const q = useQuery({
    queryKey: ['admin', 'store', 'orders', status, qText, page],
    queryFn: () => adminStoreApi.orders({ status: status || undefined, q: qText || undefined, page, pageSize: PAGE }),
  });
  const [refunding, setRefunding] = useState<StoreOrder | null>(null);
  const cols: DataTableColumn<StoreOrder>[] = [
    { id: 'item', header: 'Item', cell: (o) => <span className="font-semibold text-on-surface">{o.itemName}</span> },
    { id: 'channel', header: 'Channel', cell: (o) => `${o.channel} · ${o.provider}`, hideOnMobile: true },
    { id: 'total', header: 'Total', align: 'right', cell: (o) => <span className="tabular">{formatPaise(o.totalPaise)}</span> },
    { id: 'coupon', header: 'Coupon', cell: (o) => o.couponCode ?? '—', hideOnMobile: true },
    { id: 'status', header: 'Status', cell: (o) => <StatusChip status={o.status === 'paid' ? 'completed' : o.status === 'refunded' ? 'paused' : o.status} label={o.status} /> },
    { id: 'at', header: 'Created', cell: (o) => formatDateTime(o.createdAt), hideOnMobile: true },
    {
      id: 'act',
      header: '',
      cell: (o) =>
        o.status === 'paid' ? (
          <PillButton size="sm" variant="ghost" trailingIcon={null} onClick={() => setRefunding(o)}>
            Refund
          </PillButton>
        ) : null,
    },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <PillSelect
          aria-label="Order status"
          value={status}
          onChange={(e) => {
            void setStatus(e.target.value || null);
            void setPage(null);
          }}
          options={[{ value: '', label: 'All statuses' }, ...['created', 'paid', 'failed', 'refunded', 'abandoned'].map((s) => ({ value: s, label: s }))]}
          containerClassName="w-48"
        />
        <PillInput aria-label="Search orders" placeholder="Search item, coupon or buyer" value={qText} onChange={(e) => void setQText(e.target.value || null)} containerClassName="flex-1 min-w-48" />
      </div>
      <GlassCard className="fade-up">
        <DataTable columns={cols} data={q.data?.data ?? []} getRowId={(o) => o.id} loading={q.isPending} page={page} pageSize={PAGE} total={q.data?.meta.total} onPageChange={(p) => void setPage(p === 1 ? null : p)} />
      </GlassCard>
      {refunding ? <RefundDialog order={refunding} onClose={() => setRefunding(null)} /> : null}
    </div>
  );
}

function Subscriptions() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['admin', 'store', 'subscriptions', page], queryFn: () => adminStoreApi.subscriptions({ page, pageSize: PAGE }) });
  type Row = NonNullable<typeof q.data>['data'][number];
  const cols: DataTableColumn<Row>[] = [
    { id: 'who', header: 'Subscriber', cell: (s) => s.subjectName ?? s.id.slice(0, 8) },
    { id: 'plan', header: 'Plan', cell: (s) => `${s.plan.name} · ${s.period.replace('_', '-')}` },
    { id: 'status', header: 'Status', cell: (s) => <StatusChip status={s.status === 'active' ? 'live' : s.status} label={s.status.replace('_', ' ')} /> },
    { id: 'end', header: 'Period end', cell: (s) => formatDateTime(s.currentPeriodEnd), hideOnMobile: true },
    { id: 'flags', header: '', cell: (s) => (s.cancelAtPeriodEnd ? 'Cancels at period end' : s.pausedUntil ? `Paused until ${formatDateTime(s.pausedUntil)}` : ''), hideOnMobile: true },
  ];
  return (
    <GlassCard className="fade-up">
      <DataTable columns={cols} data={q.data?.data ?? []} getRowId={(s) => s.id} loading={q.isPending} page={page} pageSize={PAGE} total={q.data?.meta.total} onPageChange={setPage} />
    </GlassCard>
  );
}

export function validateGrant(v: { subjectId: string; amount: string; reason: string }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!/^[0-9a-f-]{36}$/i.test(v.subjectId.trim())) e.subjectId = 'Paste the user or brand ID (UUID)';
  if (!(Number(v.amount) > 0)) e.amount = 'Enter a positive number of gems';
  if (v.reason.trim().length < 5) e.reason = 'Add a short reason';
  return e;
}

export function GemGrant() {
  const [v, setV] = useState({ subjectType: 'user' as 'user' | 'brand', subjectId: '', amount: '', reason: '' });
  const [touched, setTouched] = useState(false);
  const errors = validateGrant(v);
  const grant = useMutation({
    mutationFn: () => adminStoreApi.grantGems({ subjectType: v.subjectType, subjectId: v.subjectId.trim(), amount: Number(v.amount), reason: v.reason.trim(), promo: true }),
    onSuccess: () => {
      toast.success(`${v.amount} promo gems granted ✦`);
      setV({ ...v, subjectId: '', amount: '', reason: '' });
      setTouched(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <GlassCard className="fade-up max-w-xl space-y-3" aria-label="Grant gems">
      <PillSelect
        label="Subject"
        value={v.subjectType}
        onChange={(e) => setV({ ...v, subjectType: e.target.value as 'user' | 'brand' })}
        options={[
          { value: 'user', label: 'User (creator)' },
          { value: 'brand', label: 'Brand' },
        ]}
      />
      <PillInput label="Subject ID" value={v.subjectId} error={touched ? errors.subjectId : undefined} onChange={(e) => setV({ ...v, subjectId: e.target.value })} />
      <PillInput label="Promo gems" inputMode="numeric" value={v.amount} error={touched ? errors.amount : undefined} onChange={(e) => setV({ ...v, amount: e.target.value.replace(/\D/g, '') })} />
      <PillTextarea label="Reason" rows={2} value={v.reason} error={touched ? errors.reason : undefined} onChange={(e) => setV({ ...v, reason: e.target.value })} />
      <div className="flex items-center justify-end gap-3">
        {grant.isSuccess ? <DrawCheck size={22} className="text-success" /> : null}
        <PillButton
          loading={grant.isPending}
          onClick={() => {
            setTouched(true);
            if (!Object.keys(errors).length) grant.mutate();
          }}
        >
          Grant gems
        </PillButton>
      </div>
    </GlassCard>
  );
}

export function OrdersAdmin() {
  const [tab, setTab] = useQueryState('tab', parseAsStringLiteral(tabs).withDefault('orders'));
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Orders & subscriptions" subtitle="Store orders, refunds, subscribers and gem grants." />
      <SegmentedPills
        ariaLabel="Section"
        value={tab}
        onChange={(v) => void setTab(v === 'orders' ? null : v)}
        options={[
          { value: 'orders', label: 'Orders' },
          { value: 'subscriptions', label: 'Subscriptions' },
          { value: 'grant', label: 'Grant gems' },
        ]}
      />
      <div key={tab} className="fade-up">
        {tab === 'orders' ? <Orders /> : tab === 'subscriptions' ? <Subscriptions /> : <GemGrant />}
      </div>
    </div>
  );
}
