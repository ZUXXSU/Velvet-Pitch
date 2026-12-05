import type { BillingPeriod, Plan, PlanPrice } from '@velvet/api-client';

export const periods: { value: BillingPeriod; label: string; months: number }[] = [
  { value: 'monthly', label: 'Monthly', months: 1 },
  { value: 'quarterly', label: 'Quarterly', months: 3 },
  { value: 'half_yearly', label: 'Half-yearly', months: 6 },
  { value: 'yearly', label: 'Yearly', months: 12 },
];

export function monthsOf(p: BillingPeriod): number {
  return periods.find((x) => x.value === p)?.months ?? 1;
}

export function priceFor(plan: Plan, period: BillingPeriod): PlanPrice | undefined {
  return plan.prices.find((p) => p.period === period);
}

export function perMonthPaise(price: PlanPrice): number {
  return Math.round(price.pricePaise / monthsOf(price.period));
}

export function bestPeriod(plans: Plan[]): BillingPeriod {
  let best: BillingPeriod = 'yearly';
  let max = -1;
  for (const p of plans) for (const pr of p.prices) if (pr.discountPct > max) {
    max = pr.discountPct;
    best = pr.period;
  }
  return best;
}

export function remaining(endsAt: string, now = Date.now()): { d: number; h: number; m: number; s: number; done: boolean } {
  const ms = Math.max(0, new Date(endsAt).getTime() - now);
  const s = Math.floor(ms / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60, done: ms === 0 };
}

export function estimateReach(input: { days: number; slots: number; category?: string; city?: string; bidMultiplier?: number }): { low: number; high: number } {
  const base = 1800 * (input.category ? 0.6 : 1) * (input.city ? 0.45 : 1) * (input.bidMultiplier ?? 1);
  const daily = base / Math.max(1, input.slots / 3);
  const mid = Math.round(daily * input.days);
  return { low: Math.round(mid * 0.7), high: Math.round(mid * 1.3) };
}

export function entitlementLabel(key: string): string {
  const map: Record<string, string> = {
    monthlyCredits: 'Monthly credits',
    boostsIncludedPerMonth: 'Boosts / month',
    analyticsDepthDays: 'Analytics history (days)',
    savedSearches: 'Saved searches',
    prioritySupport: 'Priority support',
    verifiedFastTrack: 'Verified fast-track',
    teamSeats: 'Team seats',
    pageCount: 'Brand pages',
    branchPages: 'Branch pages',
    aiBriefWriter: 'AI brief writer',
    exportCsv: 'CSV exports',
    exportPdf: 'PDF exports',
    competitorInsights: 'Competitor insights',
    profileThemes: 'Profile themes',
    adFree: 'Ad-free',
    pushBlastsPerMonth: 'Push blasts / month',
    carouselSlotsPerMonth: 'Carousel slots / month',
  };
  return map[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}

export function entitlementValue(v: number | boolean | undefined): string {
  if (v === undefined || v === false || v === 0) return '—';
  if (v === true) return '✓';
  if (v === -1) return 'Unlimited';
  return String(v);
}
