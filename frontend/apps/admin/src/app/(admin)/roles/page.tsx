'use client';

import { useCreateRole, useDeleteRole, usePermissions, useRoles, useUpdateRole, type AdminPermission, type AdminRole } from '@velvet/api-client';
import {
  ActionMenu,
  Banner,
  Checkbox,
  ConfirmDialog,
  Dialog,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SkeletonCard,
  cn,
  toast,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { Copy, Lock, Pencil, Plus, Save, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RequirePermission } from '@/components/guards';
import { useStepUpGate } from '@/components/step-up';
import { errorMessage } from '@/lib/errors';
import { permissionGroupLabels } from '@/lib/labels';
import { P } from '@/lib/permissions';

function groupOf(p: AdminPermission): string {
  return p.group ?? p.key.split('.')[0] ?? 'other';
}

function RolesView() {
  const { hasPermission } = useAuth();
  const { withStepUp } = useStepUpGate();
  const perms = usePermissions();
  const roles = useRoles();
  const updateRole = useUpdateRole();
  const deleteRole = useDeleteRole();
  const [draft, setDraft] = useState<Record<string, Set<string>>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [editRole, setEditRole] = useState<AdminRole | null>(null);
  const [deleting, setDeleting] = useState<AdminRole | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(Object.fromEntries((roles.data ?? []).map((r) => [r.id, new Set(r.permissions)])));
  }, [roles.data]);

  const groups = useMemo(() => {
    const map = new Map<string, AdminPermission[]>();
    for (const p of perms.data ?? []) {
      const g = groupOf(p);
      map.set(g, [...(map.get(g) ?? []), p]);
    }
    return [...map.entries()];
  }, [perms.data]);

  const list = roles.data ?? [];
  const dirtyIds = list.filter((r) => {
    const d = draft[r.id];
    if (!d) return false;
    return d.size !== r.permissions.length || r.permissions.some((p) => !d.has(p));
  }).map((r) => r.id);

  const toggle = (roleId: string, key: string, on: boolean) =>
    setDraft((prev) => {
      const next = new Set(prev[roleId] ?? []);
      if (on) next.add(key);
      else next.delete(key);
      return { ...prev, [roleId]: next };
    });

  const toggleGroup = (roleId: string, keys: string[], on: boolean) =>
    setDraft((prev) => {
      const next = new Set(prev[roleId] ?? []);
      for (const k of keys) if (on) next.add(k);
      else next.delete(k);
      return { ...prev, [roleId]: next };
    });

  const saveAll = async () => {
    setSaving(true);
    try {
      const ok = await withStepUp(
        async () => {
          for (const id of dirtyIds) await updateRole.mutateAsync({ id, body: { permissions: [...(draft[id] ?? [])] } });
          return true;
        },
        { title: 'Verify to change permissions', description: 'Role changes take effect on the next request for every assigned staff member and are audited.', force: true },
      );
      if (ok) toast.success(`${dirtyIds.length} role${dirtyIds.length === 1 ? '' : 's'} updated`);
    } catch (e) {
      toast.error(errorMessage(e));
      void roles.refetch();
    } finally {
      setSaving(false);
    }
  };

  const discard = () => setDraft(Object.fromEntries(list.map((r) => [r.id, new Set(r.permissions)])));

  if (perms.isError || roles.isError) {
    return (
      <GlassCard>
        <ErrorState error={perms.error ?? roles.error} onRetry={() => void Promise.all([perms.refetch(), roles.refetch()])} />
      </GlassCard>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Roles & permissions"
        subtitle="Grant permission keys to roles. You can’t grant permissions you don’t hold."
        actions={
          <div className="flex flex-wrap gap-2">
            {dirtyIds.length ? (
              <PillButton size="md" variant="secondary" trailingIcon={<Undo2 />} onClick={discard}>
                Discard
              </PillButton>
            ) : null}
            <PillButton size="md" variant="secondary" trailingIcon={<Plus />} onClick={() => setCreateOpen(true)}>
              New role
            </PillButton>
            <PillButton size="md" trailingIcon={<Save />} disabled={!dirtyIds.length} loading={saving} onClick={() => void saveAll()}>
              Save {dirtyIds.length ? `(${dirtyIds.length})` : ''}
            </PillButton>
          </div>
        }
      />
      {perms.isPending || roles.isPending ? (
        <SkeletonCard lines={10} />
      ) : (
        <GlassCard padding="none" className="overflow-hidden">
          <div className="max-h-[75dvh] overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-left">
              <thead>
                <tr>
                  <th className="sticky left-0 top-0 z-20 min-w-[240px] bg-surface-solid px-4 py-3 text-label text-on-surface-variant">Permission</th>
                  {list.map((r) => (
                    <th key={r.id} className={cn('sticky top-0 z-10 min-w-[120px] bg-surface-solid px-2 py-3 align-bottom', dirtyIds.includes(r.id) && 'bg-accent-soft')}>
                      <div className="flex items-center justify-center gap-1">
                        <span className="line-clamp-2 text-center text-label text-on-surface">{r.name}</span>
                        <ActionMenu
                          size="sm"
                          variant="ghost"
                          items={[
                            { key: 'edit', label: 'Rename / describe', icon: <Pencil />, onSelect: () => setEditRole(r) },
                            ...(r.system ? [] : [{ key: 'delete', label: 'Delete role', icon: <Trash2 />, destructive: true, onSelect: () => setDeleting(r) }]),
                          ]}
                        />
                      </div>
                      <p className="text-center text-caption font-normal text-on-surface-variant">
                        {r.system ? (
                          <span className="inline-flex items-center gap-1">
                            <Lock className="size-3" /> system
                          </span>
                        ) : (
                          'custom'
                        )}
                        {typeof r.staffCount === 'number' ? ` · ${r.staffCount}` : ''}
                      </p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map(([group, items]) => (
                  <FragmentGroup key={group}>
                    <tr>
                      <td className="sticky left-0 z-10 bg-surface-muted px-4 py-2 text-caption font-semibold uppercase tracking-wider text-on-surface-variant">
                        {permissionGroupLabels[group] ?? group}
                      </td>
                      {list.map((r) => {
                        const keys = items.map((i) => i.key);
                        const set = draft[r.id] ?? new Set<string>();
                        const count = keys.filter((k) => set.has(k)).length;
                        const grantable = keys.every((k) => hasPermission(k));
                        return (
                          <td key={r.id} className="bg-surface-muted px-2 py-2 text-center">
                            <Checkbox
                              checked={count === keys.length}
                              indeterminate={count > 0 && count < keys.length}
                              disabled={!grantable}
                              onCheckedChange={(v) => toggleGroup(r.id, keys, v)}
                              label={`${r.name}: all ${group}`}
                              className="mx-auto"
                            />
                          </td>
                        );
                      })}
                    </tr>
                    {items.map((p) => (
                      <tr key={p.key} className="hover:bg-surface-muted/50">
                        <td className="sticky left-0 z-10 border-t border-outline/50 bg-surface-solid px-4 py-2">
                          <p className="text-label text-on-surface">{p.label ?? p.key}</p>
                          <p className="font-mono text-[11px] text-on-surface-variant">{p.key}</p>
                        </td>
                        {list.map((r) => (
                          <td key={r.id} className={cn('border-t border-outline/50 px-2 py-2 text-center', dirtyIds.includes(r.id) && 'bg-accent-soft/40')}>
                            <Checkbox
                              checked={draft[r.id]?.has(p.key) ?? false}
                              disabled={!hasPermission(p.key)}
                              onCheckedChange={(v) => toggle(r.id, p.key, v)}
                              label={`${r.name}: ${p.key}`}
                              className="mx-auto"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </FragmentGroup>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}
      <RoleDialog open={createOpen} onOpenChange={setCreateOpen} roles={list} />
      <RoleDialog open={!!editRole} onOpenChange={(o) => !o && setEditRole(null)} roles={list} role={editRole ?? undefined} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title={`Delete “${deleting?.name}”?`}
        description="Staff with only this role lose access immediately. This is audited."
        confirmLabel="Delete role"
        destructive
        loading={deleteRole.isPending}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            const r = await withStepUp(() => deleteRole.mutateAsync(deleting.id).then(() => true), { title: 'Verify to delete role' });
            if (r) {
              toast.success('Role deleted');
              setDeleting(null);
            }
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
    </div>
  );
}

function FragmentGroup({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function RoleDialog({ open, onOpenChange, roles, role }: { open: boolean; onOpenChange: (o: boolean) => void; roles: AdminRole[]; role?: AdminRole }) {
  const { withStepUp } = useStepUpGate();
  const create = useCreateRole();
  const update = useUpdateRole();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [copyFrom, setCopyFrom] = useState('');

  useEffect(() => {
    if (open) {
      setName(role?.name ?? '');
      setDescription(role?.description ?? '');
      setCopyFrom('');
    }
  }, [open, role]);

  const submit = async () => {
    try {
      const res = await withStepUp(
        () =>
          role
            ? update.mutateAsync({ id: role.id, body: { name: name.trim(), description: description.trim() } })
            : create.mutateAsync({ name: name.trim(), description: description.trim() || undefined, permissions: roles.find((r) => r.id === copyFrom)?.permissions ?? [] }),
        { title: role ? 'Verify to edit role' : 'Verify to create role' },
      );
      if (res) {
        toast.success(role ? 'Role updated' : 'Role created');
        onOpenChange(false);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={role ? 'Edit role' : 'New role'}
      footer={
        <PillButton fullWidth disabled={name.trim().length < 2} loading={create.isPending || update.isPending} onClick={() => void submit()}>
          {role ? 'Save' : 'Create role'}
        </PillButton>
      }
    >
      <div className="space-y-4">
        {role?.system ? <Banner tone="info">System role — the key can’t change, but name and description can.</Banner> : null}
        <PillInput label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Regional onboarding" />
        <PillTextarea label="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        {!role ? (
          <PillSelect
            label="Copy permissions from"
            placeholder="Start empty"
            options={roles.map((r) => ({ value: r.id, label: r.name }))}
            value={copyFrom}
            onChange={(e) => setCopyFrom(e.target.value)}
          />
        ) : null}
        {!role && copyFrom ? (
          <p className="flex items-center gap-1.5 text-caption text-on-surface-variant">
            <Copy className="size-3.5" /> {roles.find((r) => r.id === copyFrom)?.permissions.length ?? 0} permissions will be copied.
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

export default function RolesPage() {
  return (
    <RequirePermission permission={P.roleManage}>
      <RolesView />
    </RequirePermission>
  );
}
