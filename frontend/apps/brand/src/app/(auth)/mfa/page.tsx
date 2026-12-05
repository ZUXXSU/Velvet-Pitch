'use client';

import { Banner, EmptyState, PillButton, pillButtonClass } from '@velvet/ui';
import { pendingMfa, safeNext, useAuth } from '@velvet/web-auth';
import { ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageLoading } from '@/components/app-shell';
import { AuthHeading } from '@/features/auth/auth-heading';
import { OtpInput } from '@/features/auth/otp-input';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

export default function MfaPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  const next = useSearchParams().get('next');
  const { verifyMfa } = useAuth();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setToken(pendingMfa.get()?.mfaToken ?? null);
  }, []);

  if (token === undefined) return <PageLoading />;
  if (!token) {
    return (
      <EmptyState
        compact
        image="errorGeneric"
        title="Verification session expired"
        description="Please sign in again to continue."
        action={
          <Link href={routes.login} className={pillButtonClass({ size: 'md' })}>
            Back to sign in
          </Link>
        }
      />
    );
  }

  const submit = async (value: string) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await verifyMfa(value, token);
      if (r.status === 'signed_in') router.replace(safeNext(next, routes.space));
    } catch (e) {
      setError(errorMessage(e));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <AuthHeading title={t('mfaTitle')} subtitle={t('mfaSubtitle')} />
      {error ? (
        <Banner tone="danger" className="mb-5">
          {error}
        </Banner>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(code);
        }}
        className="space-y-6"
      >
        <OtpInput value={code} onChange={setCode} onComplete={(v) => void submit(v)} disabled={busy} error={!!error} label="Authenticator code" />
        <PillButton type="submit" fullWidth loading={busy} disabled={code.length !== 6} trailingIcon={<ShieldCheck />}>
          {t('verify')}
        </PillButton>
      </form>
      <p className="mt-6 text-center text-label text-on-surface-variant">
        <Link href={routes.login} className="hover:underline">
          Use a different account
        </Link>
      </p>
    </div>
  );
}
