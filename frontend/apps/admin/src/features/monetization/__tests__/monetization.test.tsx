import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { BoostProduct, GemPack, Plan, RevenueReport } from '@velvet/api-client';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BoostRow } from '../boost-inventory';
import { couponValueLabel, validateCoupon } from '../coupons-admin';
import { refundErrorMessage, validateGrant } from '../orders-admin';
import { PackCard, packFormToBody } from '../packs-admin';
import { PlanCard } from '../plans-admin';
import { RevenueKpis } from '../revenue-dashboard';
import { parseJsonObject, periodLabel, saleLive, toPaise } from '../shared';

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const revenue: RevenueReport = {
  mrrPaise: 12_500_000,
  arrPaise: 150_000_000,
  activeSubscriptions: 320,
  trialing: 40,
  churnRatePct: 3.25,
  arpuPaise: 39_000,
  ltvPaise: 1_200_000,
  revenue: { totalPaise: 20_000_000, subscriptionsPaise: 15_000_000, gemsPaise: 5_500_000, refundsPaise: 500_000 },
  gemLiability: { paidOutstanding: 10_000, promoOutstanding: 4_000, valuePaise: 800_000 },
  byPlan: [],
  daily: [],
};

describe('helpers', () => {
  it('parses entitlements JSON', () => {
    expect(parseJsonObject('{"pageCount":3,"adFree":true}').value).toEqual({ pageCount: 3, adFree: true });
    expect(parseJsonObject('[1]').error).toMatch(/object/);
    expect(parseJsonObject('{"a":"x"}').error).toMatch(/number/);
    expect(parseJsonObject('{').error).toBe('Invalid JSON');
  });

  it('formats periods, money and sales', () => {
    expect(periodLabel('half_yearly')).toBe('Half-yearly');
    expect(toPaise('1,499')).toBe(149900);
    expect(toPaise('abc')).toBeNull();
    expect(saleLive({ endsAt: new Date(Date.now() + 60_000).toISOString() })).toBe(true);
    expect(saleLive({ endsAt: '2020-01-01T00:00:00Z' })).toBe(false);
  });

  it('validates coupons and grants', () => {
    expect(Object.keys(validateCoupon({ code: 'x', value: '120', kind: 'percent', appliesTo: [] })).sort()).toEqual(['appliesTo', 'code', 'value']);
    expect(validateCoupon({ code: 'DIWALI20', value: '20', kind: 'percent', appliesTo: ['gem_pack'] })).toEqual({});
    expect(couponValueLabel({ kind: 'flat', value: 5000 })).toBe('₹50 off');
    expect(Object.keys(validateGrant({ subjectId: 'nope', amount: '0', reason: '' })).length).toBe(3);
  });

  it('maps GEMS_SPENT refunds', async () => {
    const { ApiError } = await import('@velvet/api-client');
    expect(refundErrorMessage(new ApiError(409, 'GEMS_SPENT', 'x'))).toMatch(/Force/);
  });

  it('builds pack bodies with an optional sale', () => {
    const b = packFormToBody({ key: 'k', name: 'Starter', gems: '100', bonusPct: '10', price: '99', listPrice: '', audience: 'all', saleLabel: 'Flash', saleEnds: '2030-01-01T10:00' });
    expect(b).toMatchObject({ name: 'Starter', gems: 100, bonusPct: 10, pricePaise: 9900, listPricePaise: 9900 });
    expect(b.sale?.label).toBe('Flash');
  });
});

describe('components', () => {
  it('renders revenue KPI tiles with skeletons first', () => {
    const { rerender } = wrap(<RevenueKpis />);
    expect(screen.getByLabelText('Revenue KPIs').children).toHaveLength(8);
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RevenueKpis r={revenue} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('3.3%')).toBeInTheDocument();
    expect(screen.getByText('MRR')).toBeInTheDocument();
  });

  it('shows plan prices with yearly highlighted', () => {
    const plan: Plan = {
      id: 'p',
      key: 'creator_plus',
      audience: 'creator',
      name: 'Plus',
      rank: 1,
      trialDays: 7,
      entitlements: {},
      prices: [
        { id: '1', period: 'monthly', pricePaise: 19900, listPricePaise: 19900, discountPct: 0 },
        { id: '2', period: 'yearly', pricePaise: 191000, listPricePaise: 238800, discountPct: 20 },
      ],
    };
    const onEdit = vi.fn();
    render(<PlanCard plan={plan} onEdit={onEdit} />);
    expect(screen.getByText('20% off')).toBeInTheDocument();
    expect(screen.getByText('Yearly').parentElement).toHaveClass('bg-accent-soft');
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    expect(onEdit).toHaveBeenCalled();
  });

  it('shows pack bonus ribbon and live sale', () => {
    const pack: GemPack = {
      id: 'g',
      key: 'k',
      name: 'Glam pack',
      gems: 500,
      bonusPct: 20,
      bonusGems: 100,
      pricePaise: 39900,
      listPricePaise: 49900,
      sale: { label: 'Flash sale', endsAt: new Date(Date.now() + 3600_000).toISOString() },
      audience: 'all',
    };
    render(<PackCard pack={pack} onEdit={vi.fn()} />);
    expect(screen.getByText('+20% bonus')).toHaveClass('pop-in');
    expect(screen.getByText(/Flash sale/)).toBeInTheDocument();
  });

  it('saves edited boost inventory', () => {
    const p: BoostProduct = { kind: 'campaign_boost', name: 'Campaign boost', durations: [1, 3, 7], pricing: 'auction', gemsPerDay: 20, minBidGemsPerDay: 10, slotsPerSegment: 3, active: true };
    const onSave = vi.fn();
    render(<BoostRow p={p} onSave={onSave} />);
    const save = screen.getByRole('button', { name: /Save/ });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Gems / day'), { target: { value: '25' } });
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledWith({ gemsPerDay: 25, minBidGemsPerDay: 10, slotsPerSegment: 3, active: true });
  });
});
