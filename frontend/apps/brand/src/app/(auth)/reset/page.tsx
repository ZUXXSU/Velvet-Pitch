'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { authApi } from '@velvet/api-client';
import { Banner, EmptyState, PillButton, PillInput, pillButtonClass, toast } from '@velvet/ui';
import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthHeading } from '@/features/auth/auth-heading';
import { PasswordHints } from '@/features/auth/password-hints';
import { passwordSchema } from '@/features/auth/schemas';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords don’t match' });
type Values = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  const token = useSearchParams().get('token');
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } });

  if (!token) {
    return (
      <EmptyState
        compact
        image="errorGeneric"
        title="This reset link is invalid"
        description="Request a new password reset link."
        action={
          <Link href={routes.forgot} className={pillButtonClass({ size: 'md' })}>
            Request new link
          </Link>
        }
      />
    );
  }

  const onSubmit = handleSubmit(async (v) => {
    try {
      await authApi.resetPassword({ token, password: v.password });
      toast.success('Password updated', { description: 'Sign in with your new password.' });
      router.replace(routes.login);
    } catch (e) {
      setError('root', { message: errorMessage(e, 'This reset link is invalid or has expired.') });
    }
  });

  return (
    <div>
      <AuthHeading title={t('resetTitle')} />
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
