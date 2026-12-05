'use client';

import { sessionApi, useAgencyGrants, useAgencyMutations, useMyBrands, type AgencyGrant } from '@velvet/api-client';
import { Avatar, CheckboxRow, ConfirmDialog, Dialog, EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, PillSelect, SkeletonGrid, SkeletonList, StatusChip, formatCount, formatPaise, toast } from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const PERM_LABELS: Record<string, string> = {
  'brand.read': 'View brand profile',
  'campaign.read': 'View campaigns',
  'campaign.create': 'Create campaigns',
  'campaign.update': 'Edit campaigns',
  'campaign.publish': 'Publish campaigns',
  'campaign_request.manage': 'Managed campaign requests',
  'application.read': 'View applicants',
  'application.decide': 'Decide on applicants',
  'creator.read': 'View creators',
  'report.read': 'Reports and ROI',
  'billing.read': 'View billing',
  'invoice.read': 'View invoices',
};

export function AgencyPortfolio() {
  const router = useRouter();
  const qc = useQueryClient();
  const auth = useAuth();
  const q = useMyBrands();
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (brandId: string, active: boolean) => {
    if (active) return router.push(routes.dashboard);
    setBusy(brandId);
    try {
      await sessionApi.switchBrand(brandId);
      qc.removeQueries({ predicate: (x) => x.queryKey[0] === 'brand' });
      await auth.reload();
      router.replace(routes.dashboard);
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(null);
    }
  };
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Your brands" subtitle="Every brand you manage, at a glance. Switch to work inside one." />
      {q.isPending ? (
        <SkeletonGrid count={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <ul className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((b) => (
            <li key={b.brandId}>
              <GlassCard interactive className={`flex h-full flex-col gap-3 transition-transform hover:-translate-y-0.5 ${b.active ? 'ring-2 ring-accent' : ''}`}>
                <div className="flex items-center gap-3">
                  <Avatar src={b.logoUrl} name={b.name} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-title text-on-surface">{b.name}</p>
                    <p className="truncate text-caption capitalize text-on-surface-variant">{b.categoryKey} · {b.role.replace('_', ' ')}{b.agency ? ` · ${b.agency.agencyName}` : ''}</p>
                  </div>
                  {b.active ? <StatusChip status="live" label="Active" /> : null}
                </div>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-card bg-surface-container p-2"><dt className="text-caption text-on-surface-variant">Live</dt><dd className="tabular text-label">{b.stats.activeCampaigns}</dd></div>
                  <div className="rounded-card bg-surface-container p-2"><dt className="text-caption text-on-surface-variant">Spend 30d</dt><dd className="tabular truncate text-label">{formatPaise(b.stats.spend30dPaise, { decimals: false })}</dd></div>
                  <div className="rounded-card bg-surface-container p-2"><dt className="text-caption text-on-surface-variant">Reach 30d</dt><dd className="tabular text-label">{formatCount(b.stats.reach30d)}</dd></div>
                </dl>
                <PillButton size="sm" variant={b.active ? 'secondary' : 'ink'} loading={busy === b.brandId} onClick={() => void open(b.brandId, b.active)} leadingIcon={b.active ? <Check /> : undefined}>
                  {b.active ? 'Open dashboard' : 'Switch to brand'}
                </PillButton>
              </GlassCard>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PermissionPicker({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2">
      {options.map((p) => (
        <CheckboxRow key={p} title={PERM_LABELS[p] ?? p} checked={value.includes(p)} onCheckedChange={(c) => onChange(c ? [...value, p] : value.filter((x) => x !== p))} />
      ))}
    </div>
  );
}

export function AgencyAccess() {
  const q = useAgencyGrants();
  const m = useAgencyMutations();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<AgencyGrant | null>(null);
  const [revoking, setRevoking] = useState<AgencyGrant | null>(null);
  const [email, setEmail] = useState('');
  const [agencyName, setAgencyName] = useState('');
  const [role, setRole] = useState<'campaign_manager' | 'analyst'>('campaign_manager');
  const [perms, setPerms] = useState<string[]>(['brand.read', 'campaign.read', 'report.read']);
  const options = q.data?.permissionOptions ?? [];

  const invite = async () => {
    try {
      await m.invite.mutateAsync({ email: email.trim(), agencyName: agencyName.trim(), role, permissions: perms });
      toast.success('Agency invited');
      setInviteOpen(false);
      setEmail('');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader backHref={routes.team} align="start" title="Agency access" subtitle="Let agencies run campaigns for you with exactly the permissions you choose." actions={<PillButton size="md" leadingIcon={<Plus />} onClick={() => setInviteOpen(true)}>Invite agency</PillButton>} />
      {q.isPending ? (
        <SkeletonList rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data.items.length ? (
        <EmptyState image="emptyCampaigns" title="No agencies yet" description="Invite an agency partner to manage campaigns on your behalf." />
      ) : (
        <ul className="stagger-in space-y-3">
          {q.data.items.map((g) => (
            <li key={g.id}>
              <GlassCard className="flex flex-col gap-3 md:flex-row md:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={g.agencyName} size={44} />
                  <div className="min-w-0">
                    <p className="truncate text-title text-on-surface">{g.agencyName}</p>
                    <p className="truncate text-caption text-on-surface-variant">{g.name ?? g.email} · {g.permissions.length} permissions</p>
                  </div>
                  <StatusChip status={g.joined ? 'live' : 'pending_review'} label={g.joined ? 'Joined' : 'Invited'} />
                </div>
                <div className="flex gap-2">
                  <PillButton size="sm" variant="secondary" onClick={() => setEditing({ ...g })}>Permissions</PillButton>
                  <PillButton size="sm" variant="ghost" leadingIcon={<Trash2 />} onClick={() => setRevoking(g)}>Revoke</PillButton>
                </div>
              </GlassCard>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen} title="Invite an agency" description="They receive the usual team invite. Access is limited to the permissions below." size="lg"
        footer={<PillButton onClick={() => void invite()} loading={m.invite.isPending} disabled={!email.includes('@') || agencyName.trim().length < 2 || !perms.length}>Send invite</PillButton>}>
        <div className="space-y-3">
          <PillInput label="Work email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <PillInput label="Agency name" value={agencyName} maxLength={80} onChange={(e) => setAgencyName(e.target.value)} />
          <PillSelect label="Base role" value={role} onChange={(e) => setRole(e.target.value as 'campaign_manager' | 'analyst')} options={[{ value: 'campaign_manager', label: 'Campaign manager' }, { value: 'analyst', label: 'Analyst (read-only)' }]} />
          <PermissionPicker options={options} value={perms} onChange={setPerms} />
        </div>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing ? `${editing.agencyName} permissions` : ''} size="lg"
        footer={<PillButton loading={m.patch.isPending} disabled={!editing?.permissions.length} onClick={async () => { if (!editing) return; try { await m.patch.mutateAsync({ id: editing.id, permissions: editing.permissions }); setEditing(null); toast.success('Permissions updated'); } catch (e) { toast.error(errorMessage(e)); } }}>Save</PillButton>}>
        {editing ? <PermissionPicker options={options} value={editing.permissions} onChange={(p) => setEditing({ ...editing, permissions: p })} /> : null}
      </Dialog>

      <ConfirmDialog open={!!revoking} onOpenChange={(o) => !o && setRevoking(null)} title="Revoke agency access?" description="They are removed from your team and lose access immediately." destructive confirmLabel="Revoke" loading={m.revoke.isPending}
        onConfirm={async () => { if (!revoking) return; try { await m.revoke.mutateAsync(revoking.id); setRevoking(null); } catch (e) { toast.error(errorMessage(e)); } }} />
    </div>
  );
}
