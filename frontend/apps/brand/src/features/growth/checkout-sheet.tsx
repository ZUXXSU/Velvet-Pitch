'use client';

import { isApiError, useBuy, useSubscribe, useValidateCoupon, type BillingPeriod, type StoreItem } from '@velvet/api-client';
import { Banner, DrawCheck, PillButton, PillInput, Sheet, SparkleBurst, formatPaise } from '@velvet/ui';
import { TicketPercent } from 'lucide-react';
import { useState } from 'react';

export type CheckoutTarget =
  | { kind: 'item'; item: StoreItem; title: string; pricePaise: number }
  | { kind: 'plan'; planKey: string; period: BillingPeriod; title: string; pricePaise: number; change?: boolean; trialDays?: number };

export function checkoutError(e: unknown): string | null {
  if (!e) return null;
  if (isApiError(e)) {
    if (e.code === 'PAYMENT_CANCELLED') return null;
    if (e.code === 'CONTACT_SALES') return 'This plan is set up with our team. We will reach out to you.';
    if (e.code === 'USE_STORE_BILLING') return 'Please buy this in the mobile app store.';
    return e.message;
  }
  return 'Payment failed. Please try again.';
}

export function CheckoutSheet({ target, onOpenChange }: { target: CheckoutTarget | null; onOpenChange: (o: boolean) => void }) {
  const buy = useBuy();
  const subscribe = useSubscribe();
  const validate = useValidateCoupon();
  const [coupon, setCoupon] = useState('');
  const [applied, setApplied] = useState<{ code: string; discountPaise: number } | null>(null);
  const [done, setDone] = useState(false);
  const busy = buy.isPending || subscribe.isPending;
  const error = checkoutError(buy.error ?? subscribe.error);
  const item: StoreItem | null = target ? (target.kind === 'item' ? target.item : { type: 'subscription', id: target.planKey, period: target.period }) : null;
  const total = target ? Math.max(0, target.pricePaise - (applied?.discountPaise ?? 0)) : 0;

  const reset = () => {
    setCoupon('');
    setApplied(null);
    setDone(false);
    buy.reset();
    subscribe.reset();
    validate.reset();
  };

  const pay = () => {
    if (!target) return;
    const onSuccess = () => setDone(true);
    if (target.kind === 'item') buy.mutate({ item: target.item, couponCode: applied?.code, description: target.title }, { onSuccess });
    else subscribe.mutate({ planKey: target.planKey, period: target.period, couponCode: applied?.code, change: target.change }, { onSuccess });
  };

  return (
    <Sheet
      open={!!target}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
      title={done ? 'You are all set ✦' : (target?.title ?? '')}
      description={done ? undefined : 'Prices include 18% GST. A tax invoice is emailed after payment.'}
      footer={
        done ? (
          <PillButton fullWidth onClick={() => onOpenChange(false)}>
            Done
          </PillButton>
        ) : (
          <PillButton fullWidth loading={busy} onClick={pay}>
            {target?.kind === 'plan' && target.trialDays && !target.change ? `Start ${target.trialDays}-day free trial` : `Pay ${formatPaise(total)}`}
          </PillButton>
        )
      }
    >
      {done ? (
        <div role="status" className="relative flex flex-col items-center gap-3 py-8 text-center">
          <SparkleBurst trigger={1} />
          <span className="pop-in flex size-20 items-center justify-center rounded-full bg-gradient-primary text-on-primary shadow-[var(--shadow-soft)]">
            <DrawCheck size={40} />
          </span>
          <p className="text-body text-on-surface-variant">Payment confirmed. Your perks are live.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <div className="space-y-2 rounded-card bg-surface-muted/60 p-4 text-body">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Price</span>
              <span className="tabular text-on-surface">{formatPaise(target?.pricePaise ?? 0)}</span>
            </div>
            {applied ? (
              <div className="fade-up flex justify-between text-success">
                <span>Coupon {applied.code}</span>
                <span className="tabular">−{formatPaise(applied.discountPaise)}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-outline pt-2 font-semibold">
              <span className="text-on-surface">Total</span>
              <span className="tabular text-on-surface">{formatPaise(total)}</span>
            </div>
          </div>
          <PillInput
            label="Coupon"
            placeholder="VELVET20"
            leadingIcon={<TicketPercent />}
            value={coupon}
            error={validate.data && !validate.data.valid ? (validate.data.reason ?? 'This coupon cannot be used here') : null}
            onChange={(e) => setCoupon(e.target.value.toUpperCase())}
            trailing={
              <PillButton
                size="sm"
                variant="secondary"
                trailingIcon={null}
                disabled={!coupon.trim() || !item}
                loading={validate.isPending}
                onClick={() =>
                  item &&
                  validate.mutate(
                    { code: coupon.trim(), item },
                    { onSuccess: (r) => setApplied(r.valid ? { code: coupon.trim(), discountPaise: r.discountPaise } : null) },
                  )
                }
              >
                Apply
              </PillButton>
            }
          />
        </div>
      )}
    </Sheet>
  );
}
