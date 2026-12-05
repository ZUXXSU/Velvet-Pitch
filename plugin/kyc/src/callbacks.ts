import { asRecord, asString, deliverWebhook, envInt, envStr, hmacHex, trimSlash, type PluginContext } from '@velvet-plugin/shared';
import type { ProviderKey } from './store.js';

export const callbackConfig = {
  base: envStr('KYC_CALLBACK_BASE') ? trimSlash(envStr('KYC_CALLBACK_BASE')!) : undefined,
  secret: envStr('KYC_WEBHOOK_SECRET'),
  asyncDelayMs: envInt('KYC_ASYNC_DELAY_MS', 3000),
  digilockerAuto: envStr('KYC_DIGILOCKER_AUTO'),
};

export function callbackUrl(provider: ProviderKey): string | undefined {
  const specific = envStr(`KYC_CALLBACK_URL_${provider.toUpperCase()}`);
  if (specific) return specific;
  return callbackConfig.base ? `${callbackConfig.base}/v1/webhooks/kyc/${provider}` : undefined;
}

function withData(body: Record<string, unknown>): Record<string, unknown> {
  const result = asRecord(body.result);
  const bank = asRecord(result.bankTransfer);
  const ref = asString(body.request_id) ?? asString(body.requestId) ?? asString(body.reference_id) ?? asString(body.id);
  const data: Record<string, unknown> = { ...asRecord(body.data) };
  if (ref) {
    data.request_id ??= ref;
    data.reference_id ??= ref;
  }
  data.status ??= asString(body.status);
  data.account_status ??= asString(result.account_status) ?? asString(body.status);
  const name = asString(result.name_at_bank) ?? asString(bank.beneName);
  if (name) data.name_at_bank ??= name;
  return { ...body, data };
}

export function sendCallback(ctx: PluginContext, provider: ProviderKey, event: string, input: Record<string, unknown>): void {
  const body = withData(input);
  const url = callbackUrl(provider);
  ctx.hub.publish({ type: 'verification', upstream: provider, summary: `${provider} ${event}${url ? '' : ' (no callback target)'}`, data: body });
  if (!url) return;
  const raw = JSON.stringify(body);
  const ts = String(Math.floor(ctx.clock.now() / 1000));
  const headers: Record<string, string> = { 'x-kyc-event': event, 'x-kyc-provider': provider, 'x-kyc-timestamp': ts };
  if (callbackConfig.secret) {
    headers['x-kyc-signature'] = hmacHex(callbackConfig.secret, raw);
    headers['x-kyc-signature-v2'] = hmacHex(callbackConfig.secret, `${ts}.${raw}`);
  }
  void deliverWebhook(ctx.hub, { url, body, rawBody: raw, headers, label: `${provider} ${event}` });
}

export function later(ms: number, fn: () => void): void {
  setTimeout(fn, Math.max(0, ms)).unref();
}
