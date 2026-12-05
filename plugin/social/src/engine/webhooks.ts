import { createHmac } from 'node:crypto';
import { config } from '../config.ts';
import type { App } from '../context.ts';
import type { WebhookLog } from '../types.ts';
import { revokePersonaTokens } from './tokens.ts';

export type WebhookKind = 'deauthorize' | 'data-deletion';
export type WebhookVariant = 'valid' | 'bad_signature' | 'expired' | 'malformed';

export function signedRequest(payload: Record<string, unknown>, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${sig}.${encoded}`;
}

export interface FireInput {
  kind: WebhookKind;
  personaId: string;
  variant?: WebhookVariant;
  url?: string;
  userIdField?: 'igUserId' | 'appScopedId';
}

export async function fireMetaWebhook(app: App, input: FireInput): Promise<WebhookLog> {
  const { store } = app;
  const persona = store.persona(input.personaId);
  if (!persona) throw new Error(`Unknown persona ${input.personaId}`);
  const variant: WebhookVariant = input.variant ?? 'valid';
  const nowSec = Math.floor(store.now() / 1000);
  const payload: Record<string, unknown> = {
    algorithm: 'HMAC-SHA256',
    issued_at: variant === 'expired' ? nowSec - 7 * 86400 : nowSec,
    user_id: input.userIdField === 'appScopedId' ? persona.appScopedId : persona.igUserId,
  };
  if (variant === 'expired') payload['expires'] = nowSec - 6 * 86400;
  const secret = variant === 'bad_signature' ? `${config.appSecret}-wrong` : config.appSecret;
  let sr = signedRequest(payload, secret);
  if (variant === 'malformed') sr = sr.replace('.', '');
  const path = input.kind === 'deauthorize' ? config.webhookDeauthPath : config.webhookDeletionPath;
  const url = input.url ?? `${config.webhookBase}${path}`;

  if (input.kind === 'deauthorize' && variant === 'valid') {
    const n = revokePersonaTokens(store, persona.id, ['ig_short', 'ig_long'], 'deauthorized');
    store.emit('webhook.revoked', { personaId: persona.id, tokens: n });
  }

  let status: number | null = null;
  let text = '';
  let note = '';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'facebookexternalua' },
      body: new URLSearchParams({ signed_request: sr }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    status = res.status;
    text = (await res.text()).slice(0, 4000);
  } catch (e) {
    note = `delivery failed: ${(e as Error).message}`;
  }

  let verdict: 'pass' | 'fail' = 'fail';
  if (status !== null) {
    if (variant === 'valid') {
      if (input.kind === 'data-deletion') {
        try {
          const body = JSON.parse(text) as Record<string, unknown>;
          const ok = status >= 200 && status < 300 && typeof body['url'] === 'string' && typeof body['confirmation_code'] === 'string';
          verdict = ok ? 'pass' : 'fail';
          note = ok ? 'response contains url + confirmation_code' : 'expected 2xx JSON {url, confirmation_code}';
        } catch {
          note = 'response is not JSON';
        }
      } else {
        verdict = status >= 200 && status < 300 ? 'pass' : 'fail';
        note = verdict === 'pass' ? 'accepted' : 'expected 2xx';
      }
    } else {
      verdict = status >= 400 && status < 500 ? 'pass' : 'fail';
      note = verdict === 'pass' ? 'rejected as expected' : `expected 4xx for ${variant}`;
    }
  }

  const log: WebhookLog = {
    id: store.nextId('wh'),
    ts: store.now(),
    realTs: new Date().toISOString(),
    kind: input.kind,
    variant,
    personaId: persona.id,
    url,
    payload,
    signedRequest: sr,
    targetStatus: status,
    targetBody: text,
    verdict,
    note,
  };
  store.state.webhooks.unshift(log);
  if (store.state.webhooks.length > 100) store.state.webhooks.length = 100;
  store.touch();
  store.emit('webhook', log);
  return log;
}
