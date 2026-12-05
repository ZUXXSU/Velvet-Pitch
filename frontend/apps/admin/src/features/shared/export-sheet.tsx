'use client';

import { useExport, type ExportFormat, type ExportScope } from '@velvet/api-client';
import { Banner, CheckboxRow, PillButton, SegmentedPills, Sheet, toast } from '@velvet/ui';
import { Download, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCan } from '@/components/guards';
import { useStepUpGate } from '@/components/step-up';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';

export interface ExportField {
  key: string;
  label: string;
  defaultOn?: boolean;
  contact?: boolean;
}

export const creatorExportFields: ExportField[] = [
  { key: 'name', label: 'Name', defaultOn: true },
  { key: 'handle', label: 'Handle', defaultOn: true },
  { key: 'category', label: 'Category', defaultOn: true },
  { key: 'tier', label: 'Tier', defaultOn: true },
  { key: 'city', label: 'City', defaultOn: true },
  { key: 'state', label: 'State' },
  { key: 'followers', label: 'Followers', defaultOn: true },
  { key: 'engagementRate', label: 'Engagement %', defaultOn: true },
  { key: 'avgViews', label: 'Avg views', defaultOn: true },
  { key: 'ratePaise', label: 'Rate (₹)' },
  { key: 'trustScore', label: 'Trust score', defaultOn: true },
  { key: 'premium', label: 'Premium' },
  { key: 'kycStatus', label: 'KYC status' },
  { key: 'collabs', label: 'Collabs' },
  { key: 'email', label: 'Email', contact: true },
  { key: 'whatsapp', label: 'WhatsApp', contact: true },
];

export const campaignExportFields: ExportField[] = [
  { key: 'title', label: 'Title', defaultOn: true },
  { key: 'brandName', label: 'Brand', defaultOn: true },
  { key: 'type', label: 'Type', defaultOn: true },
  { key: 'status', label: 'Status', defaultOn: true },
  { key: 'budgetPaise', label: 'Budget', defaultOn: true },
  { key: 'slots', label: 'Slots', defaultOn: true },
  { key: 'applicantsCount', label: 'Applicants', defaultOn: true },
  { key: 'deadline', label: 'Deadline', defaultOn: true },
  { key: 'createdAt', label: 'Created' },
];

export const payoutExportFields: ExportField[] = [
  { key: 'campaignTitle', label: 'Campaign', defaultOn: true },
  { key: 'creatorName', label: 'Creator', defaultOn: true },
  { key: 'grossPaise', label: 'Gross', defaultOn: true },
  { key: 'commissionPaise', label: 'Commission', defaultOn: true },
  { key: 'tdsPaise', label: 'TDS', defaultOn: true },
  { key: 'netPaise', label: 'Net', defaultOn: true },
  { key: 'status', label: 'Status', defaultOn: true },
  { key: 'expectedAt', label: 'Expected' },
  { key: 'paidAt', label: 'Paid at' },
  { key: 'utr', label: 'UTR' },
];

export interface ExportSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope: ExportScope;
  title?: string;
  fields: ExportField[];
  filters?: Record<string, unknown>;
  selectedIds?: string[];
}

export function ExportSheet({ open, onOpenChange, scope, title = 'Export', fields, filters, selectedIds }: ExportSheetProps) {
  const can = useCan();
  const { withStepUp } = useStepUpGate();
  const canContact = can(P.creatorReadContact);
  const [format, setFormat] = useState<Exclude<ExportFormat, 'pdf'>>('xlsx');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(fields.filter((f) => f.defaultOn).map((f) => f.key)));
  const exporter = useExport();

  useEffect(() => {
    if (open) setSelected(new Set(fields.filter((f) => f.defaultOn).map((f) => f.key)));
  }, [open, fields]);

  const visible = fields.filter((f) => !f.contact || canContact);
  const contactSelected = visible.some((f) => f.contact && selected.has(f.key));

  const toggle = (key: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const run = async () => {
    const body = {
      scope,
      format,
      fields: visible.filter((f) => selected.has(f.key)).map((f) => f.key),
      filters: { ...(filters ?? {}), ...(selectedIds?.length ? { ids: selectedIds } : {}) },
    };
    try {
      const job = await withStepUp(() => exporter.mutateAsync(body), {
        title: 'Verify to export',
        description: contactSelected
          ? 'This export includes creator contact details. Verify with MFA; the export and its fields are audited.'
          : 'Exports are audited. Verify with MFA to continue.',
      });
      if (!job) return;
      toast.success('Export ready', { description: 'Your download has started.' });
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={selectedIds?.length ? `${selectedIds.length} selected rows` : 'All rows matching the current filters'}
      footer={
        <PillButton fullWidth trailingIcon={<Download />} loading={exporter.isPending} disabled={selected.size === 0} onClick={() => void run()}>
          {exporter.isPending ? 'Preparing export…' : `Export ${format.toUpperCase()}`}
        </PillButton>
      }
    >
      <div className="space-y-6">
        <section>
          <h3 className="mb-2 px-1 text-label text-on-surface">Format</h3>
          <SegmentedPills
            fullWidth
            value={format}
            onChange={setFormat}
            options={[
              { value: 'xlsx', label: 'XLSX' },
              { value: 'csv', label: 'CSV' },
            ]}
          />
        </section>
        {contactSelected ? (
          <Banner tone="warning" icon={<Lock />} title="Contact fields selected">
            Exporting personal contact details requires a fresh MFA verification and is recorded against your account.
          </Banner>
        ) : null}
        <section>
          <div className="mb-1 flex items-center justify-between px-1">
            <h3 className="text-label text-on-surface">Fields</h3>
            <button
              type="button"
              className="text-caption text-accent-text hover:underline"
              onClick={() => setSelected(new Set(visible.filter((f) => !f.contact).map((f) => f.key)))}
            >
              Select all non-contact
            </button>
          </div>
          <div className="divide-y divide-outline/60">
            {visible.map((f) => (
              <CheckboxRow
                key={f.key}
                title={f.contact ? `${f.label} (contact)` : f.label}
                checked={selected.has(f.key)}
                onCheckedChange={(v) => toggle(f.key, v)}
              />
            ))}
          </div>
        </section>
      </div>
    </Sheet>
  );
}
