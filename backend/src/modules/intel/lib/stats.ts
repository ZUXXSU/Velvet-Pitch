export const MAD_SCALE = 1.4826;

export function clamp(value: number, min = 0, max = 100): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function finite(values: ReadonlyArray<number | null | undefined>): number[] {
  return values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
}

export function quantile(values: ReadonlyArray<number>, q: number): number | null {
  const xs = finite(values).sort((a, b) => a - b);
  if (xs.length === 0) return null;
  if (xs.length === 1) return xs[0] ?? null;
  const pos = (xs.length - 1) * Math.min(1, Math.max(0, q));
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = xs[lo] ?? 0;
  const b = xs[hi] ?? a;
  return a + (b - a) * (pos - lo);
}

export function median(values: ReadonlyArray<number>): number | null {
  return quantile(values, 0.5);
}

export function mean(values: ReadonlyArray<number>): number | null {
  const xs = finite(values);
  if (xs.length === 0) return null;
  return xs.reduce((s, v) => s + v, 0) / xs.length;
}

export function mad(values: ReadonlyArray<number>): number | null {
  const m = median(values);
  if (m === null) return null;
  return median(finite(values).map((v) => Math.abs(v - m)));
}

export function robustZ(x: number, peerMedian: number, peerMad: number): number {
  const scale = MAD_SCALE * peerMad;
  const denom = scale > 0 ? scale : Math.max(Math.abs(peerMedian) * 0.1, 1e-9);
  return (x - peerMedian) / denom;
}

export function scoreHigherBetter(z: number): number {
  return clamp(50 + 20 * z);
}

export function scoreTwoSided(z: number): number {
  return clamp(100 - 20 * Math.max(0, Math.abs(z) - 1));
}

export function round(value: number, digits = 0): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

export function sumNullable(values: ReadonlyArray<number | null | undefined>): number | null {
  const xs = finite(values);
  return xs.length === 0 ? null : xs.reduce((s, v) => s + v, 0);
}
