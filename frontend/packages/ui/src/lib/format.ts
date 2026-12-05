const inrGrouping = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inrGroupingDecimals = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatInr(rupees: number | null | undefined, opts: { decimals?: boolean } = {}): string {
  const v = typeof rupees === 'number' && Number.isFinite(rupees) ? rupees : 0;
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  return `${sign}₹${opts.decimals ? inrGroupingDecimals.format(abs) : inrGrouping.format(Math.round(abs))}`;
}

export function formatPaise(paise: number | null | undefined, opts: { decimals?: boolean } = {}): string {
  const v = typeof paise === 'number' && Number.isFinite(paise) ? paise : 0;
  const showDecimals = opts.decimals ?? v % 100 !== 0;
  return formatInr(v / 100, { decimals: showDecimals });
}

export function formatCount(n: number | null | undefined): string {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0;
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  const trim = (x: number) => x.toFixed(1).replace(/\.0$/, '');
  if (abs >= 1e7) return `${sign}${trim(abs / 1e7)}Cr`;
  if (abs >= 1e5) return `${sign}${trim(abs / 1e5)}L`;
  if (abs >= 1e3) return `${sign}${trim(abs / 1e3)}K`;
  return `${sign}${Math.round(abs)}`;
}

export function formatPercent(n: number | null | undefined, digits = 1): string {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0;
  return `${v.toFixed(digits).replace(/\.0+$/, '')}%`;
}

export function rupeesToPaise(input: string | number): number | null {
  const s = typeof input === 'number' ? String(input) : input.replace(/[₹,\s]/g, '');
  if (s === '' || !/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export function paiseToRupees(paise: number | null | undefined): number {
  return typeof paise === 'number' ? paise / 100 : 0;
}

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const dateShortFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

function toDate(v: string | Date | null | undefined): Date | null {
  if (!v) return null;
  const d = typeof v === 'string' ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00+05:30` : v) : v;
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(v: string | Date | null | undefined, opts: { short?: boolean } = {}): string {
  const d = toDate(v);
  if (!d) return '—';
  return (opts.short ? dateShortFmt : dateFmt).format(d);
}

export function formatDateTime(v: string | Date | null | undefined): string {
  const d = toDate(v);
  return d ? dateTimeFmt.format(d) : '—';
}

export function formatRelative(v: string | Date | null | undefined, now: Date = new Date()): string {
  const d = toDate(v);
  if (!d) return '—';
  const diff = Math.round((now.getTime() - d.getTime()) / 1000);
  if (diff < 0) {
    const ahead = -diff;
    if (ahead < 3600) return `in ${Math.max(1, Math.round(ahead / 60))}m`;
    if (ahead < 86400) return `in ${Math.round(ahead / 3600)}h`;
    if (ahead < 86400 * 30) return `in ${Math.round(ahead / 86400)}d`;
    return dateShortFmt.format(d);
  }
  if (diff < 45) return 'just now';
  if (diff < 3600) return `${Math.max(1, Math.round(diff / 60))}m`;
  if (diff < 86400) return `${Math.round(diff / 3600)}h`;
  if (diff < 86400 * 7) return `${Math.round(diff / 86400)}d`;
  return dateShortFmt.format(d);
}

export function daysUntil(v: string | Date | null | undefined, now: Date = new Date()): number | null {
  const d = toDate(v);
  if (!d) return null;
  return Math.ceil((d.getTime() - now.getTime()) / 86400000);
}

export function todayIst(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase() || '?';
}

export function titleCase(s: string | null | undefined): string {
  if (!s) return '';
  return s
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
