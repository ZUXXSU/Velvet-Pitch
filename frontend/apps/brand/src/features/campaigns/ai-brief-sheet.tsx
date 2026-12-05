'use client';

import { isPaywallError, useAiBrief, type AiBrief, type AiBriefGoal, type AiBriefTone } from '@velvet/api-client';
import { PillButton, PillInput, SegmentedPills, Sheet, rupeesToPaise, toast } from '@velvet/ui';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const goals: { value: AiBriefGoal; label: string }[] = [
  { value: 'awareness', label: 'Awareness' },
  { value: 'sales', label: 'Sales' },
  { value: 'app_installs', label: 'Installs' },
  { value: 'launch', label: 'Launch' },
  { value: 'ugc', label: 'UGC' },
];
const tones: { value: AiBriefTone; label: string }[] = [
  { value: 'fun', label: 'Fun' },
  { value: 'premium', label: 'Premium' },
  { value: 'informative', label: 'Informative' },
  { value: 'emotional', label: 'Emotional' },
];

export function AiBriefSheet({
  open,
  onOpenChange,
  category,
  amount,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: string;
  amount?: string;
  onApply: (brief: AiBrief) => void;
}) {
  const [product, setProduct] = useState('');
  const [goal, setGoal] = useState<AiBriefGoal>('awareness');
  const [tone, setTone] = useState<AiBriefTone>('fun');
  const write = useAiBrief();
  const valid = product.trim().length >= 3;

  const submit = () => {
    if (!valid) return;
    write.mutate(
      { product: product.trim(), goal, tone, category: category || undefined, budgetPaise: (amount && rupeesToPaise(amount)) || undefined },
      {
        onSuccess: (b) => {
          onApply(b);
          toast.success('Brief drafted ✨', { description: 'Review and tweak the fields before publishing.' });
          onOpenChange(false);
        },
        onError: (e) => {
          if (isPaywallError(e)) onOpenChange(false);
          else toast.error(errorMessage(e));
        },
      },
    );
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="✨ Write with AI"
      description="Describe your product and we’ll draft the title, deliverables and guidelines."
      footer={
        <PillButton fullWidth leadingIcon={<Sparkles />} trailingIcon={null} disabled={!valid} loading={write.isPending} onClick={submit}>
          Write my brief
        </PillButton>
      }
    >
      <div className="space-y-5">
        <PillInput label="Product" required placeholder="e.g. Vitamin C glow serum" maxLength={200} value={product} onChange={(e) => setProduct(e.target.value)} />
        <div className="space-y-2">
          <p className="px-1 text-label text-on-surface">Goal</p>
          <div className="max-w-full overflow-x-auto">
            <SegmentedPills ariaLabel="Goal" size="sm" value={goal} onChange={setGoal} options={goals} />
          </div>
        </div>
        <div className="space-y-2">
          <p className="px-1 text-label text-on-surface">Tone</p>
          <div className="max-w-full overflow-x-auto">
            <SegmentedPills ariaLabel="Tone" size="sm" value={tone} onChange={setTone} options={tones} />
          </div>
        </div>
      </div>
    </Sheet>
  );
}
