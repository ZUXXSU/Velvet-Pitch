'use client';

import { isApiError, useReport, type ReportReason, type ReportTarget } from '@velvet/api-client';
import { Banner, CircleIconButton, DrawCheck, PillButton, PillTextarea, Sheet, cn } from '@velvet/ui';
import { Flag } from 'lucide-react';
import { useState } from 'react';

export const reportReasons: { value: ReportReason; label: string }[] = [
  { value: 'fraud', label: 'Fraud or scam' },
  { value: 'non_payment', label: 'Non-payment' },
  { value: 'fake_followers', label: 'Fake followers' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'ip', label: 'Copyright or IP' },
  { value: 'contact_leak', label: 'Sharing contact details' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Something else' },
];

export function reportErrorMessage(e: unknown): string {
  if (isApiError(e)) {
    if (e.code === 'ALREADY_REPORTED') return 'You have already reported this. Our team is on it.';
    if (e.code === 'RATE_LIMITED' || e.status === 429) return 'You have sent a lot of reports today. Please try again tomorrow.';
    if (e.status === 401) return 'Please sign in to report.';
    return e.message;
  }
  return 'Could not send the report.';
}

export function ReportButton({ targetType, targetId, targetName, size = 'md' }: { targetType: ReportTarget; targetId: string; targetName: string; size?: 'sm' | 'md' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <CircleIconButton label={`Report ${targetName}`} icon={<Flag />} size={size} variant="muted" onClick={() => setOpen(true)} />
      <ReportSheet open={open} onOpenChange={setOpen} targetType={targetType} targetId={targetId} targetName={targetName} />
    </>
  );
}

export function ReportSheet({
  open,
  onOpenChange,
  targetType,
  targetId,
  targetName,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  targetType: ReportTarget;
  targetId: string;
  targetName: string;
}) {
  const report = useReport();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const done = report.isSuccess;

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          report.reset();
          setReason(null);
          setDetails('');
        }
      }}
      title={done ? 'Thanks for telling us' : `Report ${targetName}`}
      description={done ? undefined : 'Reports are confidential. False reports lower your report credibility.'}
      footer={
        done ? (
          <PillButton fullWidth onClick={() => onOpenChange(false)}>
            Done
          </PillButton>
        ) : (
          <PillButton
            fullWidth
            variant="danger"
            disabled={!reason}
            loading={report.isPending}
            onClick={() => reason && report.mutate({ targetType, targetId, reason, details: details.trim() || undefined })}
          >
            Send report
          </PillButton>
        )
      }
    >
      {done ? (
        <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="pop-in flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
            <DrawCheck size={32} />
          </span>
          <p className="text-body text-on-surface-variant">Our trust team reviews every report, usually within a day.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {report.isError ? <Banner tone="danger">{reportErrorMessage(report.error)}</Banner> : null}
          <div role="radiogroup" aria-label="Reason" className="stagger-in grid grid-cols-1 gap-2 sm:grid-cols-2">
            {reportReasons.map((r) => (
              <button
                key={r.value}
                type="button"
                role="radio"
                aria-checked={reason === r.value}
                onClick={() => setReason(r.value)}
                className={cn(
                  'rounded-card bg-surface-solid px-4 py-3 text-left text-label text-on-surface ring-2 transition-[box-shadow,transform] active:scale-[0.98]',
                  reason === r.value ? 'ring-danger' : 'ring-transparent hover:ring-outline',
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
          <PillTextarea label="Details" hint="Optional. What happened?" rows={3} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
        </div>
      )}
    </Sheet>
  );
}
