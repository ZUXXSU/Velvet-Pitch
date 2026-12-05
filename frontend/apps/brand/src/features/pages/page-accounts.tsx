'use client';

import { isApiError, usePageAccounts, useSession, type BrandPageManaged, type PageRole } from '@velvet/api-client';
import {
  ConfirmDialog,
  GlassCard,
  PillButton,
  PillInput,
  PillSelect,
  SectionTitle,
  Sheet,
  formatDate,
  toast,
  PageAvatar,
} from '@velvet/ui';
import { Link2, Trash2 } from 'lucide-react';
import { useState } from 'react';

export function PageAccounts({ page }: { page: BrandPageManaged }) {
  const { link, unlink } = usePageAccounts();
  const session = useSession(page.myRole === 'owner');
  const [open, setOpen] = useState(false);
  const [brandId, setBrandId] = useState('');
  const [role, setRole] = useState<PageRole>('editor');
  const [removing, setRemoving] = useState<string | null>(null);
  const isOwner = page.myRole === 'owner';
  const linked = new Set(page.accounts.map((a) => a.brandId));
  const mine = (session.data?.brandMemberships ?? []).filter((m) => !linked.has(m.brandId));

  const submit = () => {
    if (!brandId.trim()) return;
    link.mutate(
      { id: page.id, brandId: brandId.trim(), role },
      {
        onSuccess: () => {
          toast.success('Account linked');
          setOpen(false);
          setBrandId('');
        },
        onError: (e) => toast.error(e),
      },
    );
  };

  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
      <SectionTitle
        title="Managed by"
        action={
          isOwner ? (
            <PillButton size="sm" variant="secondary" trailingIcon={null} leadingIcon={<Link2 />} onClick={() => setOpen(true)}>
              Link account
            </PillButton>
          ) : undefined
        }
      />
      <ul aria-label="Linked accounts" className="stagger-in grid grid-cols-1 gap-2">
        {page.accounts.map((a) => (
          <li key={a.brandId} className="flex items-center gap-3 rounded-card bg-surface-muted/60 p-3">
            <PageAvatar page={a} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-label font-semibold text-on-surface">{a.name}</span>
              <span className="block text-caption text-on-surface-variant">
                {a.role} · since {formatDate(a.addedAt)}
              </span>
            </span>
            {isOwner ? (
              <button
                type="button"
                aria-label={`Remove ${a.name}`}
                onClick={() => setRemoving(a.brandId)}
                className="flex size-10 items-center justify-center rounded-full text-on-surface-variant transition-transform hover:bg-danger/10 hover:text-danger active:scale-90"
              >
                <Trash2 className="size-4" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Link a brand account"
        description="Linked accounts can publish campaigns under this page."
        footer={
          <PillButton fullWidth loading={link.isPending} onClick={submit}>
            Link account
          </PillButton>
        }
      >
        <div className="space-y-4">
          {mine.length ? (
            <PillSelect
              label="Your other brand accounts"
              placeholder="Choose an account"
              value={mine.some((m) => m.brandId === brandId) ? brandId : ''}
              onChange={(e) => setBrandId(e.target.value)}
              options={mine.map((m) => ({ value: m.brandId, label: m.name }))}
            />
          ) : null}
          <PillInput label="Brand account ID" value={brandId} onChange={(e) => setBrandId(e.target.value)} />
          <PillSelect
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value as PageRole)}
            options={[
              { value: 'editor', label: 'Editor' },
              { value: 'owner', label: 'Owner' },
            ]}
          />
        </div>
      </Sheet>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this account?"
        description="It will no longer be able to publish under this page."
        confirmLabel="Remove"
        destructive
        loading={unlink.isPending}
        onConfirm={() =>
          removing &&
          unlink.mutate(
            { id: page.id, brandId: removing },
            {
              onSuccess: () => setRemoving(null),
              onError: (e) => {
                setRemoving(null);
                toast.error(isApiError(e) && e.code === 'LAST_OWNER' ? 'A page needs at least one owner' : e);
              },
            },
          )
        }
      />
    </GlassCard>
  );
}
