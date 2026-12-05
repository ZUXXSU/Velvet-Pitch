import { applyBps } from '@velvet/shared/money';

const IST_OFFSET_MS = 330 * 60 * 1000;

export function istParts(at: Date): { year: number; month: number; day: number } {
  const d = new Date(at.getTime() + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function financialYear(at: Date = new Date()): string {
  const { year, month } = istParts(at);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export function shortFy(fy: string): string {
  const [a, b] = fy.split('-');
  return `${(a ?? '').slice(-2)}-${b ?? ''}`;
}

export function fyQuarter(at: Date = new Date()): number {
  const { month } = istParts(at);
  return month >= 4 ? Math.floor((month - 4) / 3) + 1 : 4;
}

export function startOfIstMonth(at: Date = new Date()): Date {
  const { year, month } = istParts(at);
  return new Date(Date.UTC(year, month - 1, 1) - IST_OFFSET_MS);
}

export function fyBounds(fy: string): { start: Date; end: Date } {
  const startYear = Number(fy.slice(0, 4));
  return {
    start: new Date(Date.UTC(startYear, 3, 1) - IST_OFFSET_MS),
    end: new Date(Date.UTC(startYear + 1, 3, 1) - IST_OFFSET_MS),
  };
}

export function addDays(at: Date, days: number): Date {
  return new Date(at.getTime() + days * 86_400_000);
}

export function payoutExpectedAt(liveAt: Date, cycleDays: number): Date {
  return addDays(liveAt, Math.min(30, Math.max(15, Math.round(cycleDays))));
}

export interface GstSplit {
  cgstPaise: bigint;
  sgstPaise: bigint;
  igstPaise: bigint;
  gstPaise: bigint;
  intraState: boolean;
}

export function gstSplit(taxablePaise: bigint, rateBps: number, supplierState: string, placeOfSupply?: string | null): GstSplit {
  const gstPaise = applyBps(taxablePaise, rateBps);
  const intraState = !!placeOfSupply && placeOfSupply === supplierState;
  if (!intraState) return { cgstPaise: 0n, sgstPaise: 0n, igstPaise: gstPaise, gstPaise, intraState };
  const cgstPaise = gstPaise / 2n;
  return { cgstPaise, sgstPaise: gstPaise - cgstPaise, igstPaise: 0n, gstPaise, intraState };
}

export function splitInclusive(totalPaise: bigint, rateBps: number): { taxablePaise: bigint; gstPaise: bigint } {
  const denom = 10_000n + BigInt(rateBps);
  const numerator = totalPaise * 10_000n;
  let taxablePaise = numerator / denom;
  if ((numerator % denom) * 2n >= denom) taxablePaise += 1n;
  return { taxablePaise, gstPaise: totalPaise - taxablePaise };
}

export function stateFromGstin(gstin?: string | null): string | undefined {
  if (!gstin || gstin.length < 2) return undefined;
  const code = gstin.slice(0, 2);
  return /^\d{2}$/.test(code) ? code : undefined;
}

export const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_REGEX = /^[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z]$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function isValidGstin(gstin: string): boolean {
  const g = gstin.toUpperCase();
  if (!GSTIN_REGEX.test(g)) return false;
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = chars.indexOf(g[i]!);
    const p = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  const check = chars[(36 - (sum % 36)) % 36];
  return check === g[14];
}

export function maskPan(pan: string): string {
  return `${pan.slice(0, 5)}****${pan.slice(-1)}`;
}

export interface AgencyFeeRule {
  mode: 'percent' | 'flat';
  bps?: number | null;
  flatPaise?: bigint | null;
  minProductValuePaise?: bigint | null;
  minPaise?: bigint | null;
  maxPaise?: bigint | null;
  enabled?: boolean;
}

export function clampPaise(value: bigint, minPaise?: bigint | null, maxPaise?: bigint | null): bigint {
  let v = value;
  if (minPaise != null && v < minPaise) v = minPaise;
  if (maxPaise != null && v > maxPaise) v = maxPaise;
  return v;
}

export function agencyFee(
  campaignType: 'paid' | 'barter',
  rule: AgencyFeeRule,
  input: { campaignValuePaise: bigint; productValuePaise?: bigint | null; creators: number; fallbackBps?: number },
): bigint {
  if (rule.enabled === false) return 0n;
  return clampPaise(rawAgencyFee(campaignType, rule, input), rule.minPaise, rule.maxPaise);
}

function rawAgencyFee(
  campaignType: 'paid' | 'barter',
  rule: AgencyFeeRule,
  input: { campaignValuePaise: bigint; productValuePaise?: bigint | null; creators: number; fallbackBps?: number },
): bigint {
  if (campaignType === 'paid') {
    return applyBps(input.campaignValuePaise, rule.bps ?? input.fallbackBps ?? 1300);
  }
  const perCreatorProduct = input.productValuePaise ?? 0n;
  const totalProduct = perCreatorProduct * BigInt(Math.max(1, input.creators));
  if (rule.mode === 'flat' && rule.flatPaise != null) {
    const min = rule.minProductValuePaise ?? 0n;
    if (perCreatorProduct >= min) return rule.flatPaise * BigInt(Math.max(1, input.creators));
    return applyBps(totalProduct, input.fallbackBps ?? 1000);
  }
  return applyBps(totalProduct, rule.bps ?? input.fallbackBps ?? 1000);
}

export interface TdsRule {
  section: string;
  rateBps: number;
  inoperativeRateBps: number;
  thresholdPaise: bigint;
}

export type PanState = 'operative' | 'inoperative' | 'missing';

export function computeTds(
  basePaise: bigint,
  rule: TdsRule,
  panState: PanState,
  fyToDate: { basePaise: bigint; tdsPaise: bigint },
): { rateBps: number; tdsPaise: bigint } {
  if (basePaise <= 0n) return { rateBps: 0, tdsPaise: 0n };
  const rateBps = panState === 'operative' ? rule.rateBps : rule.inoperativeRateBps;
  const aggregate = fyToDate.basePaise + basePaise;
  if (aggregate <= rule.thresholdPaise) return { rateBps, tdsPaise: 0n };
  let due = applyBps(aggregate, rateBps) - fyToDate.tdsPaise;
  if (due < 0n) due = 0n;
  if (due > basePaise) due = basePaise;
  return { rateBps, tdsPaise: due };
}

export interface PayoutBreakdown {
  grossPaise: bigint;
  commissionBps: number;
  commissionPaise: bigint;
  tdsBps: number;
  tdsPaise: bigint;
  netPaise: bigint;
}

export function payoutBreakdown(
  grossPaise: bigint,
  commissionBps: number,
  tds: TdsRule,
  panState: PanState,
  fyToDate: { basePaise: bigint; tdsPaise: bigint },
  commissionLimits?: { minPaise?: bigint | null; maxPaise?: bigint | null },
): PayoutBreakdown {
  const commissionPaise = clampPaise(clampPaise(applyBps(grossPaise, commissionBps), commissionLimits?.minPaise, commissionLimits?.maxPaise), 0n, grossPaise);
  const base = grossPaise - commissionPaise;
  const t = computeTds(base, tds, panState, fyToDate);
  return { grossPaise, commissionBps, commissionPaise, tdsBps: t.rateBps, tdsPaise: t.tdsPaise, netPaise: base - t.tdsPaise };
}

export function discrepancyAmounts(creatorRatePaise: bigint, declaredRatePaise: bigint): { diffPaise: bigint; creatorAdjustmentPaise: bigint; penaltyPaise: bigint } {
  const diffPaise = declaredRatePaise - creatorRatePaise;
  if (diffPaise <= 0n) throw new RangeError('declaredRatePaise must exceed creatorRatePaise');
  return { diffPaise, creatorAdjustmentPaise: diffPaise, penaltyPaise: diffPaise * 2n };
}

export function transferMode(netPaise: bigint): 'IMPS' | 'NEFT' {
  return netPaise <= 50_000_000n ? 'IMPS' : 'NEFT';
}

export function bigintReplacer(_k: string, v: unknown): unknown {
  return typeof v === 'bigint' ? v.toString() : v;
}

export function toJson(value: unknown): never {
  return JSON.parse(JSON.stringify(value ?? {}, bigintReplacer)) as never;
}

export function num(v: bigint | null | undefined): number {
  return v === null || v === undefined ? 0 : Number(v);
}
