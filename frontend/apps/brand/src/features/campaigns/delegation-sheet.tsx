'use client';

import { useDelegation, useUpdateDelegation, type DelegationRules } from '@velvet/api-client';
import { Banner, ErrorState, PillButton, Sheet, Skeleton, Slider, SwitchRow, formatCount, toast } from '@velvet/ui';
import { Check, ShieldCheck, Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { errorMessage } from '@/lib/errors';

const DEFAULTS = { minEngagement: 3, minFollowers: 10_000, minTrustScore: 70 };

function RuleRow({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div className="rounded-card bg-surface-muted px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-label text-on-surface">{label}</span>
        <span className="text-title tabular text-on-surface">{value}</span>
      </div>
      {children}
    </div>
  );
}

function DelegationForm({ campaignId, initial, onDone }: { campaignId: string; initial: DelegationRules; onDone: () => void }) {
  const save = useUpdateDelegation();
  const [rules, setRules] = useState<DelegationRules>(() => ({
    ...initial,
    minEngagement: initial.minEngagement ?? DEFAULTS.minEngagement,
    minFollowers: initial.minFollowers ?? DEFAULTS.minFollowers,
    minTrustScore: initial.minTrustScore ?? DEFAULTS.minTrustScore,
  }));
  const patch = (p: Partial<DelegationRules>) => setRules((r) => ({ ...r, ...p }));

  const submit = () => {
    const body: DelegationRules = rules.autoApprove
      ? rules
      : { delegateToVelvet: rules.delegateToVelvet, autoApprove: false };
    save.mutate(
      { campaignId, rules: body },
      {
        onSuccess: () => {
          toast.success('Delegation rules saved');
          onDone();
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  return (
    <div className="space-y-5">
      <div className="divide-y divide-outline/60">
        <SwitchRow
          icon={<ShieldCheck />}
          title="Delegate manual approvals"
          description="The Velvet Pitch team reviews each applicant for you"
          checked={rules.delegateToVelvet}
          onCheckedChange={(v) => patch({ delegateToVelvet: v })}
        />
        <SwitchRow
          icon={<Sparkles />}
          title="Auto-approve matching creators"
          description="Skip manual review when every rule below passes"
          checked={rules.autoApprove}
          onCheckedChange={(v) => patch({ autoApprove: v })}
        />
      </div>

      {rules.autoApprove ? (
        <div className="space-y-3">
          <h3 className="px-1 text-label text-on-surface">Rules</h3>
          <RuleRow label="Min engagement" value={`${(rules.minEngagement ?? 0).toFixed(1)}%`}>
            <Slider
              label="Minimum engagement rate"
              value={rules.minEngagement ?? 0}
              min={0}
              max={15}
              step={0.5}
              onValueChange={(n) => patch({ minEngagement: n })}
            />
          </RuleRow>
          <RuleRow label="Min followers" value={formatCount(rules.minFollowers ?? 0)}>
            <Slider
              label="Minimum followers"
              value={rules.minFollowers ?? 1000}
              min={1000}
              max={500_000}
              step={1000}
              onValueChange={(n) => patch({ minFollowers: n })}
            />
          </RuleRow>
          <RuleRow label="Min trust score" value={String(rules.minTrustScore ?? 50)}>
            <Slider
              label="Minimum trust score"
              value={rules.minTrustScore ?? 50}
              min={50}
              max={100}
              onValueChange={(n) => patch({ minTrustScore: n })}
            />
          </RuleRow>
          <Banner tone="info">Auto-approved creators still go through Velvet Pitch content checks before payout.</Banner>
        </div>
      ) : null}

      <PillButton fullWidth trailingIcon={<Check />} loading={save.isPending} onClick={submit}>
        Save delegation rules
      </PillButton>
    </div>
  );
}

export function DelegationSheet({ campaignId, open, onOpenChange }: { campaignId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const q = useDelegation(open ? campaignId : null);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Delegate approvals to Velvet Pitch"
      description="Let our team shortlist creators for you — with rules you set."
    >
      {q.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-card" />
          <Skeleton className="h-14 w-full rounded-card" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <DelegationForm key={q.dataUpdatedAt} campaignId={campaignId} initial={q.data} onDone={() => onOpenChange(false)} />
      )}
    </Sheet>
  );
}
