'use client';

import {
  useIntegrations,
  useTestIntegration,
  useUpdateIntegration,
  type IntegrationCapability,
  type IntegrationSetting,
  type IntegrationUpdate,
  type PaymentProvider,
} from '@velvet/api-client';
import {
  Banner,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillSelect,
  SegmentedPills,
  SkeletonGrid,
  Switch,
  cn,
  formatRelative,
  toast,
} from '@velvet/ui';
import { Activity, Save, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RequirePermission } from '@/components/guards';
import { useStepUpGate } from '@/components/step-up';
import { errorMessage } from '@/lib/errors';
import { capabilityLabels, providerLabels } from '@/lib/labels';
import { P } from '@/lib/permissions';

const allProviders: PaymentProvider[] = ['razorpay', 'cashfree'];

function draftOf(s: IntegrationSetting): IntegrationUpdate {
  return { enabled: s.enabled, primaryProvider: s.primaryProvider, fallbackProvider: s.fallbackProvider ?? null, mode: s.mode };
}

function same(a: IntegrationUpdate, b: IntegrationUpdate): boolean {
  return a.enabled === b.enabled && a.primaryProvider === b.primaryProvider && (a.fallbackProvider ?? null) === (b.fallbackProvider ?? null) && a.mode === b.mode;
}

function CapabilityCard({ setting }: { setting: IntegrationSetting }) {
  const { withStepUp } = useStepUpGate();
  const update = useUpdateIntegration();
  const test = useTestIntegration();
  const [draft, setDraft] = useState<IntegrationUpdate>(() => draftOf(setting));
  useEffect(() => setDraft(draftOf(setting)), [setting]);

  const meta = capabilityLabels[setting.capability] ?? { label: setting.capability, description: '' };
  const configured = (p: PaymentProvider) => setting.providers.find((x) => x.key === p)?.configured ?? false;
  const dirty = !same(draft, draftOf(setting));
  const invalid = !configured(draft.primaryProvider) || (draft.fallbackProvider != null && (draft.fallbackProvider === draft.primaryProvider || !configured(draft.fallbackProvider)));

  const save = async () => {
    try {
      const r = await withStepUp(() => update.mutateAsync({ capability: setting.capability, body: draft }), {
        title: `Verify to change ${meta.label}`,
        description: draft.mode === 'live' ? 'This switches real money flows. The change is audited.' : 'Integration changes are audited.',
      });
      if (r) toast.success(`${meta.label} updated`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const runTest = () =>
    test.mutate(setting.capability, {
      onSuccess: (results) => {
        const bad = results.filter((r) => !r.healthy);
        if (bad.length) toast.warning(`${bad.map((b) => providerLabels[b.provider]).join(', ')} unhealthy`, { description: bad[0]?.message });
        else toast.success('All configured providers healthy', { description: results.map((r) => `${providerLabels[r.provider]} ${r.latencyMs ?? '–'}ms`).join(' · ') });
      },
      onError: (e) => toast.error(errorMessage(e)),
    });

  return (
    <GlassCard className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-title text-on-surface">{meta.label}</h3>
          <p className="text-caption text-on-surface-variant">{meta.description}</p>
        </div>
        <Switch checked={draft.enabled} onCheckedChange={(v) => setDraft((d) => ({ ...d, enabled: v }))} label={`Enable ${meta.label}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {allProviders.map((p) => {
          const info = setting.providers.find((x) => x.key === p);
          const ok = !!info?.configured;
          const healthy = !!info?.healthy;
          return (
            <span
              key={p}
              title={info?.lastCheckedAt ? `Checked ${formatRelative(info.lastCheckedAt)}` : undefined}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-caption font-medium ring-1',
                !ok ? 'bg-neutral-soft text-on-surface-variant ring-outline' : healthy ? 'bg-success-soft text-success ring-success/30' : 'bg-danger-soft text-danger ring-danger/30',
              )}
            >
              <span className={cn('size-2 rounded-full', !ok ? 'bg-on-surface-variant/50' : healthy ? 'bg-success' : 'bg-danger')} />
              {providerLabels[p]} · {!ok ? 'not configured' : healthy ? 'healthy' : 'unhealthy'}
            </span>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PillSelect
          label="Primary"
          options={allProviders.map((p) => ({ value: p, label: `${providerLabels[p]}${configured(p) ? '' : ' (no credentials)'}` }))}
          value={draft.primaryProvider}
          onChange={(e) => {
            const primary = e.target.value as PaymentProvider;
            setDraft((d) => ({ ...d, primaryProvider: primary, fallbackProvider: d.fallbackProvider === primary ? null : d.fallbackProvider }));
          }}
          error={configured(draft.primaryProvider) ? null : 'Provider has no credentials'}
        />
        <PillSelect
          label="Fallback"
          placeholder="None"
          options={allProviders.filter((p) => p !== draft.primaryProvider).map((p) => ({ value: p, label: `${providerLabels[p]}${configured(p) ? '' : ' (no credentials)'}` }))}
          value={draft.fallbackProvider ?? ''}
          onChange={(e) => setDraft((d) => ({ ...d, fallbackProvider: (e.target.value || null) as PaymentProvider | null }))}
          hint={setting.capability === 'payouts' ? 'Only for new transfers, never mid-transfer' : undefined}
        />
      </div>

      <SegmentedPills
        fullWidth
        size="sm"
        value={draft.mode}
        onChange={(m) => setDraft((d) => ({ ...d, mode: m }))}
        options={[
          { value: 'test', label: 'Test mode' },
          { value: 'live', label: 'Live mode' },
        ]}
      />
      {draft.mode === 'live' && setting.mode !== 'live' ? <Banner tone="warning">Switching to live mode processes real payments.</Banner> : null}

      <div className="mt-auto flex flex-wrap gap-2">
        <PillButton size="sm" variant="secondary" trailingIcon={<Activity />} loading={test.isPending} onClick={runTest}>
          Test
        </PillButton>
        <div className="flex-1" />
        {dirty ? (
          <PillButton size="sm" variant="ghost" trailingIcon={<Undo2 />} onClick={() => setDraft(draftOf(setting))}>
            Reset
          </PillButton>
        ) : null}
        <PillButton size="sm" trailingIcon={<Save />} disabled={!dirty || invalid} loading={update.isPending} onClick={() => void save()}>
          Save
        </PillButton>
      </div>
    </GlassCard>
  );
}

function IntegrationsView() {
  const q = useIntegrations();
  const order = Object.keys(capabilityLabels) as IntegrationCapability[];
  const list = [...(q.data ?? [])].sort((a, b) => order.indexOf(a.capability) - order.indexOf(b.capability));
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Integrations" subtitle="Route each payment and KYC capability to Razorpay or Cashfree. Secrets stay in the server’s secret store." />
      {q.isError && !q.data ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : q.isPending ? (
        <SkeletonGrid count={6} />
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {list.map((s) => (
            <CapabilityCard key={s.capability} setting={s} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function IntegrationsPage() {
  return (
    <RequirePermission permission={P.integrationManage}>
      <IntegrationsView />
    </RequirePermission>
  );
}
