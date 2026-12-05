'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Banner, PillButton, PillInput, toast } from '@velvet/ui';
import { RedirectIfAuthenticated, safeNext, useAuth, type SignInOutcome } from '@velvet/web-auth';
import { Lock, Mail } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageLoading } from '@/components/guards';
import { GoogleButton } from '@/features/auth/google-button';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your work email').email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});
type Values = z.infer<typeof schema>;

function withNext(path: string, next: string | null): string {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get('next');
  const expired = search.get('reason') === 'expired';
  const auth = useAuth();
  const [showPassword, setShowPassword] = useState(!process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);
  const [googleBusy, setGoogleBusy] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const after = (r: SignInOutcome) => {
    if (r.status === 'mfa_required') {
      router.push(withNext(routes.mfa, next));
      return;
    }
    router.replace(safeNext(next, routes.overview));
  };

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      after(await auth.login(v.email.trim(), v.password));
    } catch (e) {
      form.setError('root', { message: errorMessage(e) });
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

  const rootError = form.formState.errors.root?.message;

  return (
    <div>
      <h1 className="text-h1 text-on-surface">
        Admin <span className="italic text-accent-text">console</span>
      </h1>
      <p className="mt-1.5 text-body text-on-surface-variant">Sign in with your Velvet Pitch Google Workspace account.</p>

      <div className="mt-6 space-y-4">
        {expired ? <Banner tone="warning">Your session expired. Please sign in again.</Banner> : null}
        {rootError ? <Banner tone="danger">{rootError}</Banner> : null}

        {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? <GoogleButton onCredential={onGoogle} disabled={googleBusy} text="signin_with" /> : null}

        {showPassword ? (
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <PillInput
              label="Work email"
              type="email"
              autoComplete="username"
              inputMode="email"
              leadingIcon={<Mail />}
              placeholder="you@velvetpitch.com"
              error={form.formState.errors.email?.message}
              {...form.register('email')}
            />
            <PillInput
              label="Password"
              type="password"
              autoComplete="current-password"
              leadingIcon={<Lock />}
              placeholder="••••••••••"
              error={form.formState.errors.password?.message}
              {...form.register('password')}
            />
            <PillButton type="submit" fullWidth loading={form.formState.isSubmitting}>
              Continue
            </PillButton>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowPassword(true)}
            className="w-full text-center text-label text-on-surface-variant underline-offset-4 hover:text-on-surface hover:underline"
          >
            Use email and password instead
          </button>
        )}
      </div>

      <p className="mt-6 text-caption text-on-surface-variant">
        Multi-factor authentication is required for every staff account. Sensitive actions ask you to verify again.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <RedirectIfAuthenticated to={routes.overview} fallback={<PageLoading />}>
      <LoginForm />
    </RedirectIfAuthenticated>
  );
}
