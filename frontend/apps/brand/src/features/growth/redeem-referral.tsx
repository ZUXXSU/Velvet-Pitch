'use client';

import { useRedeemReferral } from '@velvet/api-client';
import { GlassCard, PillButton, PillInput, toast } from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { Ticket } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/lib/errors';

const KEY = 'velvet.pendingReferral';

export function savePendingReferral(code: string): void {
  try {
    const c = code.trim().toUpperCase();
    if (c) localStorage.setItem(KEY, c);
    else localStorage.removeItem(KEY);
  } catch {}
}

export function PendingReferral() {
  const { user } = useAuth();
  const redeem = useRedeemReferral();
  const done = useRef(false);
  useEffect(() => {
    if (!user || done.current) return;
    let code: string | null = null;
    try {
      code = localStorage.getItem(KEY);
    } catch {}
    if (!code) return;
    done.current = true;
    redeem.mutate(code, {
      onSuccess: () => toast.success('Referral applied 🎁', { description: 'Your bonus gems are on the way.' }),
      onSettled: () => savePendingReferral(''),
    });
  }, [user, redeem]);
  return null;
}

export function RedeemReferral() {
  const [code, setCode] = useState('');
  const redeem = useRedeemReferral();
  const valid = code.trim().length >= 4;
  const submit = () => {
    if (!valid) return;
    redeem.mutate(code.trim().toUpperCase(), {
      onSuccess: () => {
        toast.success('Referral applied 🎁', { description: 'Your bonus gems are on the way.' });
        setCode('');
      },
      onError: (e) => toast.error(errorMessage(e)),
    });
  };
  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-3" aria-label="Redeem a referral code">
      <p className="inline-flex items-center gap-2 text-label font-semibold text-on-surface">
        <Ticket className="size-4 text-accent" /> Got an invite code?
      </p>
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="min-w-0 flex-1">
          <PillInput aria-label="Referral code" placeholder="e.g. VELVET50" maxLength={32} value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <PillButton type="submit" size="md" trailingIcon={null} disabled={!valid} loading={redeem.isPending}>
          Redeem
        </PillButton>
      </form>
    </GlassCard>
  );
}
