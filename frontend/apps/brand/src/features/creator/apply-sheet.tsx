'use client';

import { isApiError, useApply, type ApplyResult, type Campaign } from '@velvet/api-client';
import { Banner, DrawCheck, PillButton, PillTextarea, Sheet, SparkleBurst } from '@velvet/ui';
import Link from 'next/link';
import { useState } from 'react';
import { routes } from '@/lib/routes';

export function applyErrorMessage(e: unknown): string {
  if (isApiError(e)) {
    if (e.code === 'INSUFFICIENT_CREDITS') return 'You are out of application credits for this month.';
    if (e.code === 'ALREADY_APPLIED') return 'You have already applied to this campaign.';
    return e.message;
  }
  return 'Could not apply. Please try again.';
}

export function ApplySheet({ campaign, open, onOpenChange }: { campaign: Campaign; open: boolean; onOpenChange: (o: boolean) => void }) {
  const apply = useApply();
  const [note, setNote] = useState('');
  const [result, setResult] = useState<ApplyResult | null>(null);
  const [burst, setBurst] = useState(0);

  const submit = () =>
    apply.mutate(
      { id: campaign.id, note: note.trim() || undefined },
      {
        onSuccess: (r) => {
          setResult(r);
          setBurst((n) => n + 1);
        },
      },
    );

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) apply.reset();
      }}
      title={result ? 'Application sent' : `Apply to ${campaign.title}`}
      description={result ? undefined : `Uses ${campaign.creditCost} credit${campaign.creditCost === 1 ? '' : 's'}. The brand never sees your contact details.`}
      footer={
        result ? (
          <Link href={routes.creator.application(result.application.id)} className="block">
            <PillButton fullWidth>Track application</PillButton>
          </Link>
        ) : (
          <PillButton fullWidth loading={apply.isPending} onClick={submit}>
            Send application
          </PillButton>
        )
      }
    >
      {result ? (
        <div role="status" className="relative flex flex-col items-center gap-3 py-6 text-center">
          <SparkleBurst trigger={burst} />
          <span className="pop-in flex size-20 items-center justify-center rounded-full bg-gradient-primary text-on-primary shadow-[var(--shadow-soft)]">
            <DrawCheck size={40} />
          </span>
          <p className="text-title text-on-surface">You're in the running ✦</p>
          <p className="text-body text-on-surface-variant">
            {result.creditsCharged} credit used · {result.balanceAfter} left this month
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {apply.isError ? <Banner tone="danger">{applyErrorMessage(apply.error)}</Banner> : null}
          <PillTextarea
            label="Note to the brand"
            hint="Optional. Why you're a great fit, in a line or two."
            rows={4}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      )}
    </Sheet>
  );
}
