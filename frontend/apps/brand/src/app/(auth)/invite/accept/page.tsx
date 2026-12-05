'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { authApi, isApiError, useAcceptInvite, type InviteAcceptResult } from '@velvet/api-client';
import { Banner, EmptyState, PillButton, PillInput, pillButtonClass, toast } from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { Lock, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageLoading } from '@/components/app-shell';
import { AuthHeading } from '@/features/auth/auth-heading';
import { PasswordHints } from '@/features/auth/password-hints';
import { passwordSchema } from '@/features/auth/schemas';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const passwordFormSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords don’t match' });
type PasswordFormValues = z.infer<typeof passwordFormSchema>;

function SetPasswordForm({ token, brandName, onDone }: { token: string; brandName: string; onDone: () => Promise<void> }) {
  const t = useTranslations('auth');
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PasswordFormValues>({ resolver: zodResolver(passwordFormSchema), defaultValues: { password: '', confirm: '' } });

  const onSubmit = handleSubmit(async (v) => {
    try {
      await authApi.setPassword({ token, password: v.password });
      await onDone();
    } catch (e) {
      setError('root', { message: errorMessage(e, 'This link is invalid or has expired. Ask your team owner to send a new invite.') });
    }
  });

  return (
    <div>
      <AuthHeading title="Set your password" subtitle={`Create a password to finish joining ${brandName}.`} />
      {errors.root?.message ? (
        <Banner tone="danger" className="mb-5">
          {errors.root.message}
        </Banner>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <PillInput
          label={t('newPassword')}
          type="password"
          autoComplete="new-password"
          leadingIcon={<Lock />}
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordHints value={watch('password')} />
        <PillInput
          label={t('confirmPassword')}
          type="password"
          autoComplete="new-password"
          leadingIcon={<Lock />}
          error={errors.confirm?.message}
          {...register('confirm')}
        />
        <PillButton type="submit" fullWidth loading={isSubmitting}>
          {t('updatePassword')}
        </PillButton>
      </form>
    </div>
  );
}

export default function InviteAcceptPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  const search = useSearchParams();
  const token = search.get('token');
  const { status, user, reload } = useAuth();
  const accept = useAcceptInvite();
  const [name, setName] = useState('');
  const [pending, setPending] = useState<{ token: string; brandName: string } | null>(null);

  if (pending) {
    return (
      <SetPasswordForm
        token={pending.token}
        brandName={pending.brandName}
        onDone={async () => {
          await reload();
          toast.success('You’ve joined the team');
          router.replace(routes.dashboard);
        }}
      />
    );
  }

  if (!token) {
    return (
      <EmptyState
        compact
        image="errorGeneric"
        title="Invite link is incomplete"
        description="Open the link from your invitation email again, or ask your team owner to resend it."
        action={
          <Link href={routes.home} className={pillButtonClass({ size: 'md' })}>
            Go home
          </Link>
        }
      />
    );
  }

  if (status === 'loading') return <PageLoading />;

  const here = `${routes.inviteAccept}?token=${encodeURIComponent(token)}`;
  const invalid = isApiError(accept.error) && (accept.error.code === 'INVITE_INVALID' || accept.error.status === 404 || accept.error.status === 410);

  if (invalid) {
    return (
      <EmptyState
        compact
        image="errorGeneric"
        title="This invite is no longer valid"
        description="It may have expired or already been used. Ask your team owner to send a new invite."
        action={
          <Link href={status === 'authenticated' ? routes.dashboard : routes.login} className={pillButtonClass({ size: 'md' })}>
            {status === 'authenticated' ? 'Go to dashboard' : 'Sign in'}
          </Link>
        }
      />
    );
  }

  const onAccepted = async (result: InviteAcceptResult) => {
    if (result.setPasswordToken) {
      setPending({ token: result.setPasswordToken, brandName: result.brandName });
      return;
    }
    if (result.nextStep === 'sign_in') {
      toast.success('You’ve joined the team', { description: 'Sign in to continue.' });
      router.replace(routes.login);
      return;
    }
    await reload();
    toast.success('You’ve joined the team');
    router.replace(routes.dashboard);
  };

  const onError = (e: unknown) => {
    if (!(isApiError(e) && e.code === 'INVITE_INVALID')) toast.error(errorMessage(e));
  };

  if (status === 'anonymous') {
    return (
      <div>
        <AuthHeading
          title={t('inviteTitle')}
          subtitle="You've been invited to a brand workspace on Velvet Pitch. Enter your name to accept, or sign in with the invited email."
        />
        {accept.error && !invalid ? (
          <Banner tone="danger" className="mb-5">
            {errorMessage(accept.error)}
          </Banner>
        ) : null}
        <div className="space-y-3">
          <PillInput label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          <PillButton
            fullWidth
            loading={accept.isPending}
            disabled={name.trim().length < 2}
            trailingIcon={<UsersRound />}
            onClick={() => accept.mutate({ token, name: name.trim() }, { onSuccess: onAccepted, onError })}
          >
            Accept invite
          </PillButton>
          <Link href={`${routes.login}?next=${encodeURIComponent(here)}`} className={pillButtonClass({ variant: 'secondary', fullWidth: true })}>
            {t('login')}
          </Link>
        </div>
      </div>
    );
  }

  const onAccept = () => accept.mutate({ token }, { onSuccess: onAccepted, onError });

  return (
    <div>
      <AuthHeading title={t('inviteTitle')} subtitle={`Signed in as ${user?.name ?? 'you'}. Accept to join this brand workspace.`} />
      {accept.error && !invalid ? (
        <Banner tone="danger" className="mb-5">
          {errorMessage(accept.error)}
        </Banner>
      ) : null}
      <PillButton fullWidth loading={accept.isPending} trailingIcon={<UsersRound />} onClick={onAccept}>
        Accept invite
      </PillButton>
    </div>
  );
}
