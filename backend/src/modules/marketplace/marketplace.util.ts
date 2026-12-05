import { CREDIT_COST_MAX, CREDIT_COST_MIN, CREDIT_COST_TIERS, IST_OFFSET_MS } from './marketplace.constants.js';

export function toIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function toDateOnly(value: Date | null | undefined): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

export function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function paise(value: bigint | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  return typeof value === 'bigint' ? Number(value) : value;
}

export function istNow(now: Date = new Date()): Date {
  return new Date(now.getTime() + IST_OFFSET_MS);
}

export function istToday(now: Date = new Date()): Date {
  const ist = istNow(now);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

export function istMonthStart(now: Date = new Date()): Date {
  const ist = istNow(now);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1));
}

export function istNextMonthStart(now: Date = new Date()): Date {
  const ist = istNow(now);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + 1, 1));
}

export function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

export function istMonthKey(now: Date = new Date()): string {
  return monthKey(istMonthStart(now));
}

export function creditCostFor(input: {
  type: 'paid' | 'barter';
  budgetPaise?: number | bigint | null;
  productValuePaise?: number | bigint | null;
  slots: number;
}): number {
  const total = Number((input.type === 'paid' ? input.budgetPaise : input.productValuePaise) ?? input.budgetPaise ?? 0);
  const perSlot = input.slots > 0 ? Math.floor(total / input.slots) : total;
  for (const tier of CREDIT_COST_TIERS) {
    if (perSlot < tier.maxPerSlotPaise) return tier.cost;
  }
  return CREDIT_COST_MAX;
}

export function clampCreditCost(cost: number): number {
  return Math.min(CREDIT_COST_MAX, Math.max(CREDIT_COST_MIN, Math.round(cost)));
}

export function uniqueStrings(values: readonly string[] | null | undefined): string[] {
  return [...new Set((values ?? []).map((v) => v.trim()).filter(Boolean))];
}

export function isPrismaUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';
}

export function parseSort<T extends string>(
  sort: string | undefined,
  allowed: readonly T[],
  fallback: { field: T; dir: 'asc' | 'desc' },
): { field: T; dir: 'asc' | 'desc' } {
  if (!sort) return fallback;
  const dir = sort.startsWith('-') ? 'desc' : 'asc';
  const field = sort.replace(/^-/, '') as T;
  return allowed.includes(field) ? { field, dir } : fallback;
}
