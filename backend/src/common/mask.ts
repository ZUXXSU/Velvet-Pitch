export function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const [local = '', domain = ''] = email.split('@');
  if (!domain) return '***';
  const head = local.slice(0, Math.min(2, Math.max(1, local.length - 1)));
  return `${head}${'*'.repeat(Math.max(3, local.length - head.length))}@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  const last10 = digits.slice(-10);
  if (last10.length < 6) return '******';
  return `+91 ${last10.slice(0, 2)}******${last10.slice(-2)}`;
}

export function maskTarget(channel: 'whatsapp' | 'sms' | 'email', target: string): string {
  return channel === 'email' ? maskEmail(target) : maskPhone(target);
}

export function last4(value: string): string {
  return value.replace(/\s/g, '').slice(-4);
}

export function maskPan(pan: string): string {
  const p = pan.toUpperCase();
  return p.length === 10 ? `${p.slice(0, 5)}****${p.slice(9)}` : '**********';
}

export function scrubPii(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '***@***')
    .replace(/\+?\d[\d\s-]{8,}\d/g, (m) => `${m.replace(/\D/g, '').slice(0, 2)}******`);
}
