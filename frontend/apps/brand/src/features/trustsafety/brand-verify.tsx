'use client';

import { useBrandVerificationStatus, useCheckGstin, useSubmitBrandVerification, useUpload, type BrandDocumentType } from '@velvet/api-client';
import { Banner, ErrorState, Field, GlassCard, PillButton, SkeletonCard, StatusChip, cn, formatDate, pillButtonClass, toast, toneClass } from '@velvet/ui';
import { BadgeCheck, CheckCircle2, FileUp, Loader2, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const DOC_TYPES: { value: BrandDocumentType; label: string }[] = [
  { value: 'gst_certificate', label: 'GST certificate' },
  { value: 'cin', label: 'Certificate of incorporation' },
  { value: 'trade', label: 'Trade licence' },
];
const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp';
const CIN_RE = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;
const inputCls = 'w-full rounded-field bg-surface-muted px-3 py-2.5 text-body uppercase text-on-surface outline-none focus:ring-2 focus:ring-accent';

export function VerifiedBadge({ className }: { className?: string }) {
  return (
    <span className={cn('pop-in inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-label font-semibold ring-1', toneClass.success, className)}>
      <BadgeCheck className="size-4" aria-hidden />
      Verified business
    </span>
  );
}

function DocUploader({ onAdd }: { onAdd: (d: { type: BrandDocumentType; key: string; name: string }) => void }) {
  const upload = useUpload('brand_document');
  const [type, setType] = useState<BrandDocumentType>('gst_certificate');
  const pick = (file: File | undefined) => {
    if (!file) return;
    upload.mutate(file, {
      onSuccess: (key) => onAdd({ type, key, name: file.name.slice(0, 160) }),
      onError: (e) => toast.error(errorMessage(e)),
    });
  };
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Document type" htmlFor="doc-type" className="min-w-[200px] flex-1">
        <select id="doc-type" value={type} onChange={(e) => setType(e.target.value as BrandDocumentType)} className="w-full rounded-field bg-surface-muted px-3 py-2.5 text-body text-on-surface outline-none focus:ring-2 focus:ring-accent">
          {DOC_TYPES.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </Field>
      <label className={cn(pillButtonClass({ size: 'md' }), 'cursor-pointer', upload.isPending && 'pointer-events-none opacity-70')}>
        {upload.isPending ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
        {upload.isPending ? `Uploading ${Math.round(upload.progress * 100)}%` : 'Upload file'}
        <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
    </div>
  );
}

export function BrandVerify() {
  const status = useBrandVerificationStatus();
  const submit = useSubmitBrandVerification();
  const [gstin, setGstin] = useState('');
  const [cin, setCin] = useState('');
  const [legalName, setLegalName] = useState('');
  const [docs, setDocs] = useState<{ type: BrandDocumentType; key: string; name: string }[]>([]);
  const check = useCheckGstin(gstin);
  if (status.isPending) return <SkeletonCard lines={5} />;
  if (status.isError || !status.data) return <ErrorState error={status.error} onRetry={() => void status.refetch()} />;
  const s = status.data;
  const latest = s.latest;
  const cinOk = !cin.trim() || CIN_RE.test(cin.trim().toUpperCase());
  const canSubmit = !!check.data?.valid && cinOk && docs.length > 0;
  const pending = latest?.status === 'pending';
  const onSubmit = () =>
    submit.mutate(
      { gstin: gstin.trim().toUpperCase(), cin: cin.trim().toUpperCase() || undefined, legalName: legalName.trim() || undefined, documents: docs },
      {
        onSuccess: (r) => {
          if (r.status === 'auto_approved') toast.success('You’re verified', { description: 'Your GSTIN checked out instantly.' });
          else toast.success('Submitted for review', { description: 'Our team usually reviews within one business day.' });
          setDocs([]);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  return (
    <div className="space-y-6">
      <GlassCard className="fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-title text-on-surface">{s.legalName ?? 'Your business'}</p>
            <p className="text-caption text-on-surface-variant">{s.gstin ? `GSTIN ${s.gstin}` : 'No GSTIN on file yet'}</p>
          </div>
          {s.verified ? <VerifiedBadge /> : latest ? <StatusChip status={latest.status} label={latest.status === 'auto_approved' ? 'Auto approved' : undefined} size="md" /> : null}
        </div>
        {s.verified && s.verifiedAt ? <p className="mt-2 text-caption text-on-surface-variant">Verified {formatDate(s.verifiedAt)}</p> : null}
        {latest?.status === 'rejected' ? (
          <Banner tone="danger" title="Verification was rejected" className="mt-4">
            {latest.reason ?? 'Please re-submit with clearer documents.'}
          </Banner>
        ) : null}
        {pending ? (
          <Banner tone="info" title="Under review" className="mt-4">
            Submitted {formatDate(latest.createdAt)} with {latest.documents.length} document{latest.documents.length === 1 ? '' : 's'}. We’ll notify you once it’s decided.
          </Banner>
        ) : null}
      </GlassCard>

      {!s.verified && !pending ? (
        <GlassCard title="Verify your business" description="Brands with a verified GSTIN get a trust badge and creators respond faster." className="fade-up">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="GSTIN"
              htmlFor="gstin"
              required
              error={gstin.length === 15 && check.data && !check.data.valid ? check.data.reason ?? 'Invalid GSTIN' : null}
              hint={check.data?.valid ? `Valid · state ${check.data.stateCode}${check.data.pan ? ` · PAN ${check.data.pan}` : ''}` : '15 characters, e.g. 27AAPFU0939F1ZV'}
            >
              <div className="relative">
                <input id="gstin" value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase().replace(/\s/g, ''))} className={cn(inputCls, 'pr-10')} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  {check.isFetching ? <Loader2 className="size-4 animate-spin text-on-surface-variant" /> : check.data?.valid ? <CheckCircle2 className="pop-in size-5 text-success" /> : gstin.length === 15 && check.data ? <XCircle className="pop-in size-5 text-danger" /> : null}
                </span>
              </div>
            </Field>
            <Field label="CIN (optional)" htmlFor="cin" error={cinOk ? null : 'CIN must look like U74999MH2020PTC123456'}>
              <input id="cin" value={cin} maxLength={21} onChange={(e) => setCin(e.target.value.toUpperCase())} className={inputCls} />
            </Field>
            <Field label="Legal name (optional)" htmlFor="legal-name" className="md:col-span-2">
              <input id="legal-name" value={legalName} maxLength={160} onChange={(e) => setLegalName(e.target.value)} className={cn(inputCls, 'normal-case')} />
            </Field>
          </div>
          <div className="mt-6 space-y-3">
            <p className="text-label text-on-surface">Documents</p>
            <DocUploader onAdd={(d) => setDocs((x) => (x.length >= 6 ? x : [...x, d]))} />
            {docs.length ? (
              <ul className="stagger-in space-y-2">
                {docs.map((d, i) => (
                  <li key={d.key} className="flex items-center gap-3 rounded-[16px] bg-surface-muted px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-label text-on-surface">{d.name}</span>
                      <span className="block text-caption text-on-surface-variant">{DOC_TYPES.find((t) => t.value === d.type)?.label}</span>
                    </span>
                    <button type="button" aria-label={`Remove ${d.name}`} className="rounded-full p-2 text-on-surface-variant hover:bg-surface-solid" onClick={() => setDocs((x) => x.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-caption text-on-surface-variant">Add at least one document (PDF or image).</p>
            )}
          </div>
          <div className="mt-6 flex justify-end">
            <PillButton size="md" disabled={!canSubmit} loading={submit.isPending} onClick={onSubmit}>
              Submit for verification
            </PillButton>
          </div>
        </GlassCard>
      ) : null}
    </div>
  );
}
