export function maskEmailView(email?: string | null): string {
  if (!email) return '—';
  const [local = '', domain = ''] = email.split('@');
  if (!domain || local.includes('*')) return email;
  return `${local.slice(0, Math.min(2, Math.max(1, local.length - 1)))}${'*'.repeat(Math.max(3, local.length - 2))}@${domain}`;
}

export function maskPhoneView(phone?: string | null): string {
  if (!phone) return '—';
  if (phone.includes('*')) return phone;
  const d = phone.replace(/\D/g, '').slice(-10);
  return d.length < 6 ? '******' : `+91 ${d.slice(0, 2)}******${d.slice(-2)}`;
}
