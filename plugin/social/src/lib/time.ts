export const SEC = 1000;
export const MIN = 60 * SEC;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export interface ClockState {
  anchorVirtual: number;
  anchorReal: number;
  scale: number;
}

export class Clock {
  anchorVirtual: number;
  anchorReal: number;
  scale: number;

  constructor(state: ClockState) {
    this.anchorVirtual = state.anchorVirtual;
    this.anchorReal = state.anchorReal;
    this.scale = state.scale;
  }

  now(): number {
    return Math.floor(this.anchorVirtual + (Date.now() - this.anchorReal) * this.scale);
  }

  advance(ms: number): number {
    const n = this.now();
    this.anchorVirtual = n + ms;
    this.anchorReal = Date.now();
    return this.now();
  }

  set(ms: number): number {
    this.anchorVirtual = ms;
    this.anchorReal = Date.now();
    return this.now();
  }

  setScale(scale: number): number {
    const n = this.now();
    this.anchorVirtual = n;
    this.anchorReal = Date.now();
    this.scale = Math.max(0, scale);
    return this.now();
  }

  load(state: ClockState): void {
    this.anchorVirtual = state.anchorVirtual;
    this.anchorReal = state.anchorReal;
    this.scale = state.scale;
  }

  toJSON(): ClockState {
    return { anchorVirtual: this.anchorVirtual, anchorReal: this.anchorReal, scale: this.scale };
  }
}

export function parseDuration(input: string | number): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  const s = input.trim();
  if (/^-?\d+$/.test(s)) return Number(s);
  const re = /(-?\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w)/gi;
  let total = 0;
  let matched = '';
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    matched += m[0];
    const n = Number(m[1]);
    const unit = (m[2] ?? '').toLowerCase();
    const mult = unit === 'ms' ? 1 : unit === 's' ? SEC : unit === 'm' ? MIN : unit === 'h' ? HOUR : unit === 'd' ? DAY : 7 * DAY;
    total += n * mult;
  }
  if (!matched || matched.replace(/\s/g, '').length !== s.replace(/\s/g, '').length) return null;
  return total;
}

export function graphTime(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, '+0000');
}

export function rfc3339(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

const ptFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function ptParts(ms: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of ptFormatter.formatToParts(new Date(ms))) if (p.type !== 'literal') out[p.type] = Number(p.value);
  return out;
}

export function ptDate(ms: number): string {
  const p = ptParts(ms);
  return `${p['year']}-${String(p['month']).padStart(2, '0')}-${String(p['day']).padStart(2, '0')}`;
}

export function nextPtMidnight(ms: number): number {
  const p = ptParts(ms);
  const elapsed = ((p['hour'] ?? 0) * 3600 + (p['minute'] ?? 0) * 60 + (p['second'] ?? 0)) * 1000 + (ms % 1000);
  let candidate = ms - elapsed + DAY;
  const day = ptDate(ms);
  for (let i = 0; i < 4 && ptDate(candidate) === day; i++) candidate += HOUR;
  for (let i = 0; i < 4 && ptDate(candidate - HOUR) !== day; i++) candidate -= HOUR;
  return candidate;
}

export function parseDateParam(s: string | undefined): number | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) ? t : null;
}

export function fbExpiryText(ms: number): string {
  const d = new Date(ms);
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days[d.getUTCDay()]}, ${pad(d.getUTCDate())}-${months[d.getUTCMonth()]}-${String(d.getUTCFullYear()).slice(2)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}
