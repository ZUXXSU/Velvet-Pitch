export type Paise = number;

export const PAISE_PER_RUPEE = 100;

export function rupeesToPaise(rupees: number | string): Paise {
  const n = typeof rupees === 'string' ? Number(rupees.replace(/[₹,\s]/g, '')) : rupees;
  if (!Number.isFinite(n)) throw new RangeError(`Invalid rupee amount: ${rupees}`);
  return Math.round(n * PAISE_PER_RUPEE);
}

export function paiseToRupees(paise: Paise | bigint): number {
  return Number(paise) / PAISE_PER_RUPEE;
}

export function toPaiseNumber(value: bigint | number | string | null | undefined): Paise | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === 'bigint' ? Number(value) : Number(value);
  if (!Number.isSafeInteger(n)) throw new RangeError(`Paise value not a safe integer: ${String(value)}`);
  return n;
}

export function groupIndian(intDigits: string): string {
  if (intDigits.length <= 3) return intDigits;
  const last3 = intDigits.slice(-3);
  const rest = intDigits.slice(0, -3);
  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

export interface FormatInrOptions {
  decimals?: 'auto' | 'always' | 'never';
  symbol?: boolean;
  compact?: boolean;
}

export function formatInr(paise: Paise | bigint, opts: FormatInrOptions = {}): string {
  const { decimals = 'auto', symbol = true, compact = false } = opts;
  const p = typeof paise === 'bigint' ? paise : BigInt(Math.round(paise));
  const negative = p < 0n;
  const abs = negative ? -p : p;
  const sym = symbol ? '₹' : '';
  const sign = negative ? '-' : '';

  if (compact) {
    const rupees = Number(abs) / 100;
    const fmt = (v: number, suffix: string) => `${sign}${sym}${trimZeros(v.toFixed(v < 10 ? 2 : 1))}${suffix}`;
    if (rupees >= 1e7) return fmt(rupees / 1e7, 'Cr');
    if (rupees >= 1e5) return fmt(rupees / 1e5, 'L');
    if (rupees >= 1e3) return fmt(rupees / 1e3, 'K');
  }

  const rupeePart = abs / 100n;
  const paisePart = abs % 100n;
  const grouped = groupIndian(rupeePart.toString());
  const showDecimals = decimals === 'always' || (decimals === 'auto' && paisePart !== 0n);
  const dec = showDecimals ? `.${paisePart.toString().padStart(2, '0')}` : '';
  return `${sign}${sym}${grouped}${dec}`;
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

export function applyBps(amountPaise: bigint, bps: number): bigint {
  if (!Number.isInteger(bps)) throw new RangeError('bps must be an integer');
  const product = amountPaise * BigInt(bps);
  const q = product / 10_000n;
  const r = product % 10_000n;
  return r * 2n >= 10_000n ? q + 1n : q;
}

export function gstOn(taxablePaise: bigint, rateBps = 1800): bigint {
  return applyBps(taxablePaise, rateBps);
}

export function computePayout(
  grossPaise: bigint,
  commissionBps: number,
  tdsBps: number,
): { grossPaise: bigint; commissionPaise: bigint; tdsPaise: bigint; netPaise: bigint } {
  const commissionPaise = applyBps(grossPaise, commissionBps);
  const taxable = grossPaise - commissionPaise;
  const tdsPaise = applyBps(taxable, tdsBps);
  return { grossPaise, commissionPaise, tdsPaise, netPaise: taxable - tdsPaise };
}

export function paiseJson(value: bigint | null | undefined): number | null {
  return value === null || value === undefined ? null : toPaiseNumber(value);
}
