'use client';

import { isPasskeySupported, qk, useMfaPasskeyLogin } from '@velvet/api-client';
import { Banner, PillButton } from '@velvet/ui';
import { pendingMfa, safeNext, useAuth } from '@velvet/web-auth';
import { useQueryClient } from '@tanstack/react-query';
import { Fingerprint } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { OtpInput } from '@/components/otp-input';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

export default function MfaPage() {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get('next');
  const auth = useAuth();
  const qc = useQueryClient();
  const passkeyLogin = useMfaPasskeyLogin();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [passkey, setPasskey] = useState(false);

  useEffect(() => {
    setToken(pendingMfa.get()?.mfaToken ?? null);
    setPasskey(isPasskeySupported());
    setChecked(true);
  }, []);

  useEffect(() => {
    if (auth.status === 'authenticated') router.replace(safeNext(next, routes.overview));
  }, [auth.status, next, router]);

  const verify = async (value: string) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await auth.verifyMfa(value);
      router.replace(safeNext(next, routes.overview));
    } catch (e) {
      setCode('');
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const withPasskey = () => {
    if (!token) return;
    setError(null);
    passkeyLogin.mutate(
      { mfaToken: token },
      {
        onSuccess: (r) => {
          if (r.user.kind !== 'admin') {
            setError('This account cannot sign in to the admin console.');
            return;
          }
          pendingMfa.set(null);
          qc.setQueryData(qk.me, r.user);
          router.replace(safeNext(next, routes.overview));
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };

  if (checked && !token) {
    return (
      <div className="space-y-4">
        <h1 className="text-h1 text-on-surface">Verification expired</h1>
        <Banner tone="warning">Your sign-in session expired. Please sign in again.</Banner>
        <Link href={routes.login} className="block text-center text-label text-accent-text hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-h1 text-on-surface">
        Two-step <span className="italic text-accent-text">verification</span>
      </h1>
      <p className="mt-1.5 text-body text-on-surface-variant">Enter the 6-digit code from your authenticator app, or use your passkey.</p>
      <div className="mt-6 space-y-5">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <OtpInput value={code} onChange={setCode} onComplete={verify} disabled={busy || passkeyLogin.isPending} error={!!error} />
        <PillButton fullWidth loading={busy} disabled={code.length !== 6} onClick={() => void verify(code)}>
          Verify
        </PillButton>
        {passkey ? (
          <PillButton
            variant="secondary"
            fullWidth
            trailingIcon={<Fingerprint />}
            loading={passkeyLogin.isPending}
            disabled={busy}
            onClick={withPasskey}
          >
            Use passkey
          </PillButton>
        ) : null}
        <Link href={routes.login} className="block text-center text-label text-on-surface-variant hover:text-on-surface">
          Use a different account
        </Link>
      </div>
    </div>
  );
}
