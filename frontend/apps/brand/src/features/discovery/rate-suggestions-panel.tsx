'use client';

import { useCreatorRates, useRateSuggestions, useSaveCreatorRates, type RateDeliverable } from '@velvet/api-client';
import { GlassCard, PillButton, PillInput, formatPaise, rupeesToPaise, toast } from '@velvet/ui';
import { Lightbulb } from 'lucide-react';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/errors';

const LABELS: Record<RateDeliverable, string> = { reel: 'Reel', post: 'Feed post', story: 'Story', video: 'YouTube video', ugc: 'UGC video', live: 'Live session' };

export function RateSuggestionsPanel() {
  const sug = useRateSuggestions();
  const rates = useCreatorRates();
  const save = useSaveCreatorRates();
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!rates.data) return;
    setDraft(Object.fromEntries(rates.data.data.map((r) => [r.deliverable, String(r.minPaise / 100)])));
  }, [rates.data]);

  const items = sug.data?.items ?? [];
  const onSave = () => {
    const out = Object.entries(draft)
      .map(([deliverable, v]) => ({ deliverable: deliverable as RateDeliverable, minPaise: rupeesToPaise(v) ?? 0, maxPaise: null }))
      .filter((i) => i.minPaise > 0);
    save.mutate(out, { onSuccess: () => toast.success('Rates saved'), onError: (e) => toast.error(errorMessage(e)) });
  };

  if (!items.length) return null;
  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Lightbulb className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-title text-on-surface">Your rates</h2>
          <p className="text-caption text-on-surface-variant">
            Suggested for {sug.data?.band} followers · {sug.data?.engagementRate}% engagement · {sug.data?.category}
            {sug.data?.sample ? ` · based on ${sug.data.sample} campaign budgets` : ' · based on platform baselines'}
          </p>
        </div>
      </div>
      <ul className="stagger-in space-y-3">
        {items.map((i) => (
          <li key={i.deliverable} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_160px]">
            <div className="min-w-0">
              <p className="text-label font-semibold text-on-surface">{LABELS[i.deliverable]}</p>
              <p className="text-caption tabular text-on-surface-variant">
                Suggested {formatPaise(i.lowPaise)} – {formatPaise(i.highPaise)}
                <button type="button" className="ms-2 font-semibold text-accent-text hover:underline" onClick={() => setDraft((d) => ({ ...d, [i.deliverable]: String(i.midPaise / 100) }))}>
                  Use {formatPaise(i.midPaise)}
                </button>
              </p>
            </div>
            <PillInput aria-label={`${LABELS[i.deliverable]} price`} prefix="₹" inputMode="decimal" value={draft[i.deliverable] ?? ''} placeholder="—" onChange={(e) => setDraft((d) => ({ ...d, [i.deliverable]: e.target.value }))} />
          </li>
        ))}
      </ul>
      <PillButton variant="ink" size="md" onClick={onSave} disabled={save.isPending}>
        Save rates
      </PillButton>
    </GlassCard>
  );
}
