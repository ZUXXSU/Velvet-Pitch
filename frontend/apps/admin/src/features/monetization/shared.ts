import type { BillingPeriod } from '@velvet/api-client';

export const periods: { value: BillingPeriod; label: string }[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Half-yearly' },
  { value: 'yearly', label: 'Yearly' },
];

export function periodLabel(p: string): string {
  return periods.find((x) => x.value === p)?.label ?? p;
}

export function parseJsonObject(text: string): { value: Record<string, number | boolean> | null; error: string | null } {
  try {
    const v = JSON.parse(text) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { value: null, error: 'Must be a JSON object' };
    for (const [k, x] of Object.entries(v)) {
      if (typeof x !== 'number' && typeof x !== 'boolean') return { value: null, error: `${k} must be a number or true/false` };
    }
    return { value: v as Record<string, number | boolean>, error: null };
  } catch {
    return { value: null, error: 'Invalid JSON' };
  }
}

export function rupeesInput(paise: number | undefined | null): string {
  return paise == null ? '' : String(paise / 100);
}

export function toPaise(v: string): number | null {
  const n = Number(v.replace(/[,₹\s]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export function saleLive(sale: { endsAt: string } | null | undefined, now = Date.now()): boolean {
  return !!sale && Date.parse(sale.endsAt) > now;
}
