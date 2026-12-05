'use client';

import { downloadUrl, useCreatorProfile, useJob, useRateCard } from '@velvet/api-client';
import { Banner, DrawCheck, GlassCard, PageHeader, PillButton, PillInput, PillTextarea, SparkleBurst, VelvetLoader, circleIconButtonClass, rupeesToPaise } from '@velvet/ui';
import { Download, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { RateSuggestionsPanel } from '@/features/discovery/rate-suggestions-panel';

export default function RateCardPage() {
  const profile = useCreatorProfile();
  const rate = useRateCard();
  const [brandName, setBrandName] = useState('');
  const [amount, setAmount] = useState('');
  const [items, setItems] = useState<string[]>(['1 Instagram reel']);
  const [draft, setDraft] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const job = useJob(jobId);
  const ready = job.data?.status === 'done';

  useEffect(() => {
    if (!amount && profile.data?.ratePaise) setAmount(String(profile.data.ratePaise / 100));
  }, [profile.data, amount]);

  const generate = () => {
    const paise = rupeesToPaise(amount);
    if (!brandName.trim()) return setError('Add the brand name');
    if (!paise) return setError('Enter your rate in ₹');
    if (!items.length) return setError('Add at least one deliverable');
    setError(null);
    rate.mutate(
      { brandName: brandName.trim(), ratePaise: paise, deliverables: items.map((label) => ({ label })), notes: notes.trim() || undefined },
      { onSuccess: (r) => setJobId(r.jobId), onError: (e) => setError(errorMessage(e)) },
    );
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader align="start" title="Rate card" subtitle="A polished PDF rate card for any brand, in seconds." />
      <RateSuggestionsPanel />
      <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <PillInput label="Brand name" value={brandName} onChange={(e) => setBrandName(e.target.value)} />
        <PillInput label="Your rate" prefix="₹" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <div className="space-y-2">
          <PillInput
            label="Deliverables"
            placeholder="e.g. 2 stories"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && draft.trim()) {
                e.preventDefault();
                setItems((s) => [...s, draft.trim()]);
                setDraft('');
              }
            }}
            trailing={
              <button
                type="button"
                aria-label="Add deliverable"
                className={circleIconButtonClass('muted', 'md')}
                onClick={() => {
                  if (!draft.trim()) return;
                  setItems((s) => [...s, draft.trim()]);
                  setDraft('');
                }}
              >
                <Plus />
              </button>
            }
          />
          <ul aria-label="Deliverables list" className="flex flex-wrap gap-2">
            {items.map((d) => (
              <li key={d} className="chip-pop pearl inline-flex items-center gap-1 rounded-pill bg-chip py-1 pl-3 pr-1 text-label text-on-surface">
                {d}
                <button type="button" aria-label={`Remove ${d}`} onClick={() => setItems((s) => s.filter((x) => x !== d))} className="rounded-full p-1 hover:bg-white/40">
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <PillTextarea label="Notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="relative flex items-center justify-end gap-3">
          <SparkleBurst trigger={ready ? 1 : 0} />
          {jobId && !ready && job.data?.status !== 'failed' ? <VelvetLoader size={36} label="Generating" /> : null}
          {ready && job.data?.resultUrl ? (
            <PillButton variant="secondary" trailingIcon={<Download />} onClick={() => downloadUrl(job.data!.resultUrl as string, `rate-card-${brandName || 'velvet'}.pdf`)}>
              <DrawCheck size={18} className="mr-1 text-success" /> Download PDF
            </PillButton>
          ) : null}
          <PillButton loading={rate.isPending} onClick={generate}>
            Generate
          </PillButton>
        </div>
        {job.data?.status === 'failed' ? <Banner tone="danger">{job.data.error ?? 'Could not generate the rate card'}</Banner> : null}
      </GlassCard>
    </div>
  );
}
