const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const TRACK_DAYS = 30;
export const CLOSING_DAYS = 31;

export interface CadenceInput {

  anchor: Date;
  now: Date;

  jitter?: number;
}

export function nextPollAt({ anchor, now, jitter = 0.5 }: CadenceInput): Date | null {
  const age = now.getTime() - anchor.getTime();
  const closing30 = anchor.getTime() + TRACK_DAYS * DAY;
  const closing31 = anchor.getTime() + CLOSING_DAYS * DAY;

  if (age >= CLOSING_DAYS * DAY) return null;

  let interval: number;
  if (age < 2 * DAY) interval = 2 * HOUR + jitter * HOUR;
  else if (age < 7 * DAY) interval = 6 * HOUR;
  else if (age < 14 * DAY) interval = 12 * HOUR;
  else interval = 24 * HOUR;

  let next = now.getTime() + interval;

  if (now.getTime() < closing30 && next > closing30) next = closing30;
  else if (now.getTime() >= closing30 && next > closing31) next = closing31;
  return new Date(next);
}

export function jitterFor(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000;
}

export function trackUntil(anchor: Date): Date {
  return new Date(anchor.getTime() + CLOSING_DAYS * DAY + HOUR);
}
