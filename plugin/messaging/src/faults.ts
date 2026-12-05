import type { PluginContext, ScenarioDef } from '@velvet-plugin/shared';

export const MESSAGING_SCENARIOS: ScenarioDef[] = [
  { id: 'wa_not_on_whatsapp', description: 'Recipient is not on WhatsApp (Gupshup 1002 / Meta 131026 / MSG91 failure)', params: { mode: 'sync (default) rejects the send call, dlr accepts then fails via DLR' } },
  { id: 'dlt_template_mismatch', description: 'SMS rejected because the content does not match the DLT template' },
  { id: 'drop_dlr', description: 'Message is accepted but no delivery receipt is ever produced' },
  { id: 'delay_delivery', description: 'Delivery receipt is delayed', params: { ms: 'delay in milliseconds' } },
  { id: 'delivery_failed', description: 'Accepted, then fails at the operator with a DLR failure' },
  { id: 'otp_expired', description: 'MSG91 verify reports the OTP as expired' },
  { id: 'email_bounce', description: 'Resend accepts the email but Mailpit forwarding is skipped and the message is marked failed' },
];

export type Fault = 'auth' | 'rate' | 'unavailable' | null;

export const MAGIC_SUFFIX = {
  notOnWhatsApp: '1002',
  dltReject: '0418',
  rateLimited: '0429',
  dropDlr: '0000',
  deliveryFailed: '0500',
} as const;

export function hasSuffix(phone: string | undefined, suffix: string): boolean {
  return !!phone && phone.replace(/\D/g, '').endsWith(suffix);
}

export async function gate(ctx: PluginContext, opts: { targets: (string | undefined)[]; credentialOk: boolean }): Promise<Fault> {
  const targets = opts.targets.filter((t): t is string => !!t);
  await ctx.scenarios.applyLatency(...targets, undefined);
  if (!opts.credentialOk || ctx.scenarios.take('auth_invalid', ...targets, undefined)) return 'auth';
  if (ctx.scenarios.take('unavailable', ...targets, undefined)) return 'unavailable';
  if (ctx.scenarios.take('rate_limited', ...targets, undefined) || targets.some((t) => hasSuffix(t, MAGIC_SUFFIX.rateLimited))) return 'rate';
  return null;
}

export function notOnWhatsApp(ctx: PluginContext, phone: string): { hit: boolean; mode: 'sync' | 'dlr' } {
  const s = ctx.scenarios.take('wa_not_on_whatsapp', phone, undefined);
  if (s) return { hit: true, mode: s.params.mode === 'dlr' ? 'dlr' : 'sync' };
  return { hit: hasSuffix(phone, MAGIC_SUFFIX.notOnWhatsApp), mode: 'sync' };
}

export function dltRejected(ctx: PluginContext, phone: string, templateId: string | undefined, allowList: string[]): boolean {
  if (ctx.scenarios.take('dlt_template_mismatch', phone, undefined)) return true;
  if (hasSuffix(phone, MAGIC_SUFFIX.dltReject)) return true;
  if (ctx.strict && allowList.length > 0 && (!templateId || !allowList.includes(templateId))) return true;
  return false;
}
