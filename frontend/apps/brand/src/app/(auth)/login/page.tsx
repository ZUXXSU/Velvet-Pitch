'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Banner, PillButton, PillInput, toast } from '@velvet/ui';
import { RedirectIfAuthenticated, safeNext, useAuth, type SignInOutcome } from '@velvet/web-auth';
import { KeyRound, Lock, Mail } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageLoading } from '@/components/app-shell';
import { AuthHeading } from '@/features/auth/auth-heading';
import { GoogleButton } from '@/features/auth/google-button';
import { emailSchema } from '@/features/auth/schemas';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const passwordForm = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') });
const phoneRe = /^(?:\+?91[\s-]?)?[6-9]\d{9}$/;
const otpForm = z.object({
  email: z
    .string()
    .trim()
    .refine((v) => phoneRe.test(v.replace(/[\s-]/g, '')) || emailSchema.safeParse(v).success, 'Enter your email or 10-digit mobile number'),
});

export function otpTarget(raw: string): { channel: 'email' | 'sms'; identifier: string } {
  const v = raw.trim();
  const digits = v.replace(/[\s-]/g, '');
  if (phoneRe.test(digits)) return { channel: 'sms', identifier: `+91${digits.slice(-10)}` };
  return { channel: 'email', identifier: v };
}
type PasswordValues = z.infer<typeof passwordForm>;
type OtpValues = z.infer<typeof otpForm>;

function withNext(path: string, next: string | null): string {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

function LoginForm() {
  const t = useTranslations('auth');
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get('next');
  const expired = search.get('reason') === 'expired';
  const auth = useAuth();
  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [googleBusy, setGoogleBusy] = useState(false);

  const pw = useForm<PasswordValues>({ resolver: zodResolver(passwordForm), defaultValues: { email: '', password: '' } });
  const otp = useForm<OtpValues>({ resolver: zodResolver(otpForm), defaultValues: { email: '' } });

  const after = (r: SignInOutcome) => {
    if (r.status === 'mfa_required') {
      router.push(withNext(routes.mfa, next));
      return;
    }
    router.replace(safeNext(next, routes.space));
  };

  const onPassword = pw.handleSubmit(async (v) => {
    try {
      after(await auth.login(v.email.trim(), v.password));
    } catch (e) {
      pw.setError('root', { message: errorMessage(e) });
    }
  });

  const onOtp = otp.handleSubmit(async (v) => {
    try {
      const sent = await auth.sendOtp({ ...otpTarget(v.email), purpose: 'login' });
      toast.success(`Code sent to ${sent.maskedTarget}`);
      router.push(withNext(routes.verifyOtp, next));
    } catch (e) {
      otp.setError('root', { message: errorMessage(e) });
    }
  });

  const onGoogle = async (idToken: string) => {
    setGoogleBusy(true);
    try {
      after(await auth.loginWithGoogle(idToken));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setGoogleBusy(false);
    }
  };

  const rootError = mode === 'password' ? pw.formState.errors.root?.message : otp.formState.errors.root?.message;

  return (
    <div>
      <AuthHeading title={t('welcomeBack')} subtitle={t('loginSubtitle')} />

      {expired ? (
        <Banner tone="warning" className="mb-5">
          {t('sessionExpired')}
        </Banner>
      ) : null}
      {rootError ? (
        <Banner tone="danger" className="mb-5">
          {rootError}
        </Banner>
      ) : null}

      {mode === 'password' ? (
        <form onSubmit={onPassword} noValidate className="space-y-4">
          <PillInput
            label={t('email')}
            type="email"
            autoComplete="email"
            inputMode="email"
            leadingIcon={<Mail />}
            placeholder="you@company.com"
            error={pw.formState.errors.email?.message}
            {...pw.register('email')}
          />
          <PillInput
            label={t('password')}
            type="password"
            autoComplete="current-password"
            leadingIcon={<Lock />}
            placeholder="••••••••••"
            error={pw.formState.errors.password?.message}
            {...pw.register('password')}
          />
          <div className="flex justify-end px-2">
            <Link href={routes.forgot} className="text-label text-accent-text hover:underline">
              {t('forgot')}
            </Link>
          </div>
          <PillButton type="submit" fullWidth loading={pw.formState.isSubmitting}>
            {t('login')}
          </PillButton>
        </form>
      ) : (
        <form onSubmit={onOtp} noValidate className="space-y-4">
          <PillInput
            label="Email or mobile"
            type="text"
            autoComplete="username"
            leadingIcon={<Mail />}
            placeholder="you@company.com or 98XXXXXXXX"
            hint="We'll send a 6-digit code. Works for brands and creators."
            error={otp.formState.errors.email?.message}
            {...otp.register('email')}
          />
          <PillButton type="submit" fullWidth loading={otp.formState.isSubmitting}>
            Send code
          </PillButton>
        </form>
      )}

      <div className="mt-4">
        <PillButton
          variant="secondary"
          fullWidth
          trailingIcon={mode === 'password' ? <KeyRound /> : <Lock />}
          onClick={() => setMode(mode === 'password' ? 'otp' : 'password')}
        >
          {mode === 'password' ? t('loginWithOtp') : t('loginWithPassword')}
        </PillButton>
      </div>

      {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? (
        <>
          <div className="my-6 flex items-center gap-3 text-caption text-on-surface-variant">
            <span className="h-px flex-1 bg-outline" />
            {t('orContinueWith')}
            <span className="h-px flex-1 bg-outline" />
          </div>
          <GoogleButton onCredential={onGoogle} disabled={googleBusy} text="signin_with" />
        </>
      ) : null}

      <p className="mt-8 text-center text-body text-on-surface-variant">
        {t('noAccount')}{' '}
        <Link href={withNext(routes.signup, next)} className="font-semibold text-on-surface underline-offset-4 hover:underline">
          {t('createAccount')}
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <RedirectIfAuthenticated to={routes.space} fallback={<PageLoading />}>
      <LoginForm />
    </RedirectIfAuthenticated>
  );
}
