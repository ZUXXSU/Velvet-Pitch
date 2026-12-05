'use client';

import {
  downloadUrl,
  isApiError,
  useBillingSummary,
  useInvoices,
  usePaymentCheckout,
  usePaymentsConfig,
  type Invoice,
} from '@velvet/api-client';
import {
  CircleIconButton,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  PageHeader,
  PillButton,
  SegmentedPills,
  StatTile,
  StatusChip,
  formatDate,
  formatPaise,
  toast,
  VelvetVideo,
  type DataTableColumn,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { AlertTriangle, CalendarCheck, CreditCard, Download, IndianRupee, ShieldCheck, Wallet } from 'lucide-react';
import { parseAsInteger, parseAsStringLiteral, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { errorMessage } from '@/lib/errors';

const statusFilters = ['all', 'pending', 'paid'] as const;
const PAGE_SIZE = 20;

export default function BillingPage() {
  const { user } = useAuth();
  const [status, setStatus] = useQueryState('status', parseAsStringLiteral(statusFilters).withDefault('all'));
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [payingId, setPayingId] = useState<string | null>(null);
  const [paidInvoice, setPaidInvoice] = useState<Invoice | null>(null);

  const summary = useBillingSummary();
  const invoices = useInvoices({ status: status === 'all' ? undefined : status, page, pageSize: PAGE_SIZE, sort: '-issuedAt' });
  const config = usePaymentsConfig();
  const checkout = usePaymentCheckout({ merchantName: 'Velvet Pitch', prefill: { name: user?.name } });

  const checkoutEnabled = config.data?.brandCheckout.enabled ?? false;
  const providerName = config.data?.brandCheckout.provider === 'cashfree' ? 'Cashfree' : 'Razorpay';

  const pay = (inv: Invoice) => {
    setPayingId(inv.id);
    checkout.mutate(
      { invoiceId: inv.id, description: `Invoice ${inv.number}` },
      {
        onSuccess: (r) => {
          if (r.status === 'paid') {
            toast.success('Payment received', { description: `Invoice ${inv.number} is now paid.` });
            setPaidInvoice(inv);
          } else if (r.status === 'processing') {
            toast.info('Payment processing', { description: 'We’ll update this invoice as soon as the bank confirms.' });
          } else {
            toast.error('Payment failed. You have not been charged.');
          }
        },
        onError: (e) => {
          if (isApiError(e) && e.code === 'PAYMENT_CANCELLED') toast.info('Payment cancelled');
          else toast.error(errorMessage(e));
        },
        onSettled: () => setPayingId(null),
      },
    );
  };

  const columns = useMemo<DataTableColumn<Invoice>[]>(
    () => [
      { id: 'number', header: 'Invoice', cell: (i) => <span className="font-medium tabular text-on-surface">{i.number}</span> },
      { id: 'issuedAt', header: 'Issued', cell: (i) => formatDate(i.issuedAt) },
      {
        id: 'campaign',
        header: 'Campaign',
        hideOnMobile: true,
        cell: (i) => <span className="text-on-surface-variant">{i.campaignId ? i.brandName : 'Agency fees'}</span>,
      },
      { id: 'amount', header: 'Amount', align: 'right', hideOnMobile: true, cell: (i) => <span className="tabular">{formatPaise(i.amountPaise)}</span> },
      { id: 'gst', header: 'GST', align: 'right', hideOnMobile: true, cell: (i) => <span className="tabular">{formatPaise(i.gstPaise)}</span> },
      { id: 'total', header: 'Total', align: 'right', cell: (i) => <span className="font-semibold tabular">{formatPaise(i.totalPaise)}</span> },
      { id: 'status', header: 'Status', cell: (i) => <StatusChip status={i.status} /> },
      {
        id: 'actions',
        header: <span className="sr-only">Actions</span>,
        align: 'right',
        cell: (i) => (
          <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
            {i.pdfUrl ? (
              <CircleIconButton label={`Download ${i.number} PDF`} icon={<Download />} size="sm" onClick={() => downloadUrl(i.pdfUrl as string, `${i.number}.pdf`)} />
            ) : null}
            {i.status === 'pending' ? (
              <PillButton
                size="sm"
                trailingIcon={null}
                disabled={!checkoutEnabled || (checkout.isPending && payingId !== i.id)}
                loading={checkout.isPending && payingId === i.id}
                onClick={() => pay(i)}
              >
                Pay now
              </PillButton>
            ) : null}
          </div>
        ),
      },
    ],
    [checkoutEnabled, checkout.isPending, payingId],
  );

  const s = summary.data;

  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Billing" subtitle="GST invoices for agency fees and campaign budgets." />

      <section className="stagger-in grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<Wallet />} label="Outstanding" value={formatPaise(s?.outstandingPaise, { decimals: false })} loading={summary.isPending} tone="warning" hint={s?.openInvoices ? `${s.openInvoices} open invoice${s.openInvoices === 1 ? '' : 's'}` : undefined} />
        <StatTile icon={<CalendarCheck />} label="Paid this month" value={formatPaise(s?.paidThisMonthPaise, { decimals: false })} loading={summary.isPending} tone="success" hint={s?.lastPayment ? `Last paid ${formatDate(s.lastPayment.paidAt, { short: true })}` : undefined} />
        <StatTile icon={<IndianRupee />} label="Paid lifetime" value={formatPaise(s?.paidLifetimePaise, { decimals: false })} loading={summary.isPending} tone="accent" />
        <StatTile icon={<AlertTriangle />} label="Overdue" value={formatPaise(s?.overduePaise, { decimals: false })} loading={summary.isPending} tone={s?.overduePaise ? 'danger' : 'neutral'} hint={s?.creditBalancePaise ? `Credit ${formatPaise(s.creditBalancePaise, { decimals: false })}` : undefined} />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedPills
          ariaLabel="Invoice status"
          value={status}
          onChange={(v) => {
            void setStatus(v);
            void setPage(null);
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'pending', label: 'Pending' },
            { value: 'paid', label: 'Paid' },
          ]}
        />
        <p className="flex items-center gap-1.5 text-caption text-on-surface-variant">
          {config.isPending ? null : checkoutEnabled ? (
            <>
              <ShieldCheck className="size-4 text-success" />
              Secured by {providerName}
            </>
          ) : (
            <>
              <CreditCard className="size-4" />
              Online payments are temporarily unavailable. Pay via bank transfer using the invoice details.
            </>
          )}
        </p>
      </div>

      {invoices.isError ? (
        <ErrorState error={invoices.error} onRetry={() => void invoices.refetch()} />
      ) : (
        <DataTable
          caption="Invoices"
          columns={columns}
          data={invoices.data?.data ?? []}
          getRowId={(i) => i.id}
          loading={invoices.isPending}
          page={page}
          pageSize={PAGE_SIZE}
          total={invoices.data?.meta.total}
          onPageChange={(p) => void setPage(p)}
          emptyState={
            <EmptyState
              compact
              image="emptyInvoices"
              title={status === 'all' ? 'No invoices yet' : `No ${status} invoices`}
              description="Invoices are generated when campaigns go live."
            />
          }
        />
      )}

      <Dialog
        open={!!paidInvoice}
        onOpenChange={(o) => !o && setPaidInvoice(null)}
        title="Payment successful"
        size="sm"
        footer={
          <PillButton fullWidth onClick={() => setPaidInvoice(null)}>
            Done
          </PillButton>
        }
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="relative size-40 overflow-hidden rounded-card-xl bg-[#FFD9EA]"><VelvetVideo id="payoutCelebration" loop={false} fit="contain" className="absolute inset-0" /></div>
          <p className="text-body text-on-surface-variant">
            {paidInvoice ? `Invoice ${paidInvoice.number} for ${formatPaise(paidInvoice.totalPaise)} has been paid. A receipt is on its way to your email.` : null}
          </p>
        </div>
      </Dialog>
    </div>
  );
}
