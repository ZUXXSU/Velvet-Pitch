import { asRecord, randomHex, type FastifyReply, type ScenarioDef } from '@velvet-plugin/shared';
import type { TokenState } from './store.js';

export const PUSH_SCENARIOS: ScenarioDef[] = [
  { id: 'unregistered', description: 'Respond 404 NOT_FOUND / UNREGISTERED for the target token' },
  { id: 'invalid_argument', description: 'Respond 400 INVALID_ARGUMENT for the target token' },
  { id: 'quota_exceeded', description: 'Respond 429 RESOURCE_EXHAUSTED / QUOTA_EXCEEDED with Retry-After', params: { retryAfter: 'seconds' } },
  { id: 'sender_id_mismatch', description: 'Respond 403 PERMISSION_DENIED / SENDER_ID_MISMATCH' },
  { id: 'internal', description: 'Respond 500 INTERNAL' },
];

export const MAGIC_PREFIXES: Record<string, TokenState> = {
  'dead-': 'unregistered',
  'unregistered-': 'unregistered',
  'invalid-': 'invalid',
  'quota-': 'quota',
  'unavailable-': 'unavailable',
  'mismatch-': 'mismatch',
};

export function magicState(token: string): TokenState | undefined {
  for (const [prefix, state] of Object.entries(MAGIC_PREFIXES)) if (token.startsWith(prefix)) return state;
  return undefined;
}

const FCM_ERROR_TYPE = 'type.googleapis.com/google.firebase.fcm.v1.FcmError';

export function fcmError(
  reply: FastifyReply,
  httpStatus: number,
  status: string,
  message: string,
  errorCode?: string,
  extraDetails: Record<string, unknown>[] = [],
): FastifyReply {
  return reply.status(httpStatus).send({
    error: {
      code: httpStatus,
      message,
      status,
      details: [...(errorCode ? [{ '@type': FCM_ERROR_TYPE, errorCode }] : []), ...extraDetails],
    },
  });
}

export function sendStateError(reply: FastifyReply, state: TokenState, retryAfter = 30): FastifyReply | undefined {
  switch (state) {
    case 'unregistered':
      return fcmError(reply, 404, 'NOT_FOUND', 'Requested entity was not found.', 'UNREGISTERED');
    case 'invalid':
      return fcmError(reply, 400, 'INVALID_ARGUMENT', 'The registration token is not a valid FCM registration token', 'INVALID_ARGUMENT', [
        { '@type': 'type.googleapis.com/google.rpc.BadRequest', fieldViolations: [{ field: 'message.token', description: 'Invalid registration token' }] },
      ]);
    case 'quota':
      reply.header('retry-after', String(retryAfter));
      return fcmError(reply, 429, 'RESOURCE_EXHAUSTED', 'Quota exceeded for quota metric \'Messages\' and limit \'Messages per minute\'.', 'QUOTA_EXCEEDED');
    case 'unavailable':
      reply.header('retry-after', String(retryAfter));
      return fcmError(reply, 503, 'UNAVAILABLE', 'The service is currently unavailable.', 'UNAVAILABLE');
    case 'mismatch':
      return fcmError(reply, 403, 'PERMISSION_DENIED', 'SenderId mismatch', 'SENDER_ID_MISMATCH');
    default:
      return undefined;
  }
}

export interface Violation {
  field: string;
  description: string;
}

function stringMap(value: unknown, field: string, out: Violation[]): void {
  if (value === undefined) return;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    out.push({ field, description: 'must be a map of string to string' });
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v !== 'string') out.push({ field: `${field}.${k}`, description: `Invalid value at '${field}[${k}]', expected string` });
    if (field.endsWith('data') && /^(from|notification|message_type)$|^(google|gcm)\./.test(k)) out.push({ field: `${field}.${k}`, description: `Invalid data payload key: ${k}` });
  }
}

export function validateMessage(message: Record<string, unknown>): Violation[] {
  const out: Violation[] = [];
  const targets = ['token', 'topic', 'condition'].filter((k) => message[k] !== undefined && message[k] !== null && message[k] !== '');
  if (targets.length !== 1) out.push({ field: 'message', description: 'Exactly one of token, topic or condition must be set' });
  if (message.topic !== undefined && !/^[a-zA-Z0-9-_.~%]{1,900}$/.test(String(message.topic).replace(/^\/topics\//, ''))) out.push({ field: 'message.topic', description: 'Invalid topic name' });
  stringMap(message.data, 'message.data', out);
  const notification = message.notification;
  if (notification !== undefined) {
    const n = asRecord(notification);
    for (const k of ['title', 'body', 'image']) if (n[k] !== undefined && typeof n[k] !== 'string') out.push({ field: `message.notification.${k}`, description: 'must be a string' });
  }
  const android = message.android;
  if (android !== undefined) {
    const a = asRecord(android);
    if (a.priority !== undefined && !['NORMAL', 'HIGH', 'normal', 'high'].includes(String(a.priority))) out.push({ field: 'message.android.priority', description: `Invalid value at 'message.android.priority' (TYPE_ENUM), "${String(a.priority)}"` });
    if (a.ttl !== undefined && !/^\d+(\.\d+)?s$/.test(String(a.ttl))) out.push({ field: 'message.android.ttl', description: 'Invalid duration, expected seconds with "s" suffix' });
    stringMap(a.data, 'message.android.data', out);
  }
  const apns = message.apns;
  if (apns !== undefined) stringMap(asRecord(apns).headers, 'message.apns.headers', out);
  const webpush = message.webpush;
  if (webpush !== undefined) {
    const link = asString(asRecord(asRecord(webpush).fcm_options).link);
    if (link !== undefined && !link.startsWith('https://')) out.push({ field: 'message.webpush.fcm_options.link', description: 'The link must be a HTTPS URL' });
  }
  const size = Buffer.byteLength(JSON.stringify(message));
  if (size > 4096 + 1024) out.push({ field: 'message', description: `Message is too big (${size} bytes)` });
  return out;
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

export function messageName(projectId: string): string {
  return `projects/${projectId}/messages/0:${Date.now()}%${randomHex(8)}`;
}
