'use client';

import { Banner, EmptyState, PillButton, pillButtonClass, toast } from '@velvet/ui';
import { pendingOtp, safeNext, useAuth, type PendingOtp } from '@velvet/web-auth';
import { RotateCcw, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageLoading } from '@/components/app-shell';
import { AuthHeading } from '@/features/auth/auth-heading';
import { OtpInput } from '@/features/auth/otp-input';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

export default function VerifyOtpPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  const next = useSearchParams().get('next');
  const auth = useAuth();
  const [pending, setPending] = useState<PendingOtp | null | undefined>(undefined);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setPending(pendingOtp.get());
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (pending === undefined) return <PageLoading />;

  if (!pending) {
    return (
      <EmptyState
        compact
        image="errorGeneric"
        title="Your verification session has ended"
        description="Request a new code to continue."
        action={
          <Link href={routes.login} className={pillButtonClass({ size: 'md' })}>
            Back to sign in
          </Link>
        }
      />
    );
  }

  const resendAt = pending.sentAt + pending.resendAfterSec * 1000;
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const expired = now > pending.sentAt + pending.expiresInSec * 1000;

  const verify = async (value: string) => {
    if (value.length !== 6 || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      const r = await auth.verifyOtp(value, pending.otpId);
      if (r.status === 'mfa_required') {
        router.push(next ? `${routes.mfa}?next=${encodeURIComponent(next)}` : routes.mfa);
        return;
      }
      if (r.isNewUser) {
        toast.success(`Welcome to Velvet Pitch, ${r.user.name.split(' ')[0] ?? ''}!`, {
          description: 'Create your first campaign to start receiving applicants.',
        });
        router.replace(routes.space);
      } else {
        router.replace(safeNext(next, routes.space));
      }
    } catch (e) {
      setError(errorMessage(e));
      setCode('');
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError(null);
    try {
      const p = await auth.sendOtp({ channel: pending.channel, identifier: pending.identifier, purpose: pending.purpose });
      setPending(p);
      setCode('');
      toast.success(`New code sent to ${p.maskedTarget}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setResending(false);
    }
  };

  return (
    <div>
      <AuthHeading title={t('verifyTitle')} subtitle={t('verifySubtitle', { target: pending.maskedTarget })} />
      {error ? (
        <Banner tone="danger" className="mb-5">
          {error}
        </Banner>
      ) : expired ? (
        <Banner tone="warning" className="mb-5">
          This code has expired. Request a new one.
        </Banner>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verify(code);
        }}
        className="space-y-6"
      >
        <OtpInput value={code} onChange={setCode} onComplete={(v) => void verify(v)} disabled={verifying} error={!!error} />
        <PillButton type="submit" fullWidth loading={verifying} disabled={code.length !== 6} trailingIcon={<ShieldCheck />}>
          {t('verify')}
        </PillButton>
      </form>
      <div className="mt-5 flex items-center justify-between gap-3 px-1">
        <p className="text-caption text-on-surface-variant">Code sent via {pending.channel === 'whatsapp' ? 'WhatsApp' : pending.channel.toUpperCase()}</p>
        <PillButton size="sm" variant="ghost" disabled={wait > 0 || resending} loading={resending} trailingIcon={<RotateCcw />} onClick={resend}>
          {wait > 0 ? t('resendIn', { seconds: wait }) : t('resend')}
        </PillButton>
      </div>
    </div>
  );
}
