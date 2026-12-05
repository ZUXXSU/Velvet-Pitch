'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { authApi, isApiError } from '@velvet/api-client';
import { Banner, EmptyState, PillButton, PillInput, pillButtonClass } from '@velvet/ui';
import { Mail, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthHeading } from '@/features/auth/auth-heading';
import { emailSchema } from '@/features/auth/schemas';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const schema = z.object({ email: emailSchema });
type Values = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const t = useTranslations('auth');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async (v) => {
    try {
      await authApi.forgotPassword({ email: v.email.trim().toLowerCase() });
      setSentTo(v.email.trim());
    } catch (e) {
      if (isApiError(e) && (e.code === 'RATE_LIMITED' || e.code === 'NETWORK_ERROR' || e.status >= 500)) {
        setError('root', { message: errorMessage(e) });
      } else {
        setSentTo(v.email.trim());
      }
    }
  });

  if (sentTo) {
    return (
      <EmptyState
        compact
        image="emptyNotifications"
        title="Check your inbox"
        description={`If an account exists for ${sentTo}, we've sent a link to reset your password. It expires shortly.`}
        action={
          <Link href={routes.login} className={pillButtonClass({ size: 'md' })}>
            Back to sign in
          </Link>
        }
      />
    );
  }

  return (
    <div>
      <AuthHeading title={t('forgotTitle')} subtitle={t('forgotSubtitle')} />
      {errors.root?.message ? (
        <Banner tone="danger" className="mb-5">
          {errors.root.message}
        </Banner>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <PillInput
          label={t('email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          leadingIcon={<Mail />}
          placeholder="you@company.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <PillButton type="submit" fullWidth loading={isSubmitting} trailingIcon={<Send />}>
          {t('sendLink')}
        </PillButton>
      </form>
      <p className="mt-6 text-center text-label text-on-surface-variant">
        <Link href={routes.login} className="hover:underline">
          ← {t('login')}
        </Link>
      </p>
    </div>
  );
}
