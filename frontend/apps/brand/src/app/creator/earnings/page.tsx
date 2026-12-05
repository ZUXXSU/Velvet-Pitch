'use client';

import { creatorToolsApi, downloadApiFile, useEarnings } from '@velvet/api-client';
import { Banner, ErrorState, GlassCard, PageHeader, PillButton, SectionTitle, SegmentedPills, StatTile, StatusChip, VelvetLoader, formatDate, formatPaise } from '@velvet/ui';
import { Clock, FileDown, IndianRupee, Landmark, Wallet } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short' });

export default function EarningsPage() {
  const [fy, setFy] = useState<string | undefined>(undefined);
  const q = useEarnings(fy);
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const d = q.data;
  const max = Math.max(1, ...(d?.monthly.map((m) => m.netPaise) ?? [1]));

  const exportFile = async (format: 'csv' | 'pdf') => {
    if (!d) return;
    setBusy(format);
    setError(null);
    try {
      await downloadApiFile(creatorToolsApi.earningsExportPath(d.fy, format), `velvet-earnings-FY${d.fy}.${format}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        align="start"
        title="Earnings"
        subtitle="Monthly totals, payouts and tax summary for your financial year."
        actions={
          d ? (
            <div className="flex flex-wrap gap-2">
              <PillButton size="sm" variant="secondary" leadingIcon={<FileDown />} loading={busy === 'csv'} onClick={() => void exportFile('csv')}>
                CSV
              </PillButton>
              <PillButton size="sm" variant="secondary" leadingIcon={<FileDown />} loading={busy === 'pdf'} onClick={() => void exportFile('pdf')}>
                PDF
              </PillButton>
            </div>
          ) : null
        }
      />
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {!d && !q.isError ? <VelvetLoader /> : null}
      {d ? (
        <>
          {d.fys.length > 1 ? (
            <div className="overflow-x-auto">
              <SegmentedPills<string> size="sm" ariaLabel="Financial year" value={d.fy} onChange={setFy} options={d.fys.map((f) => ({ value: f, label: `FY ${f}` }))} />
            </div>
          ) : null}
          <div className="stagger-in grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile icon={<IndianRupee />} label="Gross" value={formatPaise(d.totals.grossPaise)} />
            <StatTile icon={<Wallet />} label="Net earned" value={formatPaise(d.totals.netPaise)} />
            <StatTile icon={<Landmark />} label="Paid out" value={formatPaise(d.totals.paidPaise)} tone="success" />
            <StatTile icon={<Clock />} label="Pending" value={formatPaise(d.totals.pendingPaise)} tone="warning" />
          </div>
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
            <SectionTitle title="Monthly" />
            <div className="flex h-48 items-end gap-1.5 overflow-x-auto pb-1">
              {d.monthly.map((m, i) => (
                <div key={m.month} className="flex min-w-6 flex-1 flex-col items-center gap-1" title={`${monthLabel(m.month)}: ${formatPaise(m.netPaise)}`}>
                  <div className="flex w-full flex-1 flex-col justify-end overflow-hidden rounded-t-lg">
                    <div className="w-full bg-amber-400/70 transition-[height] duration-700" style={{ height: `${(m.pendingPaise / max) * 100}%`, transitionDelay: `${i * 30}ms` }} />
                    <div className="w-full bg-linear-to-t from-accent to-fuchsia-300 transition-[height] duration-700" style={{ height: `${(m.paidPaise / max) * 100}%`, transitionDelay: `${i * 30}ms` }} />
                  </div>
                  <span className="text-[10px] text-on-surface-variant">{monthLabel(m.month)}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-4 text-caption text-on-surface-variant">
              <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full bg-accent" /> Paid</span>
              <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full bg-amber-400" /> Pending</span>
            </div>
          </GlassCard>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <GlassCard radius="xl" padding="lg" className="fade-up space-y-2">
              <SectionTitle title="By brand" />
              {d.byBrand.length ? (
                <ul className="divide-y divide-outline/40">
                  {d.byBrand.map((b) => (
                    <li key={b.brandName} className="flex items-center justify-between gap-3 py-2 text-label">
                      <span className="min-w-0 truncate text-on-surface">
                        {b.brandName} <span className="text-caption text-on-surface-variant">· {b.count}</span>
                      </span>
                      <span className="tabular font-semibold text-on-surface">{formatPaise(b.netPaise)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-caption text-on-surface-variant">No earnings this year yet.</p>
              )}
            </GlassCard>
            <GlassCard radius="xl" padding="lg" className="fade-up space-y-2">
              <SectionTitle title="Tax summary" />
              <ul className="divide-y divide-outline/40 text-label">
                <li className="flex justify-between py-2"><span>Platform fee</span><span className="tabular">{formatPaise(d.totals.commissionPaise)}</span></li>
                <li className="flex justify-between py-2"><span>TDS deducted</span><span className="tabular">{formatPaise(d.tax.tdsPaise)}</span></li>
                {d.tax.tdsBySection.map((s) => (
                  <li key={s.section} className="flex justify-between py-1.5 pl-3 text-caption text-on-surface-variant"><span>Section {s.section}</span><span className="tabular">{formatPaise(s.paise)}</span></li>
                ))}
                <li className="flex justify-between py-2"><span>Invoiced ({d.tax.invoiceCount})</span><span className="tabular">{formatPaise(d.tax.invoicedPaise)}</span></li>
                <li className="flex justify-between py-2"><span>GST on invoices</span><span className="tabular">{formatPaise(d.tax.gstInvoicedPaise)}</span></li>
              </ul>
              <p className="text-caption text-on-surface-variant">TDS credit appears in your Form 26AS. Consult your CA for filing.</p>
            </GlassCard>
          </div>
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-2">
            <SectionTitle title="Payouts" />
            {d.payouts.length ? (
              <ul className="stagger-in space-y-2">
                {d.payouts.map((p) => (
                  <li key={p.id} className="glass flex flex-wrap items-center gap-3 rounded-card p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-label font-semibold text-on-surface">{p.campaignTitle}</p>
                      <p className="truncate text-caption text-on-surface-variant">
                        {p.brandName} · TDS {formatPaise(p.tdsPaise)} · {p.paidAt ? `Paid ${formatDate(p.paidAt)}` : p.expectedAt ? `Expected ${formatDate(p.expectedAt)}` : 'Scheduled'}
                      </p>
                    </div>
                    <p className="tabular text-title text-on-surface">{formatPaise(p.netPaise)}</p>
                    <StatusChip status={p.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-caption text-on-surface-variant">No payouts in FY {d.fy}.</p>
            )}
          </GlassCard>
        </>
      ) : null}
    </div>
  );
}
