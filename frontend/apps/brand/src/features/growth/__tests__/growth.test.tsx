import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { BoostProduct, GemPack, Paywall, Plan } from '@velvet/api-client';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { feedItem } from '@/test-fixtures';
import { FeedCard } from '../../feed/feed-card';
import { boostCost, boostError } from '../boost-builder';
import { checkoutError } from '../checkout-sheet';
import { Countdown } from '../countdown';
import { PackCard, onSale } from '../gem-shop';
import { bestPeriod, entitlementValue, estimateReach, perMonthPaise, remaining } from '../money';
import { PaywallSheet, paywallFromError } from '../paywall-host';
import { PeriodToggle, PlanCard } from '../pricing-view';
import { shareText } from '../referral-view';
import { nextMilestoneDays } from '../rewards-view';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const plan = (over: Partial<Plan> = {}): Plan => ({
  id: 'pl1',
  key: 'creator_plus',
  audience: 'creator',
  name: 'Plus',
  rank: 1,
  trialDays: 7,
  entitlements: { monthlyCredits: 20, boostsIncludedPerMonth: -1, adFree: true, exportCsv: false },
  prices: [
    { id: 'a', period: 'monthly', pricePaise: 29900, listPricePaise: 29900, discountPct: 0 },
    { id: 'b', period: 'yearly', pricePaise: 287000, listPricePaise: 358800, discountPct: 20 },
  ],
  ...over,
});

describe('pricing', () => {
  it('finds the best value period and per-month price', () => {
    expect(bestPeriod([plan()])).toBe('yearly');
    expect(perMonthPaise(plan().prices[1]!)).toBe(23917);
  });

  it('highlights yearly as best value in the toggle', () => {
    const onChange = vi.fn();
    render(<PeriodToggle value="monthly" onChange={onChange} best="yearly" />);
    expect(screen.getByText('Best value')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Yearly/ }));
    expect(onChange).toHaveBeenCalledWith('yearly');
  });

  it('renders a plan card with savings, trial and entitlements', () => {
    const onChoose = vi.fn();
    render(<PlanCard plan={plan()} period="yearly" current={false} highlight onChoose={onChoose} />);
    expect(screen.getByText(/save 20%/)).toBeInTheDocument();
    expect(screen.getByText('7-day free trial')).toBeInTheDocument();
    expect(screen.getByText('Most loved')).toBeInTheDocument();
    expect(screen.getByText('Unlimited')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Choose/ }));
    expect(onChoose).toHaveBeenCalled();
  });

  it('marks the current plan', () => {
    render(<PlanCard plan={plan()} period="monthly" current highlight={false} onChoose={vi.fn()} />);
    expect(screen.getByText('Current plan')).toBeInTheDocument();
  });

  it('formats entitlement values', () => {
    expect(entitlementValue(-1)).toBe('Unlimited');
    expect(entitlementValue(true)).toBe('✓');
    expect(entitlementValue(0)).toBe('—');
  });

  it('maps checkout errors, ignoring a cancelled payment', async () => {
    const { ApiError } = await import('@velvet/api-client');
    expect(checkoutError(new ApiError(0, 'PAYMENT_CANCELLED', 'x'))).toBeNull();
    expect(checkoutError(new ApiError(409, 'CONTACT_SALES', 'x'))).toMatch(/our team/);
  });
});

describe('gem shop', () => {
  const pack = (over: Partial<GemPack> = {}): GemPack => ({
    id: 'g1',
    key: 'g100',
    name: 'Handful',
    gems: 500,
    bonusPct: 20,
    bonusGems: 100,
    pricePaise: 39900,
    listPricePaise: 49900,
    audience: 'all',
    sale: { label: 'Flash sale', endsAt: new Date(Date.now() + 3_600_000).toISOString() },
    ...over,
  });

  it('shows the bonus ribbon, strike price and live flash-sale countdown', () => {
    const onBuy = vi.fn();
    wrap(<PackCard pack={pack()} onBuy={onBuy} />);
    expect(screen.getByText('+20% bonus')).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: 'Sale ends in' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /399/ }));
    expect(onBuy).toHaveBeenCalled();
  });

  it('hides expired sales', () => {
    expect(onSale(pack({ sale: { label: 'x', endsAt: '2020-01-01' } }))).toBe(false);
    expect(remaining('2020-01-01').done).toBe(true);
  });

  it('ticks the countdown', () => {
    vi.useFakeTimers();
    const end = new Date(Date.now() + 65_000).toISOString();
    render(<Countdown endsAt={end} />);
    expect(screen.getByRole('timer')).toHaveTextContent('00:01:05');
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole('timer')).toHaveTextContent('00:01:03');
    vi.useRealTimers();
  });
});

describe('boosts', () => {
  const fixed: BoostProduct = { kind: 'campaign_boost', name: 'Campaign boost', durations: [1, 3, 7], pricing: 'fixed', gemsPerDay: 40, slotsPerSegment: 3, active: true };
  it('prices fixed, auction and push boosts', () => {
    expect(boostCost(fixed, 7)).toBe(280);
    expect(boostCost({ ...fixed, pricing: 'auction', minBidGemsPerDay: 50 }, 3, 30)).toBe(150);
    expect(boostCost({ ...fixed, kind: 'push_blast', gemsPerDay: 200 }, 7)).toBe(200);
  });

  it('narrows reach with tighter audiences', () => {
    const wide = estimateReach({ days: 7, slots: 3 });
    const narrow = estimateReach({ days: 7, slots: 3, category: 'beauty', city: 'Pune' });
    expect(narrow.high).toBeLessThan(wide.high);
    expect(wide.low).toBeLessThan(wide.high);
  });

  it('maps boost errors', async () => {
    const { ApiError } = await import('@velvet/api-client');
    expect(boostError(new ApiError(402, 'INSUFFICIENT_GEMS', 'x'))).toMatch(/Top up/);
  });

  it('labels sponsored feed posts', () => {
    render(<FeedCard item={feedItem({ sponsored: true, boostId: 'b1', urgent: true })} />);
    expect(screen.getByText('Sponsored')).toBeInTheDocument();
    expect(screen.getByText('Urgent')).toBeInTheDocument();
    expect(screen.getByRole('article').className).toContain('ring-gold');
  });
});

describe('paywall and growth', () => {
  const pw: Paywall = {
    feature: 'exportCsv',
    label: 'CSV exports',
    locked: true,
    currentPlan: 'brand_starter',
    requiredPlan: { key: 'brand_growth', name: 'Growth', cheapestPricePaise: 199900, period: 'yearly' },
    plans: [
      { key: 'brand_starter', name: 'Starter', value: false },
      { key: 'brand_growth', name: 'Growth', value: true },
    ],
    cta: 'upgrade',
  };

  it('reads a paywall out of a 402 error', async () => {
    const { ApiError } = await import('@velvet/api-client');
    expect(paywallFromError(new ApiError(402, 'ENTITLEMENT_REQUIRED', 'x', pw as never))?.feature).toBe('exportCsv');
    expect(paywallFromError(new ApiError(403, 'FORBIDDEN', 'x'))).toBeNull();
  });

  it('renders the locked feature sheet with plan comparison', () => {
    render(<PaywallSheet paywall={pw} onClose={vi.fn()} plansHref="/plans/" />);
    expect(screen.getByText('Unlock CSV exports')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Plans' }).children).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Upgrade from/ })).toBeInTheDocument();
  });

  it('computes streak milestones and share copy', () => {
    expect(nextMilestoneDays({ current: 4, longest: 4, todayReward: 2, nextMilestone: null })).toBe(7);
    expect(nextMilestoneDays({ current: 4, longest: 4, todayReward: 2, nextMilestone: { days: 7, gems: 30 } })).toBe(7);
    expect(shareText('https://x/r/AB')).toContain('https://x/r/AB');
  });
});
