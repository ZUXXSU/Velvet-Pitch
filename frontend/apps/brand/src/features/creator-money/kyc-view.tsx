'use client';

import { useKyc, useKycActions, useUpload, type KycDocType, type KycOverview, type KycStatus } from '@velvet/api-client';
import { Banner, ErrorState, GlassCard, PageHeader, PillButton, PillInput, Sheet, SkeletonList, StatusChip, formatDate, toast } from '@velvet/ui';
import { Building2, CreditCard, FileCheck2, Fingerprint, Receipt, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { errorMessage } from '@/lib/errors';

const statusLabel: Record<KycStatus, string> = { not_started: 'Not started', pending: 'Under review', verified: 'Verified', rejected: 'Rejected', skipped: 'Skipped' };
type FormKind = 'pan' | 'bank' | 'gst';

function DocRow({ icon, title, doc, detail, action }: { icon: ReactNode; title: string; doc?: KycOverview['docs'][number]; detail?: string; action?: ReactNode }) {
  const status = doc?.status ?? 'not_started';
  return (
    <li className="glass flex min-w-0 flex-wrap items-center gap-3 rounded-card p-4 [&>svg]:size-6">
      <span className="shrink-0 text-accent-text [&_svg]:size-6">{icon}</span>
      <span className="min-w-0 flex-1 basis-40">
        <span className="block break-words text-label font-semibold text-on-surface">{title}</span>
        {detail ? <span className="block break-words text-caption text-on-surface-variant">{detail}</span> : null}
        {doc?.rejectReason ? <span className="block break-words text-caption text-danger">Rejected: {doc.rejectReason}</span> : null}
        {doc?.updatedAt ? <span className="block text-caption text-on-surface-variant">Updated {formatDate(doc.updatedAt)}</span> : null}
      </span>
      <StatusChip status={status} label={statusLabel[status]} />
      {action}
    </li>
  );
}

export function KycView() {
  const q = useKyc();
  const a = useKycActions();
  const [form, setForm] = useState<FormKind | null>(null);
  const [v, setV] = useState({ pan: '', nameOnPan: '', holderName: '', accountNumber: '', ifsc: '', gstin: '' });
  const onErr = (e: unknown) => toast.error(errorMessage(e));
  const upload = useUpload('kyc_document');
  const pickCheque = (f: File | undefined) => {
    if (!f) return;
    upload.mutate(f, {
      onSuccess: (key) => a.document.mutate({ type: 'cancelled_cheque', key }, { onSuccess: () => toast.success('Cheque uploaded'), onError: onErr }),
      onError: onErr,
    });
  };

  if (q.isPending) return <SkeletonList rows={5} />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const k = q.data;
  const doc = (t: KycDocType) => k.docs.find((d) => d.type === t);
  const locked = k.overallStatus === 'verified';
  const close = () => setForm(null);

  const save = () => {
    if (form === 'pan') a.pan.mutate({ pan: v.pan.trim().toUpperCase(), nameOnPan: v.nameOnPan.trim() }, { onSuccess: () => (close(), toast.success('PAN saved')), onError: onErr });
    if (form === 'bank')
      a.bank.mutate(
        { holderName: v.holderName.trim(), accountNumber: v.accountNumber.trim(), ifsc: v.ifsc.trim().toUpperCase() },
        { onSuccess: () => (close(), toast.success('Bank account saved')), onError: onErr },
      );
    if (form === 'gst') a.gst.mutate({ gstin: v.gstin.trim().toUpperCase() }, { onSuccess: () => (close(), toast.success('GST saved')), onError: onErr });
  };
  const busy = a.pan.isPending || a.bank.isPending || a.gst.isPending;
  const valid =
    form === 'pan'
      ? /^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(v.pan.trim()) && v.nameOnPan.trim().length > 1
      : form === 'bank'
        ? v.holderName.trim().length > 1 && /^\d{6,18}$/.test(v.accountNumber.trim()) && /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(v.ifsc.trim())
        : /^[0-9A-Za-z]{15}$/.test(v.gstin.trim());

  const edit = (kind: FormKind, label: string) =>
    locked ? null : (
      <PillButton size="sm" variant="secondary" trailingIcon={null} onClick={() => setForm(kind)}>
        {label}
      </PillButton>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader align="start" title="KYC" subtitle="Verify your identity and bank account to receive payouts." />
      <GlassCard radius="xl" padding="lg" className="fade-up flex flex-wrap items-center gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <ShieldCheck className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-h3 text-on-surface">Verification</p>
          <p className="text-caption text-on-surface-variant">
            {k.overallStatus === 'verified' ? 'You are verified. Payouts are enabled.' : k.overallStatus === 'pending' ? 'We are reviewing your documents.' : 'Complete each step, then submit.'}
          </p>
        </div>
        <StatusChip status={k.overallStatus} label={statusLabel[k.overallStatus]} />
      </GlassCard>
      {k.overallStatus === 'rejected' ? <Banner tone="danger">Some documents were rejected. Fix them and submit again.</Banner> : null}
      <ul className="stagger-in space-y-3">
        <DocRow icon={<CreditCard />} title="PAN card" doc={doc('pan')} detail={doc('pan')?.last4 ? `•••• ${doc('pan')?.last4}` : 'Enter your PAN exactly as printed.'} action={edit('pan', doc('pan') ? 'Update' : 'Add')} />
        <DocRow
          icon={<Fingerprint />}
          title="Aadhaar via DigiLocker"
          doc={doc('aadhaar')}
          detail="Securely verified through DigiLocker."
          action={
            locked ? null : (
              <PillButton
                size="sm"
                variant="secondary"
                trailingIcon={null}
                loading={a.aadhaar.isPending}
                onClick={() => a.aadhaar.mutate(undefined, { onSuccess: (r) => window.location.assign(r.redirectUrl), onError: onErr })}
              >
                Connect
              </PillButton>
            )
          }
        />
        <DocRow icon={<FileCheck2 />} title="Cancelled cheque" doc={doc('cancelled_cheque')}
          detail={upload.isPending ? `Uploading ${Math.round(upload.progress * 100)}%` : 'A photo or PDF of a cancelled cheque for your payout account.'}
          action={
            locked ? null : (
              <label className="press inline-flex cursor-pointer items-center rounded-pill bg-chip px-3 py-1.5 text-label font-semibold text-on-surface">
                {upload.isPending || a.document.isPending ? 'Uploading…' : doc('cancelled_cheque')?.hasFile ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="sr-only"
                  disabled={upload.isPending || a.document.isPending}
                  onChange={(e) => {
                    pickCheque(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            )
          }
        />
        <DocRow
          icon={<Building2 />}
          title="Bank account"
          doc={doc('bank_account')}
          detail={k.payoutAccount ? `${k.payoutAccount.holderName} · •••• ${k.payoutAccount.accountLast4} · ${k.payoutAccount.ifsc}` : 'Payouts are sent to this account.'}
          action={edit('bank', k.payoutAccount ? 'Update' : 'Add')}
        />
        <DocRow
          icon={<Receipt />}
          title="GST (optional)"
          doc={doc('gst')}
          detail="Only needed if you are GST-registered."
          action={
            locked ? null : (
              <span className="flex flex-wrap gap-2">
                {edit('gst', 'Add')}
                {doc('gst')?.status === 'skipped' ? null : (
                  <PillButton size="sm" variant="ghost" trailingIcon={null} loading={a.gst.isPending} onClick={() => a.gst.mutate({ skip: true }, { onError: onErr })}>
                    Skip
                  </PillButton>
                )}
              </span>
            )
          }
        />
      </ul>
      {locked ? null : (
        <div className="flex justify-end">
          <PillButton loading={a.submit.isPending} onClick={() => a.submit.mutate(undefined, { onSuccess: () => toast.success('Submitted for verification'), onError: onErr })}>
            {k.overallStatus === 'pending' ? 'Re-submit for verification' : 'Submit for verification'}
          </PillButton>
        </div>
      )}
      <Sheet
        open={!!form}
        onOpenChange={(o) => !o && close()}
        title={form === 'pan' ? 'PAN details' : form === 'bank' ? 'Bank account' : 'GST details'}
        footer={
          <PillButton fullWidth disabled={!valid} loading={busy} onClick={save}>
            Save
          </PillButton>
        }
      >
        <div className="space-y-4">
          {form === 'pan' ? (
            <>
              <PillInput label="PAN" maxLength={10} autoCapitalize="characters" value={v.pan} onChange={(e) => setV({ ...v, pan: e.target.value })} />
              <PillInput label="Name on PAN" value={v.nameOnPan} onChange={(e) => setV({ ...v, nameOnPan: e.target.value })} />
            </>
          ) : form === 'bank' ? (
            <>
              <PillInput label="Account holder name" value={v.holderName} onChange={(e) => setV({ ...v, holderName: e.target.value })} />
              <PillInput label="Account number" inputMode="numeric" value={v.accountNumber} onChange={(e) => setV({ ...v, accountNumber: e.target.value })} />
              <PillInput label="IFSC" maxLength={11} value={v.ifsc} onChange={(e) => setV({ ...v, ifsc: e.target.value })} />
            </>
          ) : (
            <PillInput label="GSTIN" maxLength={15} value={v.gstin} onChange={(e) => setV({ ...v, gstin: e.target.value })} />
          )}
        </div>
      </Sheet>
    </div>
  );
}
