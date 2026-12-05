import { deliverWebhook, hmacHex, sleep, type PluginContext } from '@velvet-plugin/shared';
import { config, dlrUrl } from './config.js';
import { hasSuffix, MAGIC_SUFFIX } from './faults.js';
import type { Message, MessageError, MessageStatus, MessagingStore } from './store.js';

export interface DeliveryPlan {
  failWith?: MessageError;
}

export function publishMessage(ctx: PluginContext, msg: Message): void {
  ctx.hub.publish({
    type: 'message',
    upstream: msg.provider,
    phone: msg.channel === 'email' ? undefined : msg.to,
    email: msg.channel === 'email' ? msg.to : undefined,
    summary: `${msg.provider} ${msg.channel} → ${msg.to}${msg.otp ? ` (OTP ${msg.otp})` : ''}`,
    data: { id: msg.id, channel: msg.channel, provider: msg.provider, status: msg.status, otp: msg.otp, templateId: msg.templateId, body: msg.body },
  });
}

export function scheduleDelivery(ctx: PluginContext, store: MessagingStore, msg: Message, plan: DeliveryPlan = {}): void {
  void run(ctx, store, msg, plan).catch((err: Error) => ctx.hub.publish({ type: 'status', summary: `delivery error ${err.message}` }));
}

async function run(ctx: PluginContext, store: MessagingStore, msg: Message, plan: DeliveryPlan): Promise<void> {
  const dropped = !!ctx.scenarios.take('drop_dlr', msg.to, undefined) || hasSuffix(msg.to, MAGIC_SUFFIX.dropDlr);
  const delay = ctx.scenarios.take('delay_delivery', msg.to, undefined);
  const failed = plan.failWith ?? (ctx.scenarios.take('delivery_failed', msg.to, undefined) || hasSuffix(msg.to, MAGIC_SUFFIX.deliveryFailed) ? failureFor(msg) : undefined);
  const base = config.deliveryDelayMs + (delay ? Number(delay.params.ms ?? 10_000) : 0);

  await sleep(Math.min(base, 200));
  transition(ctx, store, msg, 'sent', undefined, !dropped);
  if (dropped) return;
  await sleep(base);
  if (failed) {
    transition(ctx, store, msg, 'failed', failed, true);
    return;
  }
  transition(ctx, store, msg, 'delivered', undefined, true);
  if (msg.channel === 'whatsapp') {
    await sleep(config.readDelayMs);
    transition(ctx, store, msg, 'read', undefined, true);
  }
}

function failureFor(msg: Message): MessageError {
  if (msg.channel === 'whatsapp') return msg.provider === 'meta' ? { code: 131049, reason: 'This message was not delivered to maintain healthy ecosystem engagement.' } : { code: 1006, reason: 'Message failed to deliver' };
  return { code: 'FAILED', reason: 'Absent subscriber' };
}

export function transition(ctx: PluginContext, store: MessagingStore, msg: Message, status: MessageStatus, error: MessageError | undefined, sendDlr: boolean): void {
  store.setStatus(msg.id, status, error);
  ctx.hub.publish({ type: 'status', upstream: msg.provider, phone: msg.to, summary: `${msg.id} → ${status}${error ? ` (${error.code})` : ''}`, data: { id: msg.id, status, error } });
  if (!sendDlr) return;
  const url = dlrUrl(msg.provider);
  if (!url) return;
  const terminal = status === 'delivered' || status === 'failed' || status === 'rejected';
  if (msg.channel !== 'whatsapp' && !terminal) return;
  const { body, headers } = dlrPayload(msg, status, error);
  const raw = JSON.stringify(body);
  void deliverWebhook(ctx.hub, { url, body, rawBody: raw, headers: signHeaders(msg, raw, headers), label: `${msg.provider} DLR ${status}` });
}

function signHeaders(msg: Message, raw: string, headers: Record<string, string>): Record<string, string> {
  if (msg.provider === 'meta' && config.metaAppSecret) return { ...headers, 'x-hub-signature-256': `sha256=${hmacHex(config.metaAppSecret, raw)}` };
  return headers;
}

function dlrPayload(msg: Message, status: MessageStatus, error?: MessageError): { body: unknown; headers: Record<string, string> } {
  const ts = Math.floor(Date.now() / 1000);
  const digits = msg.to.replace(/\D/g, '');
  switch (msg.provider) {
    case 'msg91':
      return {
        headers: {},
        body: [
          {
            requestId: msg.requestId ?? msg.id,
            userId: 'velvet-local',
            senderId: msg.from ?? 'VELVETC',
            report: [
              {
                date: new Date().toISOString().replace('T', ' ').slice(0, 19),
                number: digits,
                status: status === 'delivered' || status === 'read' ? '1' : status === 'failed' ? '2' : status === 'rejected' ? '16' : '8',
                desc: status === 'delivered' || status === 'read' ? 'DELIVERED' : status.toUpperCase(),
                channel: msg.channel,
                ...(error ? { failureReason: error.reason, errorCode: String(error.code) } : {}),
              },
            ],
          },
        ],
      };
    case 'gupshup':
      return {
        headers: {},
        body: {
          app: config.gupshupAppName,
          timestamp: Date.now(),
          version: 2,
          type: 'message-event',
          payload: {
            id: msg.id,
            gsId: msg.externalId ?? msg.id,
            type: status === 'submitted' ? 'enqueued' : status,
            destination: digits,
            payload: error ? { code: Number(error.code) || error.code, reason: error.reason } : { ts },
          },
        },
      };
    case 'gupshup-enterprise':
      return {
        headers: {},
        body: {
          externalId: msg.externalId ?? msg.id,
          deliveredTS: Date.now(),
          status: status === 'delivered' ? 'SUCCESS' : 'FAIL',
          phoneNo: digits,
          cause: error ? error.reason : 'SUCCESS',
          errCode: error ? String(error.code) : '000',
          noOfFrags: 1,
          mask: msg.from ?? 'VELVETC',
        },
      };
    case 'meta':
      return {
        headers: {},
        body: {
          object: 'whatsapp_business_account',
          entry: [
            {
              id: config.metaWabaId,
              changes: [
                {
                  field: 'messages',
                  value: {
                    messaging_product: 'whatsapp',
                    metadata: { display_phone_number: msg.from ?? '15550000000', phone_number_id: String(msg.meta?.phoneNumberId ?? '100000000000000') },
                    statuses: [
                      {
                        id: msg.id,
                        status,
                        timestamp: String(ts),
                        recipient_id: digits,
                        ...(status !== 'failed' ? { pricing: { billable: true, pricing_model: 'PMP', category: 'authentication', type: 'regular' }, conversation: { id: `conv-${msg.id.slice(-12)}`, origin: { type: 'authentication' } } } : {}),
                        ...(error ? { errors: [{ code: Number(error.code), title: error.reason, message: error.reason, error_data: { details: error.reason } }] } : {}),
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
      };
    default:
      return { headers: {}, body: { id: msg.id, status, to: msg.to, error } };
  }
}
