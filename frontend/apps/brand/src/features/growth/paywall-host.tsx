'use client';

import type { Paywall } from '@velvet/api-client';
import { PillButton, Sheet, cn, formatPaise } from '@velvet/ui';
import { Crown, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { entitlementValue } from './money';

const EVENT = 'velvet-paywall';

export function showPaywall(p: Paywall): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<Paywall>(EVENT, { detail: p }));
}

export function paywallFromError(e: unknown): Paywall | null {
  const err = e as { status?: number; code?: string; details?: unknown } | null;
  if (!err || err.status !== 402 || err.code !== 'ENTITLEMENT_REQUIRED') return null;
  const d = err.details as Paywall | undefined;
  return d && d.feature ? d : null;
}

export function PaywallSheet({ paywall, onClose, plansHref }: { paywall: Paywall | null; onClose: () => void; plansHref: string }) {
  const router = useRouter();
  return (
    <Sheet
      open={!!paywall}
      onOpenChange={(o) => !o && onClose()}
      title={paywall ? `Unlock ${paywall.label}` : ''}
      description={paywall ? `Available on ${paywall.requiredPlan.name} and above.` : undefined}
      footer={
        paywall ? (
          <PillButton
            fullWidth
            trailingIcon={<Crown />}
            onClick={() => {
              onClose();
              router.push(plansHref);
            }}
          >
            {paywall.cta === 'contact_sales' ? 'Talk to us' : `Upgrade from ${formatPaise(paywall.requiredPlan.cheapestPricePaise)}`}
          </PillButton>
        ) : null
      }
    >
      {paywall ? (
        <div className="space-y-4">
          <span className="pop-in mx-auto flex size-16 items-center justify-center rounded-full bg-gradient-primary text-on-primary shadow-[var(--shadow-soft)]">
            <Lock className="size-7" />
          </span>
          <ul aria-label="Plans" className="stagger-in space-y-2">
            {paywall.plans.map((p) => (
              <li
                key={p.key}
                className={cn(
                  'flex items-center justify-between rounded-card bg-surface-muted/60 px-4 py-3 text-label',
                  p.key === paywall.requiredPlan.key && 'ring-2 ring-gold/70',
                  p.key === paywall.currentPlan && 'opacity-70',
                )}
              >
                <span className="text-on-surface">
                  {p.name}
                  {p.key === paywall.currentPlan ? ' · current' : ''}
                </span>
                <span className="tabular font-semibold text-on-surface">{entitlementValue(p.value)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Sheet>
  );
}

export function PaywallHost({ plansHref }: { plansHref: string }) {
  const [p, setP] = useState<Paywall | null>(null);
  useEffect(() => {
    const on = (e: Event) => setP((e as CustomEvent<Paywall>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return <PaywallSheet paywall={p} onClose={() => setP(null)} plansHref={plansHref} />;
}
