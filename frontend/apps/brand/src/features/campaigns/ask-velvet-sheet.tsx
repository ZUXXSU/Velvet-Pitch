'use client';

import { useRequestCampaign } from '@velvet/api-client';
import { Banner, PillButton, PillTextarea, Sheet, toast } from '@velvet/ui';
import { CheckCircle2, Send } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const MIN = 40;

export function AskVelvetSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [brief, setBrief] = useState('');
  const [touched, setTouched] = useState(false);
  const request = useRequestCampaign();
  const tooShort = brief.trim().length < MIN;

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setTimeout(() => {
        request.reset();
        setBrief('');
        setTouched(false);
      }, 300);
    }
  };

  const submit = () => {
    setTouched(true);
    if (tooShort) return;
    request.mutate(brief.trim(), { onError: (e) => toast.error(errorMessage(e)) });
  };

  return (
    <Sheet
      open={open}
      onOpenChange={close}
      title={request.isSuccess ? 'Brief sent' : 'Ask Velvet Pitch to build it'}
      description={request.isSuccess ? undefined : 'Tell us what you want — our campaign team drafts it for you within one business day.'}
      footer={
        request.isSuccess ? (
          <PillButton fullWidth variant="secondary" trailingIcon={null} onClick={() => close(false)}>
            Done
          </PillButton>
        ) : (
          <PillButton fullWidth trailingIcon={<Send />} loading={request.isPending} onClick={submit}>
            Send brief
          </PillButton>
        )
      }
    >
      {request.isSuccess ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="size-8" />
          </span>
          <p className="text-title text-on-surface">We’re on it</p>
          <p className="max-w-sm text-body text-on-surface-variant">
            A Velvet Pitch campaign manager will review your brief and share a draft campaign in your dashboard. You’ll get a notification.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <PillTextarea
            label="Your brief"
            rows={7}
            maxLength={2000}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            onBlur={() => setTouched(true)}
            placeholder="Product, goal, budget range, creator profile (category, cities, languages), deliverables and timeline…"
            error={touched && tooShort ? `Please add a bit more detail (at least ${MIN} characters).` : null}
            hint={`${brief.trim().length}/${MIN}+ characters`}
          />
          <Banner tone="info">Contact details and external links in briefs are automatically removed.</Banner>
        </div>
      )}
    </Sheet>
  );
}
