'use client';

import { creatorInvoicesApi, downloadUrl, useCreateCreatorInvoice, useCreatorInvoices, waitForJob, type Invoice } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, Sheet, SkeletonList, StatusChip, formatDate, formatPaise, rupeesToPaise, toast } from '@velvet/ui';
import { Download, Plus } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

function InvoiceRow({ inv }: { inv: Invoice }) {
  const [busy, setBusy] = useState(false);
  const pdf = async () => {
    if (inv.pdfUrl) return downloadUrl(inv.pdfUrl);
    setBusy(true);
    try {
      const { jobId } = await creatorInvoicesApi.pdf(inv.id);
      const job = await waitForJob(jobId);
      if (job.resultUrl) downloadUrl(job.resultUrl, `${inv.number}.pdf`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="glass flex min-w-0 flex-wrap items-center gap-3 rounded-card p-4">
      <span className="min-w-0 flex-1 basis-44">
        <span className="block truncate text-label font-semibold text-on-surface">{inv.number}</span>
        <span className="block truncate text-caption text-on-surface-variant">
          {inv.brandName} · {formatDate(inv.issuedAt)}
        </span>
      </span>
      <span className="text-right">
        <span className="block tabular text-label font-semibold text-on-surface">{formatPaise(inv.totalPaise)}</span>
        {inv.gstPaise ? <span className="block text-caption text-on-surface-variant">incl. GST {formatPaise(inv.gstPaise)}</span> : null}
      </span>
      <StatusChip status={inv.status} />
      <PillButton size="sm" variant="secondary" trailingIcon={null} leadingIcon={<Download />} loading={busy} onClick={() => void pdf()}>
        PDF
      </PillButton>
    </li>
  );
}

export function InvoicesView() {
  const q = useCreatorInvoices();
  const create = useCreateCreatorInvoice();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ brandName: '', amount: '', description: '', gst: true });
  const amountPaise = (v.amount ? rupeesToPaise(v.amount) : 0) ?? 0;
  const gstPaise = v.gst ? Math.round(amountPaise * 0.18) : 0;

  const submit = () =>
    create.mutate(
      {
        brandName: v.brandName.trim(),
        items: [{ description: v.description.trim() || 'Content creation services', amountPaise }],
        applyGst: v.gst,
      },
      {
        onSuccess: () => {
          setOpen(false);
          setV({ brandName: '', amount: '', description: '', gst: true });
          toast.success('Invoice created');
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  const newBtn = (
    <PillButton size="sm" leadingIcon={<Plus />} trailingIcon={null} onClick={() => setOpen(true)}>
      New invoice
    </PillButton>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader align="start" title="Invoices" subtitle="GST-ready invoices for your brand collaborations." actions={newBtn} />
      {q.isPending ? (
        <SkeletonList rows={4} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data.length ? (
        <GlassCard radius="xl">
          <EmptyState image="emptySearch" title="No invoices yet" description="Create a GST-ready invoice for any brand in seconds." action={newBtn} />
        </GlassCard>
      ) : (
        <ul className="stagger-in space-y-3">
          {q.data.map((inv) => (
            <InvoiceRow key={inv.id} inv={inv} />
          ))}
        </ul>
      )}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="New invoice"
        footer={
          <PillButton fullWidth disabled={v.brandName.trim().length < 2 || amountPaise <= 0} loading={create.isPending} onClick={submit}>
            Create invoice
          </PillButton>
        }
      >
        <div className="space-y-4">
          <PillInput label="Brand name" value={v.brandName} onChange={(e) => setV({ ...v, brandName: e.target.value })} />
          <PillInput label="Amount (before GST)" prefix="₹" inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} />
          <PillInput label="Description" placeholder="e.g. 1 Reel + 3 Stories" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
          <label className="flex items-center justify-between gap-3 rounded-card bg-surface-muted/60 p-3">
            <span className="min-w-0">
              <span className="block text-label font-semibold text-on-surface">Add GST (18%)</span>
              {amountPaise > 0 ? <span className="block text-caption text-on-surface-variant">Total {formatPaise(amountPaise + gstPaise)}</span> : null}
            </span>
            <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={v.gst} onChange={(e) => setV({ ...v, gst: e.target.checked })} />
          </label>
        </div>
      </Sheet>
    </div>
  );
}
