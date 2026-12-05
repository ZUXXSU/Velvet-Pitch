'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  useInviteMembers,
  useRemoveMember,
  useResendInvite,
  useRevokeInvite,
  useTeam,
  useUpdateMemberRole,
  type BrandRole,
  type TeamMember,
} from '@velvet/api-client';
import {
  Avatar,
  CircleIconButton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  Sheet,
  SkeletonList,
  formatDate,
  formatRelative,
  toast,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { Mail, Plus, RotateCw, Send, Trash2, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { errorMessage } from '@/lib/errors';
import { brandRoleOptions, roleLabel } from '@/lib/labels';

const roleValues = ['owner', 'campaign_manager', 'analyst', 'finance'] as const;

const inviteSchema = z.object({
  invites: z
    .array(z.object({ email: z.email('Enter a valid work email'), role: z.enum(roleValues) }))
    .min(1)
    .max(10)
    .refine((list) => new Set(list.map((i) => i.email.toLowerCase())).size === list.length, 'Each email can only be invited once'),
});
type InviteForm = z.infer<typeof inviteSchema>;

const roleSelectOptions = brandRoleOptions.map((r) => ({ value: r.value, label: r.label }));

function InviteSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const invite = useInviteMembers();
  const form = useForm<InviteForm>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { invites: [{ email: '', role: 'campaign_manager' }] },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'invites' });
  const errors = form.formState.errors.invites;

  const submit = form.handleSubmit((values) =>
    invite.mutate(values.invites.map((i) => ({ email: i.email.trim().toLowerCase(), role: i.role })), {
      onSuccess: () => {
        toast.success(values.invites.length === 1 ? 'Invite sent' : `${values.invites.length} invites sent`);
        form.reset({ invites: [{ email: '', role: 'campaign_manager' }] });
        onOpenChange(false);
      },
      onError: (e) => toast.error(errorMessage(e)),
    }),
  );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Invite teammates"
      description="They’ll get an email link to join your brand workspace."
      footer={
        <PillButton fullWidth trailingIcon={<Send />} loading={invite.isPending} onClick={() => void submit()}>
          Send invites
        </PillButton>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {fields.map((f, i) => (
          <div key={f.id} className="space-y-3 rounded-card bg-surface-muted p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-label text-on-surface-variant">Teammate {i + 1}</span>
              {fields.length > 1 ? (
                <CircleIconButton label="Remove row" icon={<Trash2 />} size="sm" variant="ghost" onClick={() => remove(i)} />
              ) : null}
            </div>
            <PillInput
              type="email"
              autoComplete="off"
              placeholder="name@company.com"
              leadingIcon={<Mail />}
              aria-label={`Email ${i + 1}`}
              error={errors?.[i]?.email?.message}
              {...form.register(`invites.${i}.email`)}
            />
            <PillSelect aria-label={`Role ${i + 1}`} options={roleSelectOptions} {...form.register(`invites.${i}.role`)} />
          </div>
        ))}
        {errors?.root?.message || errors?.message ? (
          <p role="alert" className="px-2 text-caption text-danger">
            {errors?.root?.message ?? errors?.message}
          </p>
        ) : null}
        {fields.length < 10 ? (
          <PillButton size="md" variant="secondary" trailingIcon={<Plus />} onClick={() => append({ email: '', role: 'campaign_manager' })}>
            Add another
          </PillButton>
        ) : null}
        <ul className="space-y-1.5 px-1 text-caption text-on-surface-variant">
          {brandRoleOptions.map((r) => (
            <li key={r.value}>
              <span className="font-semibold text-on-surface">{r.label}</span> — {r.description}
            </li>
          ))}
        </ul>
      </form>
    </Sheet>
  );
}

export default function TeamPage() {
  const { user } = useAuth();
  const team = useTeam();
  const updateRole = useUpdateMemberRole();
  const removeMember = useRemoveMember();
  const resend = useResendInvite();
  const revoke = useRevokeInvite();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [removing, setRemoving] = useState<TeamMember | null>(null);

  const isOwner = user?.brandRole === 'owner';
  const members = team.data?.members ?? [];
  const invites = team.data?.invites ?? [];
  const ownerCount = members.filter((m) => m.role === 'owner').length;

  const changeRole = (m: TeamMember, role: BrandRole) => {
    if (role === m.role) return;
    updateRole.mutate(
      { id: m.id, role },
      {
        onSuccess: () => toast.success(`${m.name} is now ${roleLabel(role)}`),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        align="start"
        title="Team"
        subtitle="People who can manage campaigns and billing for your brand."
        actions={isOwner ? <CircleIconButton label="Invite teammates" icon={<Plus />} variant="ink" onClick={() => setInviteOpen(true)} /> : null}
      />

      {team.isPending ? (
        <GlassCard>
          <SkeletonList rows={4} />
        </GlassCard>
      ) : team.isError ? (
        <GlassCard>
          <ErrorState error={team.error} onRetry={() => void team.refetch()} />
        </GlassCard>
      ) : (
        <>
          <GlassCard title={`Members · ${members.length}`}>
            {members.length === 0 ? (
              <EmptyState compact image="emptySearch" title="No members yet" />
            ) : (
              <ul className="divide-y divide-outline/60">
                {members.map((m) => {
                  const isSelf = m.userId === user?.id;
                  const canManage = isOwner && !isSelf && !(m.role === 'owner' && ownerCount <= 1);
                  return (
                    <li key={m.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar src={m.avatarUrl} name={m.name} size={48} />
                        <div className="min-w-0">
                          <p className="truncate text-title text-on-surface">
                            {m.name}
                            {isSelf ? <span className="ml-2 text-caption font-normal text-on-surface-variant">(you)</span> : null}
                          </p>
                          <p className="truncate text-caption text-on-surface-variant">
                            {m.email}
                            {m.lastActiveAt ? ` · active ${formatRelative(m.lastActiveAt)}` : ''}
                          </p>
                        </div>
                      </div>
                      {canManage ? (
                        <div className="flex items-center gap-2 sm:w-[300px]">
                          <PillSelect
                            aria-label={`Role for ${m.name}`}
                            containerClassName="flex-1"
                            value={m.role}
                            disabled={updateRole.isPending}
                            options={roleSelectOptions}
                            onChange={(e) => changeRole(m, e.target.value as BrandRole)}
                          />
                          <CircleIconButton label={`Remove ${m.name}`} icon={<UserMinus />} variant="danger" onClick={() => setRemoving(m)} />
                        </div>
                      ) : (
                        <span className="inline-flex h-8 items-center self-start rounded-pill bg-chip px-3 text-label text-on-surface sm:self-auto">
                          {roleLabel(m.role)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassCard>

          <GlassCard title={`Pending invites · ${invites.length}`}>
            {invites.length === 0 ? (
              <p className="text-body text-on-surface-variant">
                No pending invites.{isOwner ? ' Use the + button to invite teammates.' : ''}
              </p>
            ) : (
              <ul className="divide-y divide-outline/60">
                {invites.map((inv) => {
                  const expired = new Date(inv.expiresAt).getTime() < Date.now();
                  return (
                    <li key={inv.id} className="flex flex-wrap items-center gap-3 py-3">
                      <span className="flex size-12 items-center justify-center rounded-full bg-surface-muted text-on-surface-variant">
                        <Mail className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body font-medium text-on-surface">{inv.email}</p>
                        <p className="text-caption text-on-surface-variant">
                          {roleLabel(inv.role)} · sent {formatRelative(inv.sentAt)} ·{' '}
                          {expired ? <span className="text-danger">expired</span> : `expires ${formatDate(inv.expiresAt, { short: true })}`}
                        </p>
                      </div>
                      {isOwner ? (
                        <div className="flex items-center gap-2">
                          <CircleIconButton
                            label="Resend invite"
                            icon={<RotateCw />}
                            size="md"
                            disabled={resend.isPending}
                            onClick={() =>
                              resend.mutate(inv.id, {
                                onSuccess: () => toast.success('Invite resent'),
                                onError: (e) => toast.error(errorMessage(e)),
                              })
                            }
                          />
                          <CircleIconButton
                            label="Revoke invite"
                            icon={<Trash2 />}
                            size="md"
                            variant="danger"
                            disabled={revoke.isPending}
                            onClick={() =>
                              revoke.mutate(inv.id, {
                                onSuccess: () => toast.success('Invite revoked'),
                                onError: (e) => toast.error(errorMessage(e)),
                              })
                            }
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassCard>
        </>
      )}

      <InviteSheet open={inviteOpen} onOpenChange={setInviteOpen} />

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? 'member'}?`}
        description="They’ll immediately lose access to this brand workspace."
        confirmLabel="Remove"
        destructive
        loading={removeMember.isPending}
        onConfirm={() => {
          if (!removing) return;
          removeMember.mutate(removing.id, {
            onSuccess: () => {
              toast.success(`${removing.name} removed`);
              setRemoving(null);
            },
            onError: (e) => toast.error(errorMessage(e)),
          });
        }}
      />
    </div>
  );
}
