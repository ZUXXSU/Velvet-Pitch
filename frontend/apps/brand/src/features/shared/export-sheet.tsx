'use client';

import { useExport, type ExportFormat, type ExportScope, type ReportRange } from '@velvet/api-client';
import { CheckboxRow, PillButton, SegmentedPills, Sheet, toast } from '@velvet/ui';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { rangeOptions } from '@/lib/labels';

export interface ExportField {
  key: string;
  label: string;
  defaultOn?: boolean;
}

export const applicantExportFields: ExportField[] = [
  { key: 'campaignTitle', label: 'Campaign', defaultOn: true },
  { key: 'creatorName', label: 'Creator name', defaultOn: true },
  { key: 'handle', label: 'Handle', defaultOn: true },
  { key: 'tier', label: 'Tier', defaultOn: true },
  { key: 'category', label: 'Category' },
  { key: 'city', label: 'City' },
  { key: 'followers', label: 'Followers', defaultOn: true },
  { key: 'engagementRate', label: 'Engagement %', defaultOn: true },
  { key: 'avgViews', label: 'Avg views' },
  { key: 'status', label: 'Status', defaultOn: true },
  { key: 'appliedAt', label: 'Applied at', defaultOn: true },
  { key: 'trustScore', label: 'Trust score' },
  { key: 'liveLink', label: 'Live link' },
];

export const campaignExportFields: ExportField[] = [
  { key: 'title', label: 'Campaign', defaultOn: true },
  { key: 'type', label: 'Type', defaultOn: true },
  { key: 'status', label: 'Status', defaultOn: true },
  { key: 'budgetPaise', label: 'Budget (₹)', defaultOn: true },
  { key: 'slots', label: 'Slots', defaultOn: true },
  { key: 'slotsFilled', label: 'Slots filled', defaultOn: true },
  { key: 'applicantsCount', label: 'Applicants', defaultOn: true },
  { key: 'deadline', label: 'Deadline', defaultOn: true },
];

export interface ExportSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope: ExportScope;
  title?: string;
  fields: ExportField[];
  filters?: Record<string, string | number | boolean | string[] | undefined>;
  defaultRange?: ReportRange;
}

function cleanFilters(filters: ExportSheetProps['filters']) {
  if (!filters) return undefined;
  const out: Record<string, string | number | boolean | string[]> = {};
  for (const [k, v] of Object.entries(filters)) if (v !== undefined) out[k] = v;
  return out;
}

export function ExportSheet({ open, onOpenChange, scope, title = 'Export data', fields, filters, defaultRange = '30d' }: ExportSheetProps) {
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [range, setRange] = useState<ReportRange>(defaultRange);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(fields.filter((f) => f.defaultOn).map((f) => f.key)));
  const exporter = useExport();

  const toggle = (key: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const run = () => {
    exporter.mutate(
      { scope, format, range, fields: fields.filter((f) => selected.has(f.key)).map((f) => f.key), filters: cleanFilters(filters) },
      {
        onSuccess: () => {
          toast.success('Export ready', { description: 'Your download has started.' });
          onOpenChange(false);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Exports never include creator contact details."
      footer={
        <PillButton
          fullWidth
          trailingIcon={<Download />}
          loading={exporter.isPending}
          disabled={selected.size === 0}
          onClick={run}
        >
          {exporter.isPending ? 'Preparing export…' : `Download ${format.toUpperCase()}`}
        </PillButton>
      }
    >
      <div className="space-y-6">
        <section>
          <h3 className="mb-2 px-1 text-label text-on-surface">Format</h3>
          <SegmentedPills<ExportFormat>
            fullWidth
            value={format}
            onChange={setFormat}
            options={[
              { value: 'xlsx', label: 'XLSX' },
              { value: 'csv', label: 'CSV' },
              { value: 'pdf', label: 'PDF' },
            ]}
          />
        </section>
        <section>
          <h3 className="mb-2 px-1 text-label text-on-surface">Date range</h3>
          <SegmentedPills<ReportRange> fullWidth size="sm" value={range} onChange={setRange} options={rangeOptions} />
        </section>
        <section>
          <h3 className="mb-1 px-1 text-label text-on-surface">Fields</h3>
          <div className="divide-y divide-outline/60">
            {fields.map((f) => (
              <CheckboxRow key={f.key} title={f.label} checked={selected.has(f.key)} onCheckedChange={(v) => toggle(f.key, v)} />
            ))}
          </div>
        </section>
      </div>
    </Sheet>
  );
}
