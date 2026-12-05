'use client';

import { useCreateStaff, useRoles, useStaff, useUpdateStaff, useUpdateStaffFull, type AdminRole, type AdminStaff } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  CheckboxRow,
  CircleIconButton,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  Sheet,
  StatusChip,
  formatRelative,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { Ban, KeyRound, Mail, Search, ShieldCheck, ShieldOff, UserPlus, X } from 'lucide-react';
import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs';
import { useEffect, useState } from 'react';
import { RequirePermission } from '@/components/guards';
import { useStepUpGate } from '@/components/step-up';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';

const PAGE_SIZE = 25;

type Staff = AdminStaff & { disabled?: boolean; status?: string; invitedAt?: string };

function StaffView() {
  const { user } = useAuth();
  const [state, setState] = useQueryStates({ q: parseAsString.withDefault(''), page: parseAsInteger.withDefault(1) }, { history: 'replace' });
  const [search, setSearch] = useState(state.q);
  const staff = useStaff({ q: state.q || undefined, page: state.page, pageSize: PAGE_SIZE });
  const roles = useRoles();
  const updateFull = useUpdateStaffFull();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);
  const [disabling, setDisabling] = useState<Staff | null>(null);
  const { withStepUp } = useStepUpGate();

  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== state.q) void setState({ q: search || null, page: null });
    }, 350);
    return () => clearTimeout(t);
  }, [search, state.q, setState]);

  const roleName = (id: string) => roles.data?.find((r) => r.id === id)?.name ?? 'Role';

  const columns: DataTableColumn<Staff>[] = [
    {
      id: 'name',
      header: 'Staff',
      cell: (s) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={s.name || s.email} size={40} />
          <div className="min-w-0">
            <p className="truncate text-label text-on-surface">
              {s.name || s.email} {s.userId === user?.id ? <span className="text-caption text-on-surface-variant">(you)</span> : null}
            </p>
            <p className="truncate text-caption text-on-surface-variant">{s.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: 'roles',
      header: 'Roles',
      cell: (s) => (
        <div className="flex flex-wrap gap-1">
          {(s.roles ?? s.roleIds.map((id) => ({ id, name: roleName(id) }))).map((r) => (
            <span key={r.id} className="rounded-pill bg-chip px-2.5 py-0.5 text-caption text-on-surface">
              {r.name}
            </span>
          ))}
        </div>
      ),
    },
    {
      id: 'mfa',
      header: 'MFA',
      hideOnMobile: true,
      cell: (s) =>
        s.mfaEnabled ? (
          <span className="inline-flex items-center gap-1 text-caption text-success">
            <ShieldCheck className="size-4" /> On
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-caption text-warning">
            <ShieldOff className="size-4" /> Pending
          </span>
        ),
    },
    { id: 'active', header: 'Last active', hideOnMobile: true, cell: (s) => (s.lastActiveAt ? formatRelative(s.lastActiveAt) : 'Never') },
    {
      id: 'status',
      header: 'Status',
      cell: (s) => <StatusChip status={s.disabled ? 'cancelled' : s.status === 'invited' ? 'invited' : 'active'} label={s.disabled ? 'Disabled' : s.status === 'invited' ? 'Invited' : 'Active'} size="sm" />,
    },
    {
      id: 'actions',
      header: '',
      align: 'right',
      cell: (s) =>
        s.userId === user?.id ? null : (
          <ActionMenu
            size="sm"
            items={[
              { key: 'roles', label: 'Assign roles', icon: <KeyRound />, onSelect: () => setEditing(s) },
              s.disabled
                ? {
                    key: 'enable',
                    label: 'Re-enable access',
                    icon: <ShieldCheck />,
                    onSelect: () =>
                      void withStepUp(() => updateFull.mutateAsync({ id: s.id, disabled: false }), { title: 'Verify to re-enable staff' })
                        .then((r) => r && toast.success('Access restored'))
                        .catch((e) => toast.error(errorMessage(e))),
                  }
                : { key: 'disable', label: 'Disable access', icon: <Ban />, destructive: true, onSelect: () => setDisabling(s) },
            ]}
          />
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Staff"
        subtitle="Velvet Pitch team members with console access."
        actions={
          <PillButton size="md" trailingIcon={<UserPlus />} onClick={() => setInviteOpen(true)}>
            Invite
          </PillButton>
        }
      />
      <GlassCard padding="md">
        <PillInput
          aria-label="Search staff"
          leadingIcon={<Search />}
          placeholder="Name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          trailing={search ? <CircleIconButton label="Clear" icon={<X />} size="sm" variant="ghost" onClick={() => setSearch('')} /> : undefined}
        />
      </GlassCard>
      {staff.isError && !staff.data ? (
        <GlassCard>
          <ErrorState error={staff.error} onRetry={() => void staff.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={(staff.data?.data ?? []) as Staff[]}
          getRowId={(s) => s.id}
          loading={staff.isPending}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={staff.data?.meta.total ?? 0}
          onPageChange={(p) => void setState({ page: p })}
          emptyState={<EmptyState image="emptyApplicants" title="No staff found" />}
          caption="Staff"
        />
      )}
      <InviteSheet open={inviteOpen} onOpenChange={setInviteOpen} roles={roles.data ?? []} />
      <RolesSheet staff={editing} onClose={() => setEditing(null)} roles={roles.data ?? []} />
      <ConfirmDialog
        open={!!disabling}
        onOpenChange={(o) => {
          if (!o) setDisabling(null);
        }}
        title={`Disable ${disabling?.name || disabling?.email}?`}
        description="All their sessions are revoked immediately. You can re-enable later."
        confirmLabel="Disable"
        destructive
        loading={updateFull.isPending}
        onConfirm={async () => {
          if (!disabling) return;
          try {
            const r = await withStepUp(() => updateFull.mutateAsync({ id: disabling.id, disabled: true }), { title: 'Verify to disable staff' });
            if (r !== undefined) {
              toast.success('Access disabled');
              setDisabling(null);
            }
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
    </div>
  );
}

function RolePicker({ roles, selected, onChange }: { roles: AdminRole[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const { hasPermission } = useAuth();
  return (
    <div className="divide-y divide-outline/60">
      {roles.map((r) => {
        const grantable = r.permissions.every((p) => hasPermission(p));
        return (
          <CheckboxRow
            key={r.id}
            title={r.name}
            description={grantable ? (r.description ?? `${r.permissions.length} permissions`) : 'Includes permissions you don’t hold'}
            checked={selected.includes(r.id)}
            disabled={!grantable && !selected.includes(r.id)}
            onCheckedChange={(v) => onChange(v ? [...selected, r.id] : selected.filter((x) => x !== r.id))}
          />
        );
      })}
    </div>
  );
}

function InviteSheet({ open, onOpenChange, roles }: { open: boolean; onOpenChange: (o: boolean) => void; roles: AdminRole[] }) {
  const create = useCreateStaff();
  const { withStepUp } = useStepUpGate();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  useEffect(() => {
    if (open) {
      setEmail('');
      setName('');
      setRoleIds([]);
    }
  }, [open]);
  const valid = /^\S+@\S+\.\S+$/.test(email.trim()) && roleIds.length > 0;
  const submit = async () => {
    try {
      const r = await withStepUp(() => create.mutateAsync({ email: email.trim().toLowerCase(), name: name.trim(), roleIds }), { title: 'Verify to invite staff' });
      if (r) {
        toast.success('Invite sent', { description: `${email.trim()} must set up MFA on first sign-in.` });
        onOpenChange(false);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Invite staff"
      description="Use their Velvet Pitch Google Workspace email."
      footer={
        <PillButton fullWidth disabled={!valid} loading={create.isPending} onClick={() => void submit()} trailingIcon={<Mail />}>
          Send invite
        </PillButton>
      }
    >
      <div className="space-y-4">
        <PillInput label="Work email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@velvetpitch.com" />
        <PillInput label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <div>
          <p className="mb-1 px-1 text-label text-on-surface">Roles</p>
          <RolePicker roles={roles} selected={roleIds} onChange={setRoleIds} />
        </div>
      </div>
    </Sheet>
  );
}

function RolesSheet({ staff, onClose, roles }: { staff: Staff | null; onClose: () => void; roles: AdminRole[] }) {
  const update = useUpdateStaff();
  const { withStepUp } = useStepUpGate();
  const [roleIds, setRoleIds] = useState<string[]>([]);
  useEffect(() => {
    if (staff) setRoleIds(staff.roleIds);
  }, [staff]);
  const submit = async () => {
    if (!staff) return;
    try {
      const r = await withStepUp(() => update.mutateAsync({ id: staff.id, roleIds }), { title: 'Verify to change roles' });
      if (r) {
        toast.success('Roles updated');
        onClose();
      }
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet
      open={!!staff}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`Roles · ${staff?.name || staff?.email || ''}`}
      footer={
        <PillButton fullWidth disabled={!roleIds.length} loading={update.isPending} onClick={() => void submit()}>
          Save roles
        </PillButton>
      }
    >
      <RolePicker roles={roles} selected={roleIds} onChange={setRoleIds} />
    </Sheet>
  );
}

export default function StaffPage() {
  return (
    <RequirePermission permission={P.staffManage}>
      <StaffView />
    </RequirePermission>
  );
}
