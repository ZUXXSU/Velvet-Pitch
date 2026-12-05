'use client';

import { useFeeRules, useUpdateFeeRules, type FeeRulesUpdate, type FeeRulesView } from '@velvet/api-client';
import { Banner, ErrorState, GlassCard, PageHeader, PillButton, PillInput, PillSelect, SkeletonList, Switch, toast } from '@velvet/ui';
import { Save, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RequirePermission } from '@/components/guards';
import { useStepUpGate } from '@/components/step-up';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';

interface LimitedDraft {
  percent: string;
  min: string;
  max: string;
  active: boolean;
}

interface Draft {
  agencyPaid: LimitedDraft;
  agencyBarter: LimitedDraft & { mode: 'percent' | 'flat'; flat: string; minProductValue: string };
  creatorPayout: LimitedDraft;
  gst: { percent: string; sac: string };
  tds: { section: string; percent: string; inoperative: string; threshold: string };
}

const pct = (bps: number) => String(Math.round(bps) / 100);
const rupees = (paise: number | null | undefined) => (paise === null || paise === undefined ? '' : String(paise / 100));
const toBps = (v: string) => Math.round(Number(v) * 100);
const toPaise = (v: string) => Math.round(Number(v) * 100);
const toLimit = (v: string) => (v.trim() === '' ? null : toPaise(v));

function toDraft(v: FeeRulesView): Draft {
  const limited = (r: { percentBps: number; minPaise: number | null; maxPaise: number | null; active: boolean }): LimitedDraft => ({
    percent: pct(r.percentBps),
    min: rupees(r.minPaise),
    max: rupees(r.maxPaise),
    active: r.active,
  });
  return {
    agencyPaid: limited(v.agencyPaid),
    agencyBarter: {
      ...limited(v.agencyBarter),
      mode: v.agencyBarter.mode,
      flat: rupees(v.agencyBarter.flatPaise),
      minProductValue: rupees(v.agencyBarter.minProductValuePaise),
    },
    creatorPayout: limited(v.creatorPayout),
    gst: { percent: pct(v.gst.percentBps), sac: v.gst.sac },
    tds: {
      section: v.tds.section,
      percent: pct(v.tds.percentBps),
      inoperative: pct(v.tds.inoperativeRateBps),
      threshold: rupees(v.tds.thresholdPaise),
    },
  };
}

function inRange(v: string, min: number, max: number): boolean {
  const n = Number(v);
  return v.trim() !== '' && Number.isFinite(n) && n >= min && n <= max;
}

function limitError(r: LimitedDraft, min: number, max: number, label: string): string | null {
  if (!inRange(r.percent, min, max)) return `${label} must be between ${min}% and ${max}%`;
  if (r.min.trim() !== '' && !(Number(r.min) >= 0)) return 'Minimum fee must be zero or more';
  if (r.max.trim() !== '' && !(Number(r.max) >= 0)) return 'Maximum fee must be zero or more';
  if (r.min.trim() !== '' && r.max.trim() !== '' && Number(r.min) > Number(r.max)) return 'Minimum cannot exceed maximum';
  return null;
}

function validate(d: Draft): Record<'agencyPaid' | 'agencyBarter' | 'creatorPayout' | 'gst' | 'tds', string | null> {
  const barterBase = limitError(d.agencyBarter, 8, 15, 'Barter fee');
  const barterFlat = d.agencyBarter.mode === 'flat' && !(Number(d.agencyBarter.flat) > 0) ? 'Enter a flat fee above zero' : null;
  const barterMin = d.agencyBarter.minProductValue.trim() !== '' && !(Number(d.agencyBarter.minProductValue) >= 0) ? 'Minimum product value must be zero or more' : null;
  return {
    agencyPaid: limitError(d.agencyPaid, 12, 14, 'Paid fee'),
    agencyBarter: d.agencyBarter.mode === 'flat' ? (barterFlat ?? barterMin ?? limitError({ ...d.agencyBarter, percent: '8' }, 8, 15, 'Barter fee')) : (barterBase ?? barterMin),
    creatorPayout: limitError(d.creatorPayout, 0, 50, 'Commission'),
    gst: !inRange(d.gst.percent, 0, 28) ? 'GST must be between 0% and 28%' : !/^\d{6}$/.test(d.gst.sac) ? 'SAC must be 6 digits' : null,
    tds:
      d.tds.section.trim().length < 2
        ? 'Enter the TDS section'
        : !inRange(d.tds.percent, 0, 30) || !inRange(d.tds.inoperative, 0, 30)
          ? 'TDS rates must be between 0% and 30%'
          : !(Number(d.tds.threshold) >= 0) || d.tds.threshold.trim() === ''
            ? 'Enter the TDS threshold'
            : null,
  };
}

function buildBody(d: Draft): FeeRulesUpdate {
  const limits = (r: LimitedDraft) => ({ minPaise: toLimit(r.min), maxPaise: toLimit(r.max), active: r.active });
  const b = d.agencyBarter;
  return {
    agencyPaid: { percentBps: toBps(d.agencyPaid.percent), ...limits(d.agencyPaid) },
    agencyBarter: {
      mode: b.mode,
      ...(b.mode === 'percent' || inRange(b.percent, 8, 15) ? { percentBps: toBps(b.percent) } : {}),
      ...(b.mode === 'flat' ? { flatPaise: toPaise(b.flat) } : {}),
      ...(b.minProductValue.trim() !== '' ? { minProductValuePaise: toPaise(b.minProductValue) } : {}),
      ...limits(b),
    },
    creatorPayout: { percentBps: toBps(d.creatorPayout.percent), ...limits(d.creatorPayout) },
    gst: { percentBps: toBps(d.gst.percent), sac: d.gst.sac },
    tds: {
      section: d.tds.section.trim(),
      percentBps: toBps(d.tds.percent),
      inoperativeRateBps: toBps(d.tds.inoperative),
      thresholdPaise: toPaise(d.tds.threshold),
    },
  };
}

function RuleCard({ title, description, error, version, children }: { title: string; description: string; error: string | null; version?: number; children: ReactNode }) {
  return (
    <GlassCard title={title} description={version ? `${description} · version ${version}` : description} padding="md" className="space-y-3">
      {children}
      {error ? <p className="px-2 text-caption text-danger">{error}</p> : null}
    </GlassCard>
  );
}

function LimitedFields({ value, onChange, percentLabel }: { value: LimitedDraft; onChange: (p: Partial<LimitedDraft>) => void; percentLabel: string }) {
  return (
    <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
      <PillInput label={percentLabel} type="number" step="0.1" min={0} max={50} value={value.percent} onChange={(e) => onChange({ percent: e.target.value })} />
      <PillInput label="Min fee (₹)" type="number" step="1" min={0} placeholder="No minimum" value={value.min} onChange={(e) => onChange({ min: e.target.value })} />
      <PillInput label="Max fee (₹)" type="number" step="1" min={0} placeholder="No maximum" value={value.max} onChange={(e) => onChange({ max: e.target.value })} />
      <div className="flex h-cta items-center">
        <Switch checked={value.active} onCheckedChange={(v) => onChange({ active: v })} label="Active" />
      </div>
    </div>
  );
}

function FeeRulesEditor() {
  const rules = useFeeRules();
  const update = useUpdateFeeRules();
  const { withStepUp } = useStepUpGate();
  const [draft, setDraft] = useState<Draft | null>(null);

  const initial = useMemo(() => (rules.data ? toDraft(rules.data) : null), [rules.data]);
  useEffect(() => {
    setDraft(initial);
  }, [initial]);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial]);
  const errors = draft ? validate(draft) : null;
  const invalid = !!errors && Object.values(errors).some(Boolean);

  const patch = <K extends keyof Draft>(key: K, p: Partial<Draft[K]>) => setDraft((d) => (d ? { ...d, [key]: { ...d[key], ...p } } : d));

  const save = async () => {
    if (!draft) return;
    try {
      const r = await withStepUp(() => update.mutateAsync(buildBody(draft)), {
        title: 'Verify to change fees',
        description: 'Fee changes affect new invoices and payouts and are audited.',
      });
      if (r) toast.success('Fee rules saved');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Fee rules"
        subtitle="Agency fees on brand campaigns, commission on creator payouts, GST and TDS."
        actions={
          <div className="flex gap-2">
            <PillButton size="md" variant="secondary" trailingIcon={<Undo2 />} disabled={!dirty} onClick={() => setDraft(initial)}>
              Discard
            </PillButton>
            <PillButton size="md" trailingIcon={<Save />} disabled={!dirty || invalid} loading={update.isPending} onClick={() => void save()}>
              Save
            </PillButton>
          </div>
        }
      />
      <Banner tone="info">Paid campaigns carry 12–14% and barter 8–15% on declared product value. Min and max fees clamp the charged amount. A disabled rule charges nothing.</Banner>
      {rules.isError && !rules.data ? (
        <GlassCard>
          <ErrorState error={rules.error} onRetry={() => void rules.refetch()} />
        </GlassCard>
      ) : rules.isPending || !draft || !errors || !rules.data ? (
        <SkeletonList rows={5} />
      ) : (
        <div className="space-y-4">
          <RuleCard title="Agency fee · paid campaigns" description="Charged to the brand on creator payouts" error={errors.agencyPaid} version={rules.data.agencyPaid.version}>
            <LimitedFields value={draft.agencyPaid} percentLabel="Fee %" onChange={(p) => patch('agencyPaid', p)} />
          </RuleCard>

          <RuleCard title="Agency fee · barter campaigns" description="Charged on declared product value" error={errors.agencyBarter} version={rules.data.agencyBarter.version}>
            <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
              <PillSelect
                label="Mode"
                options={[
                  { value: 'percent', label: 'Percent of product value' },
                  { value: 'flat', label: 'Flat fee' },
                ]}
                value={draft.agencyBarter.mode}
                onChange={(e) => patch('agencyBarter', { mode: e.target.value as 'percent' | 'flat' })}
              />
              <PillInput label="Flat fee (₹)" type="number" step="1" min={0} disabled={draft.agencyBarter.mode !== 'flat'} value={draft.agencyBarter.flat} onChange={(e) => patch('agencyBarter', { flat: e.target.value })} />
              <PillInput label="Min product value (₹)" type="number" step="1" min={0} value={draft.agencyBarter.minProductValue} onChange={(e) => patch('agencyBarter', { minProductValue: e.target.value })} />
            </div>
            <LimitedFields value={draft.agencyBarter} percentLabel="Fee %" onChange={(p) => patch('agencyBarter', p)} />
          </RuleCard>

          <RuleCard title="Creator payout commission" description="Deducted from each creator payout" error={errors.creatorPayout} version={rules.data.creatorPayout.version}>
            <LimitedFields value={draft.creatorPayout} percentLabel="Commission %" onChange={(p) => patch('creatorPayout', p)} />
          </RuleCard>

          <RuleCard title="GST" description="Applied to agency fees on invoices" error={errors.gst} version={rules.data.gst.version}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <PillInput label="GST %" type="number" step="0.1" min={0} max={28} value={draft.gst.percent} onChange={(e) => patch('gst', { percent: e.target.value })} />
              <PillInput label="SAC code" inputMode="numeric" maxLength={6} value={draft.gst.sac} onChange={(e) => patch('gst', { sac: e.target.value })} />
            </div>
          </RuleCard>

          <RuleCard title="TDS" description="Withheld from creator payouts" error={errors.tds} version={rules.data.tds.version}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <PillInput label="Section" value={draft.tds.section} onChange={(e) => patch('tds', { section: e.target.value })} />
              <PillInput label="Rate %" type="number" step="0.1" min={0} max={30} value={draft.tds.percent} onChange={(e) => patch('tds', { percent: e.target.value })} />
              <PillInput label="Inoperative PAN rate %" type="number" step="0.1" min={0} max={30} value={draft.tds.inoperative} onChange={(e) => patch('tds', { inoperative: e.target.value })} />
              <PillInput label="Threshold (₹)" type="number" step="1" min={0} value={draft.tds.threshold} onChange={(e) => patch('tds', { threshold: e.target.value })} />
            </div>
          </RuleCard>
        </div>
      )}
    </div>
  );
}

export default function FeeRulesPage() {
  return (
    <RequirePermission permission={P.feeRuleManage}>
      <FeeRulesEditor />
    </RequirePermission>
  );
}
