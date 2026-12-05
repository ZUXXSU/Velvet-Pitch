'use client';

import {
  isPasskeySupported,
  useChangePassword,
  useMfaDevices,
  useRegisterPasskey,
  useRemoveMfaDevice,
  useTotpConfirm,
  useTotpSetup,
  useAdminSiteInfo,
  useUpdateAdminSiteInfo,
  type AdminSiteInfo,
  type MfaDevice,
} from '@velvet/api-client';
import {
  Avatar,
  Banner,
  CircleIconButton,
  ConfirmDialog,
  Dialog,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillTextarea,
  SkeletonList,
  ThemeToggle,
  formatDate,
  formatRelative,
  toast,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { Copy, Fingerprint, KeyRound, Lock, LogOut, Smartphone, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { OtpInput } from '@/components/otp-input';
import { useStepUpGate } from '@/components/step-up';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

function TotpDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const setup = useTotpSetup();
  const confirm = useTotpConfirm();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCode('');
      setError(null);
      setup.mutate(undefined, { onError: (e) => setError(errorMessage(e)) });
    }
  }, [open]);

  const verify = (v: string) => {
    if (v.length !== 6) return;
    confirm.mutate(v, {
      onSuccess: () => {
        toast.success('Authenticator added');
        onOpenChange(false);
      },
      onError: (e) => {
        setCode('');
        setError(errorMessage(e));
      },
    });
  };

  const secret = setup.data?.secret;
  const grouped = secret?.replace(/(.{4})/g, '$1 ').trim();

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add authenticator app"
      description="Add the key to Google Authenticator, 1Password or Authy, then enter the 6-digit code."
      footer={
        <PillButton fullWidth disabled={code.length !== 6 || !secret} loading={confirm.isPending} onClick={() => verify(code)}>
          Verify & add
        </PillButton>
      }
    >
      <div className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        {setup.isPending ? (
          <SkeletonList rows={2} />
        ) : secret ? (
          <div className="space-y-2 rounded-[24px] bg-surface-solid p-4 ring-1 ring-outline">
            <p className="text-caption text-on-surface-variant">Setup key</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 select-all break-all font-mono text-label text-on-surface">{grouped}</code>
              <CircleIconButton
                label="Copy key"
                icon={<Copy />}
                size="sm"
                onClick={() =>
                  void navigator.clipboard.writeText(secret).then(
                    () => toast.success('Key copied'),
                    () => toast.error('Copy failed'),
                  )
                }
              />
            </div>
            {setup.data?.otpauthUrl ? (
              <a href={setup.data.otpauthUrl} className="inline-flex text-label text-accent-text hover:underline">
                Open in authenticator app
              </a>
            ) : null}
          </div>
        ) : null}
        <OtpInput value={code} onChange={setCode} onComplete={verify} disabled={!secret || confirm.isPending} error={!!error} autoFocus={false} />
      </div>
    </Dialog>
  );
}

function MfaCard() {
  const devices = useMfaDevices();
  const register = useRegisterPasskey();
  const remove = useRemoveMfaDevice();
  const { withStepUp } = useStepUpGate();
  const [totpOpen, setTotpOpen] = useState(false);
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [passkeyName, setPasskeyName] = useState('');
  const [removing, setRemoving] = useState<MfaDevice | null>(null);
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(isPasskeySupported()), []);

  const list = devices.data ?? [];

  const addPasskey = async () => {
    try {
      const r = await withStepUp(() => register.mutateAsync({ name: passkeyName.trim() || undefined }), { title: 'Verify to add a passkey' });
      if (r) {
        toast.success('Passkey added');
        setPasskeyOpen(false);
        setPasskeyName('');
      }
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <GlassCard
      title="Multi-factor authentication"
      description="Required for all staff. Keep at least one method."
      actions={
        <div className="flex flex-wrap gap-2">
          <PillButton size="sm" variant="secondary" trailingIcon={<Smartphone />} onClick={() => setTotpOpen(true)}>
            Authenticator
          </PillButton>
          {supported ? (
            <PillButton size="sm" trailingIcon={<Fingerprint />} onClick={() => setPasskeyOpen(true)}>
              Passkey
            </PillButton>
          ) : null}
        </div>
      }
    >
      {devices.isError ? (
        <ErrorState error={devices.error} onRetry={() => void devices.refetch()} />
      ) : devices.isPending ? (
        <SkeletonList rows={2} />
      ) : list.length ? (
        <ul className="divide-y divide-outline/60">
          {list.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                {d.type === 'passkey' ? <Fingerprint className="size-5" /> : <Smartphone className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-label text-on-surface">{d.name ?? (d.type === 'passkey' ? 'Passkey' : 'Authenticator app')}</p>
                <p className="truncate text-caption text-on-surface-variant">
                  Added {formatDate(d.createdAt)}
                  {d.lastUsedAt ? ` · used ${formatRelative(d.lastUsedAt)}` : ''}
                </p>
              </div>
              <CircleIconButton label="Remove" icon={<Trash2 />} size="sm" variant="danger" disabled={list.length <= 1} onClick={() => setRemoving(d)} />
            </li>
          ))}
        </ul>
      ) : (
        <Banner tone="warning">No MFA methods registered. Add one now — sensitive actions will be blocked without it.</Banner>
      )}

      <TotpDialog open={totpOpen} onOpenChange={setTotpOpen} />
      <Dialog
        open={passkeyOpen}
        onOpenChange={setPasskeyOpen}
        title="Add a passkey"
        description="Use Touch ID, Windows Hello or a security key."
        footer={
          <PillButton fullWidth loading={register.isPending} trailingIcon={<Fingerprint />} onClick={() => void addPasskey()}>
            Continue
          </PillButton>
        }
      >
        <PillInput label="Name" placeholder="MacBook Touch ID" value={passkeyName} onChange={(e) => setPasskeyName(e.target.value)} maxLength={40} />
      </Dialog>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => {
          if (!o) setRemoving(null);
        }}
        title="Remove this method?"
        description="You won’t be able to use it to sign in or verify sensitive actions."
        confirmLabel="Remove"
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            const r = await withStepUp(() => remove.mutateAsync(removing.id).then(() => true), { title: 'Verify to remove MFA method', force: true });
            if (r) {
              toast.success('Method removed');
              setRemoving(null);
            }
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
    </GlassCard>
  );
}

function PasswordCard() {
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const mismatch = again.length > 0 && next !== again;
  const valid = current.length > 0 && next.length >= 12 && next === again;
  return (
    <GlassCard title="Password" description="Only used as a fallback to Google Workspace sign-in.">
      <form
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          change.mutate(
            { currentPassword: current, newPassword: next },
            {
              onSuccess: () => {
                toast.success('Password changed', { description: 'Other sessions were signed out.' });
                setCurrent('');
                setNext('');
                setAgain('');
              },
              onError: (err) => toast.error(errorMessage(err)),
            },
          );
        }}
      >
        <PillInput label="Current" type="password" autoComplete="current-password" leadingIcon={<Lock />} value={current} onChange={(e) => setCurrent(e.target.value)} />
        <PillInput label="New" type="password" autoComplete="new-password" leadingIcon={<KeyRound />} hint="At least 12 characters" value={next} onChange={(e) => setNext(e.target.value)} />
        <PillInput label="Confirm" type="password" autoComplete="new-password" error={mismatch ? 'Passwords don’t match' : null} value={again} onChange={(e) => setAgain(e.target.value)} />
        <div className="md:col-span-3">
          <PillButton type="submit" size="md" disabled={!valid} loading={change.isPending}>
            Change password
          </PillButton>
        </div>
      </form>
    </GlassCard>
  );
}

type FieldDef = { key: string; label: string; multiline?: boolean; required?: boolean; max: number };
const SITE_GROUPS: { group: keyof AdminSiteInfo; title: string; fields: FieldDef[] }[] = [
  {
    group: 'about',
    title: 'About',
    fields: [
      { key: 'name', label: 'Name', required: true, max: 80 },
      { key: 'tagline', label: 'Tagline', max: 160 },
      { key: 'description', label: 'Description', multiline: true, max: 2000 },
    ],
  },
  {
    group: 'apps',
    title: 'App downloads',
    fields: [
      { key: 'iosUrl', label: 'iOS (App Store)', max: 500 },
      { key: 'androidUrl', label: 'Android (Play Store)', max: 500 },
      { key: 'webUrl', label: 'Web app', max: 500 },
    ],
  },
  {
    group: 'legal',
    title: 'Legal',
    fields: [
      { key: 'privacyUrl', label: 'Privacy policy', max: 500 },
      { key: 'termsUrl', label: 'Terms of service', max: 500 },
      { key: 'licenseUrl', label: 'License', max: 500 },
      { key: 'agreementUrl', label: 'User agreement', max: 500 },
      { key: 'refundUrl', label: 'Refund policy', max: 500 },
      { key: 'cookiesUrl', label: 'Cookie policy', max: 500 },
    ],
  },
  {
    group: 'socials',
    title: 'Social',
    fields: [
      { key: 'facebook', label: 'Facebook', max: 500 },
      { key: 'instagram', label: 'Instagram', max: 500 },
      { key: 'linkedin', label: 'LinkedIn', max: 500 },
      { key: 'x', label: 'X', max: 500 },
      { key: 'youtube', label: 'YouTube', max: 500 },
      { key: 'threads', label: 'Threads', max: 500 },
      { key: 'whatsapp', label: 'WhatsApp', max: 500 },
      { key: 'telegram', label: 'Telegram', max: 500 },
      { key: 'discord', label: 'Discord', max: 500 },
      { key: 'github', label: 'GitHub', max: 500 },
    ],
  },
  {
    group: 'contact',
    title: 'Contact',
    fields: [
      { key: 'email', label: 'Email', max: 200 },
      { key: 'phone', label: 'Phone', max: 40 },
      { key: 'supportUrl', label: 'Support URL', max: 500 },
      { key: 'address', label: 'Address', multiline: true, max: 500 },
    ],
  },
  {
    group: 'maker',
    title: 'Maker / credits',
    fields: [
      { key: 'name', label: 'Name', max: 120 },
      { key: 'role', label: 'Role', max: 120 },
      { key: 'portfolioUrl', label: 'Portfolio URL', max: 500 },
      { key: 'note', label: 'Note', multiline: true, max: 500 },
    ],
  },
];
const URL_FIELD = /url$/i;

function SiteInfoCard() {
  const info = useAdminSiteInfo();
  const update = useUpdateAdminSiteInfo();
  const [form, setForm] = useState<Record<string, Record<string, string>>>({});

  useEffect(() => {
    if (!info.data) return;
    const next: Record<string, Record<string, string>> = {};
    for (const g of SITE_GROUPS) {
      const values = info.data[g.group] as Record<string, string | null>;
      next[g.group] = Object.fromEntries(g.fields.map((f) => [f.key, values[f.key] ?? '']));
    }
    setForm(next);
  }, [info.data]);

  const invalid = (group: keyof AdminSiteInfo, key: string, v: string) => {
    const isUrl = group === 'socials' || URL_FIELD.test(key);
    if (!v.trim()) return null;
    if (isUrl && !(v.startsWith('/') || /^https?:\/\/\S+$/i.test(v.trim()))) return 'Use https://… or a path starting with /';
    if (group === 'contact' && key === 'email' && !/^\S+@\S+\.\S+$/.test(v.trim())) return 'Invalid email';
    return null;
  };
  const hasErrors = SITE_GROUPS.some((g) => g.fields.some((f) => invalid(g.group, f.key, form[g.group]?.[f.key] ?? '') || (f.required && !(form[g.group]?.[f.key] ?? '').trim())));

  const save = () => {
    const body = Object.fromEntries(
      SITE_GROUPS.map((g) => [
        g.group,
        Object.fromEntries(
          g.fields.map((f) => {
            const v = (form[g.group]?.[f.key] ?? '').trim();
            return [f.key, g.group === 'about' ? v : v || null];
          }),
        ),
      ]),
    );
    update.mutate(body, {
      onSuccess: () => toast.success('Site info saved'),
      onError: (e) => toast.error(errorMessage(e)),
    });
  };

  return (
    <GlassCard
      title="Site & links"
      description="Shown on the public welcome page: about, app downloads, legal, social, contact and credits."
      actions={
        <PillButton size="sm" disabled={!info.data || hasErrors} loading={update.isPending} onClick={save}>
          Save
        </PillButton>
      }
    >
      {info.isError ? (
        <ErrorState error={info.error} onRetry={() => void info.refetch()} />
      ) : info.isPending ? (
        <SkeletonList rows={4} />
      ) : (
        <div className="space-y-6">
          {SITE_GROUPS.map((g) => (
            <section key={g.group} className="space-y-3">
              <h3 className="text-label text-on-surface">{g.title}</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {g.fields.map((f) => {
                  const value = form[g.group]?.[f.key] ?? '';
                  const set = (v: string) => setForm((p) => ({ ...p, [g.group]: { ...p[g.group], [f.key]: v } }));
                  return f.multiline ? (
                    <div key={f.key} className="md:col-span-2">
                      <PillTextarea label={f.label} value={value} maxLength={f.max} onChange={(e) => set(e.target.value)} />
                    </div>
                  ) : (
                    <PillInput key={f.key} label={f.label} value={value} maxLength={f.max} error={invalid(g.group, f.key, value)} onChange={(e) => set(e.target.value)} />
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Settings" subtitle="Your profile, appearance and sign-in security." />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <GlassCard title="Profile">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar src={user?.avatarUrl} name={user?.name} size={64} />
            <div className="min-w-0 flex-1 basis-32">
              <p className="truncate text-title text-on-surface">{user?.name}</p>
              <p className="text-caption text-on-surface-variant">{user?.adminRoles.map((r) => r.replace(/_/g, ' ')).join(' · ') || 'No roles assigned'}</p>
              <p className="mt-1 text-caption text-on-surface-variant">{user?.permissions.length ?? 0} permissions</p>
            </div>
            <PillButton
              size="sm"
              variant="secondary"
              trailingIcon={<LogOut />}
              onClick={async () => {
                await logout();
                router.replace(routes.login);
              }}
            >
              Sign out
            </PillButton>
          </div>
        </GlassCard>
        <GlassCard title="Appearance" description="Applies to this browser.">
          <ThemeToggle variant="segmented" />
        </GlassCard>
      </div>
      <MfaCard />
      <PasswordCard />
      {user?.permissions.includes('integration.manage') ? <SiteInfoCard /> : null}
    </div>
  );
}
