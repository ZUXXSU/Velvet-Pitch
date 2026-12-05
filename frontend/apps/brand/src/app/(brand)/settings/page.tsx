'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  privacyApi,
  useBlockedCreators,
  useBrandProfile,
  useBrandSettings,
  useChangePassword,
  usePrivacyNotice,
  useUnblockCreator,
  useUpdateBrandProfile,
  useUpdateBrandSettings,
  useUpload,
  type BrandSettings,
} from '@velvet/api-client';
import { localeLabels, locales, useLocale, type Locale } from '@velvet/i18n';
import {
  Avatar,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SegmentedPills,
  Sheet,
  Skeleton,
  SkeletonList,
  SwitchRow,
  ThemeToggle,
  toast,
} from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { useMutation } from '@tanstack/react-query';
import {
  Bell,
  Camera,
  ChevronRight,
  CreditCard,
  FileText,
  Flag,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Receipt,
  UserCheck,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your brand name').max(80),
  city: z.string().trim().max(60),
  website: z.union([z.literal(''), z.url('Enter a full URL, e.g. https://brand.in')]),
  about: z.string().trim().max(500, 'Keep it under 500 characters'),
});
type ProfileForm = z.infer<typeof profileSchema>;

const MAX_LOGO_BYTES = 5 * 1024 * 1024;

function ProfileSection() {
  const profile = useBrandProfile();
  const update = useUpdateBrandProfile();
  const upload = useUpload('brand_logo');
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const form = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), defaultValues: { name: '', city: '', website: '', about: '' } });
  const { reset } = form;

  useEffect(() => {
    if (profile.data) {
      reset({
        name: profile.data.name ?? '',
        city: profile.data.city ?? '',
        website: profile.data.website ?? '',
        about: profile.data.about ?? '',
      });
    }
  }, [profile.data, reset]);

  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const onLogo = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Please choose an image file.');
    if (file.size > MAX_LOGO_BYTES) return toast.error('Logo must be under 5 MB.');
    setPreview(URL.createObjectURL(file));
    try {
      const logoKey = await upload.mutateAsync(file);
      await update.mutateAsync({ logoKey });
      toast.success('Logo updated');
    } catch (e) {
      setPreview(null);
      toast.error(errorMessage(e));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const submit = form.handleSubmit((v) =>
    update.mutate(
      { name: v.name, city: v.city || null, website: v.website || null, about: v.about || null },
      {
        onSuccess: () => {
          toast.success('Brand profile saved');
          reset(v);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    ),
  );

  if (profile.isPending) {
    return (
      <GlassCard title="Brand profile">
        <div className="flex items-center gap-4">
          <Skeleton className="size-20 rounded-full" />
          <Skeleton className="h-5 w-40" />
        </div>
      </GlassCard>
    );
  }
  if (profile.isError) {
    return (
      <GlassCard title="Brand profile">
        <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
      </GlassCard>
    );
  }

  const uploading = upload.isPending;
  return (
    <GlassCard title="Brand profile" description={`${profile.data?.verified ? 'Verified brand' : 'Verification pending — Velvet Pitch reviews new brands within 1 business day.'} · ${profile.data?.campaignsCount ?? 0} ${profile.data?.campaignsCount === 1 ? 'campaign' : 'campaigns'}`}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar src={preview ?? profile.data?.logoUrl} name={profile.data?.name} size={80} kind="brand" category={profile.data?.category} />
            {uploading ? (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-caption font-semibold text-white tabular">
                {Math.round(upload.progress * 100)}%
              </span>
            ) : null}
          </div>
          <div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void onLogo(e.target.files?.[0])} />
            <PillButton size="md" variant="secondary" trailingIcon={<Camera />} disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? 'Uploading…' : 'Change logo'}
            </PillButton>
            <p className="mt-1.5 px-2 text-caption text-on-surface-variant">PNG, JPG or WebP · up to 5 MB · square works best</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <PillInput label="Brand name" required error={form.formState.errors.name?.message} {...form.register('name')} />
          <PillInput label="City" error={form.formState.errors.city?.message} {...form.register('city')} />
        </div>
        <PillInput label="Website" type="url" placeholder="https://" error={form.formState.errors.website?.message} {...form.register('website')} />
        <PillTextarea label="About" rows={4} placeholder="What should creators know about your brand?" error={form.formState.errors.about?.message} {...form.register('about')} />
        {profile.data?.gstin ? <p className="px-2 text-caption text-on-surface-variant">GSTIN {profile.data.gstin} · contact support to change</p> : null}
        <div className="flex justify-end">
          <PillButton type="submit" size="md" loading={update.isPending && !uploading} disabled={!form.formState.isDirty}>
            Save profile
          </PillButton>
        </div>
      </form>
    </GlassCard>
  );
}

function NotificationsSection() {
  const settings = useBrandSettings();
  const update = useUpdateBrandSettings();
  const s = settings.data;

  const save = (next: BrandSettings) => update.mutate(next, { onError: (e) => toast.error(errorMessage(e)) });
  const setNotif = (key: keyof BrandSettings['notifications'], value: boolean) =>
    s && save({ ...s, notifications: { ...s.notifications, [key]: value } });

  return (
    <GlassCard title="Notifications" description="Choose what Velvet Pitch tells you about.">
      {settings.isPending ? (
        <SkeletonList rows={4} />
      ) : settings.isError || !s ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <div className="divide-y divide-outline/60">
          <SwitchRow icon={<UsersRound />} title="New applicants" description="When creators apply to your campaigns" checked={s.notifications.newApplicants} onCheckedChange={(v) => setNotif('newApplicants', v)} />
          <SwitchRow icon={<Megaphone />} title="Push notifications" description="Posts going live, deadlines, approvals" checked={s.notifications.push} onCheckedChange={(v) => setNotif('push', v)} />
          <SwitchRow icon={<Bell />} title="Weekly reports" description="A Monday summary of reach and spend" checked={s.notifications.weeklyReport} onCheckedChange={(v) => setNotif('weeklyReport', v)} />
          <SwitchRow icon={<CreditCard />} title="Invoice emails" description="Send GST invoices to your billing email" checked={s.notifications.invoices} onCheckedChange={(v) => setNotif('invoices', v)} />
          <SwitchRow icon={<Mail />} title="Email updates" description="Everything above, also by email" checked={s.notifications.email} onCheckedChange={(v) => setNotif('email', v)} />
        </div>
      )}
    </GlassCard>
  );
}

function ApprovalsSection() {
  const settings = useBrandSettings();
  const update = useUpdateBrandSettings();
  const s = settings.data;
  return (
    <GlassCard title="Approvals" description="Control how creator approvals work for your team.">
      {settings.isPending ? (
        <SkeletonList rows={1} />
      ) : settings.isError || !s ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <SwitchRow
          icon={<UserCheck />}
          title="Two-step approvals"
          description="Require a second team member to confirm creator approvals"
          checked={s.twoStepApprovals}
          onCheckedChange={(v) => update.mutate({ ...s, twoStepApprovals: v }, { onError: (e) => toast.error(errorMessage(e)) })}
        />
      )}
    </GlassCard>
  );
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(10, 'Use at least 10 characters')
      .regex(/[A-Za-z]/, 'Include a letter')
      .regex(/\d/, 'Include a number'),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords don’t match' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'Choose a new password' });
type PasswordForm = z.infer<typeof passwordSchema>;

function SecuritySection() {
  const change = useChangePassword();
  const form = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });
  const e = form.formState.errors;
  const submit = form.handleSubmit((v) =>
    change.mutate(
      { currentPassword: v.currentPassword, newPassword: v.newPassword },
      {
        onSuccess: () => {
          toast.success('Password updated', { description: 'Other sessions have been signed out.' });
          form.reset();
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    ),
  );
  return (
    <GlassCard title="Change password">
      <form
        className="space-y-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          void submit();
        }}
      >
        <PillInput label="Current password" type="password" autoComplete="current-password" leadingIcon={<Lock />} error={e.currentPassword?.message} {...form.register('currentPassword')} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <PillInput label="New password" type="password" autoComplete="new-password" error={e.newPassword?.message} {...form.register('newPassword')} />
          <PillInput label="Confirm new password" type="password" autoComplete="new-password" error={e.confirm?.message} {...form.register('confirm')} />
        </div>
        <div className="flex justify-end">
          <PillButton type="submit" size="md" loading={change.isPending}>
            Update password
          </PillButton>
        </div>
      </form>
    </GlassCard>
  );
}

function BlockedSection() {
  const blocked = useBlockedCreators();
  const unblock = useUnblockCreator();
  const list = blocked.data ?? [];
  return (
    <GlassCard title="Blocked creators" description="Blocked creators can’t apply to your campaigns.">
      {blocked.isPending ? (
        <SkeletonList rows={2} />
      ) : list.length === 0 ? (
        <p className="text-body text-on-surface-variant">You haven’t blocked anyone.</p>
      ) : (
        <ul className="divide-y divide-outline/60">
          {list.map((c) => (
            <li key={c.creatorId} className="flex items-center gap-3 py-3">
              <Avatar src={c.avatarUrl} name={c.name} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-medium text-on-surface">{c.name}</p>
                <p className="truncate text-caption text-on-surface-variant">@{c.handle.replace(/^@/, '')}</p>
              </div>
              <PillButton
                size="sm"
                variant="secondary"
                trailingIcon={null}
                disabled={unblock.isPending}
                onClick={() =>
                  unblock.mutate(c.creatorId, {
                    onSuccess: () => toast.success(`${c.name} unblocked`),
                    onError: (err) => toast.error(errorMessage(err)),
                  })
                }
              >
                Unblock
              </PillButton>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}

type DsrType = 'access' | 'correction' | 'erasure' | 'grievance';
const dsrOptions: { value: DsrType; label: string }[] = [
  { value: 'access', label: 'Get a copy of my data' },
  { value: 'correction', label: 'Correct my data' },
  { value: 'erasure', label: 'Delete my data' },
  { value: 'grievance', label: 'Raise a grievance' },
];

function PrivacySheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [type, setType] = useState<DsrType>('access');
  const [details, setDetails] = useState('');
  const create = useMutation({ mutationFn: privacyApi.createRequest });
  const notice = usePrivacyNotice();
  const officer = notice.data?.grievanceOfficer;
  const submit = () =>
    create.mutate(
      { type, details: details.trim() },
      {
        onSuccess: () => {
          toast.success('Request submitted', { description: 'Our grievance officer will respond within the DPDP timelines.' });
          setDetails('');
          onOpenChange(false);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Privacy request"
      description="Exercise your rights under India’s DPDP Act."
      footer={
        <PillButton fullWidth loading={create.isPending} disabled={details.trim().length < 10} onClick={submit}>
          Submit request
        </PillButton>
      }
    >
      <div className="space-y-4">
        <PillSelect label="Request type" value={type} onChange={(e) => setType(e.target.value as DsrType)} options={dsrOptions} />
        <PillTextarea label="Details" rows={5} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} hint="At least 10 characters." />
        {officer ? (
          <p className="px-2 text-caption text-on-surface-variant">
            Grievance officer: {officer.name} ·{' '}
            <a href={`mailto:${officer.email}`} className="font-medium text-accent-text">
              {officer.email}
            </a>
            {notice.data?.noticeUrl ? (
              <>
                {' · '}
                <a href={notice.data.noticeUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent-text">
                  Privacy notice
                </a>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}

function LinkRow({ href, icon, title, description }: { href: string; icon: ReactNode; title: string; description?: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 rounded-[20px] px-2 py-3 transition-colors hover:bg-surface-muted">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-muted text-on-surface [&_svg]:size-5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-medium text-on-surface">{title}</span>
        {description ? <span className="block text-caption text-on-surface-variant">{description}</span> : null}
      </span>
      <ChevronRight className="size-5 text-on-surface-variant" />
    </Link>
  );
}

export default function SettingsPage() {
  const { logout } = useAuth();
  const router = useRouter();
  const { locale, setLocale } = useLocale();
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Settings" subtitle="Profile, appearance, notifications and security." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <ProfileSection />
          <GlassCard title="Appearance">
            <div className="space-y-5">
              <div>
                <p className="mb-2 px-1 text-label text-on-surface">Theme</p>
                <ThemeToggle />
              </div>
              <div>
                <p className="mb-2 px-1 text-label text-on-surface">Language</p>
                <SegmentedPills<Locale>
                  ariaLabel="Language"
                  value={locale}
                  onChange={setLocale}
                  options={locales.map((l) => ({ value: l, label: localeLabels[l] }))}
                />
              </div>
            </div>
          </GlassCard>
          <NotificationsSection />
          <ApprovalsSection />
        </div>
        <div className="space-y-6">
          <GlassCard title="Workspace">
            <LinkRow href={routes.team} icon={<UsersRound />} title="Team" description="Members, roles and invites" />
            <LinkRow href={routes.billing} icon={<Receipt />} title="Billing" description="Invoices and payments" />
            <LinkRow href={routes.notifications} icon={<Bell />} title="Notifications" description="Your inbox" />
            <LinkRow href={routes.myReports} icon={<Flag />} title="My reports" description="Reports you filed and their outcome" />
          </GlassCard>
          <SecuritySection />
          <BlockedSection />
          <GlassCard title="Privacy & legal">
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="flex w-full items-center gap-4 rounded-[20px] px-2 py-3 text-left transition-colors hover:bg-surface-muted"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-muted text-on-surface">
                <ShieldCheck className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-medium text-on-surface">Data & privacy request</span>
                <span className="block text-caption text-on-surface-variant">Access, correct or delete your data</span>
              </span>
              <ChevronRight className="size-5 text-on-surface-variant" />
            </button>
            <a href="/legal/terms/" className="flex items-center gap-4 rounded-[20px] px-2 py-3 hover:bg-surface-muted">
              <span className="flex size-11 items-center justify-center rounded-full bg-surface-muted">
                <FileText className="size-5" />
              </span>
              <span className="flex-1 text-body font-medium text-on-surface">Terms of service</span>
            </a>
            <a href="/legal/privacy/" className="flex items-center gap-4 rounded-[20px] px-2 py-3 hover:bg-surface-muted">
              <span className="flex size-11 items-center justify-center rounded-full bg-surface-muted">
                <ShieldCheck className="size-5" />
              </span>
              <span className="flex-1 text-body font-medium text-on-surface">Privacy policy</span>
            </a>
          </GlassCard>
          <PillButton
            fullWidth
            variant="danger"
            trailingIcon={<LogOut />}
            loading={loggingOut}
            onClick={async () => {
              setLoggingOut(true);
              await logout();
              router.replace(routes.login);
            }}
          >
            Log out
          </PillButton>
        </div>
      </div>
      <PrivacySheet open={privacyOpen} onOpenChange={setPrivacyOpen} />
    </div>
  );
}
