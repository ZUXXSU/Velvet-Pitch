const OTP_RE = /(?<![\d])(\d{4,8})(?![\d])/;

export function extractOtp(text: string | undefined | null): string | undefined {
  if (!text) return undefined;
  const m = OTP_RE.exec(text);
  return m?.[1];
}

export function toE164(input: string | undefined | null, defaultCountry = '91'): string {
  if (!input) return '';
  const s = String(input).trim();
  if (s.includes('@')) return s.toLowerCase();
  const digits = s.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+${defaultCountry}${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+${defaultCountry}${digits.slice(1)}`;
  return `+${digits}`;
}

export function toMsisdn(input: string): string {
  return toE164(input).replace(/^\+/, '');
}

export function maskTail(value: string, keep = 4): string {
  if (value.length <= keep) return value;
  return `${'X'.repeat(value.length - keep)}${value.slice(-keep)}`;
}

export function renderTemplate(tpl: string, vars: Record<string, unknown>): string {
  return tpl
    .replace(/##(\w+)##/g, (_, k: string) => String(vars[k] ?? vars[k.toLowerCase()] ?? vars[k.toUpperCase()] ?? ''))
    .replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ''))
    .replace(/\{#var#\}/gi, () => '');
}

export function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export function asString(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return undefined;
}

export function firstHeader(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function bearer(v: string | string[] | undefined): string | undefined {
  const h = firstHeader(v);
  if (!h) return undefined;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m?.[1]?.trim();
}
