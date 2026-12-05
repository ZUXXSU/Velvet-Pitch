import {
  asRecord,
  asString,
  bearer,
  uuid,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type PluginContext,
} from '@velvet-plugin/shared';
import { allowed, config } from '../config.js';
import { publishMessage, transition } from '../delivery.js';
import { gate } from '../faults.js';
import type { MessagingStore } from '../store.js';

interface Deps {
  ctx: PluginContext;
  store: MessagingStore;
}

interface Address {
  Email: string;
  Name?: string;
}

function parseAddress(raw: string): Address {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(raw);
  if (m) return { Email: m[2]!.trim(), ...(m[1]!.trim() ? { Name: m[1]!.trim() } : {}) };
  return { Email: raw.trim() };
}

function addressList(v: unknown): Address[] {
  if (v === undefined || v === null || v === '') return [];
  const arr = Array.isArray(v) ? v : [v];
  return arr.map((x) => parseAddress(String(x))).filter((a) => a.Email.includes('@'));
}

function resendError(reply: FastifyReply, status: number, name: string, message: string): FastifyReply {
  return reply.status(status).send({ statusCode: status, name, message });
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h\d|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .trim();
}

async function forwardToMailpit(payload: Record<string, unknown>): Promise<{ ok: boolean; id?: string; error?: string }> {
  try {
    const res = await fetch(`${config.mailpitUrl}/api/v1/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, error: `mailpit ${res.status}: ${text.slice(0, 200)}` };
    const json = asRecord(JSON.parse(text || '{}'));
    return { ok: true, id: asString(json.ID) };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export function registerResend(app: FastifyInstance, deps: Deps, prefix: string): void {
  const { ctx, store } = deps;

  const sendOne = async (email: Record<string, unknown>): Promise<{ id?: string; error?: { status: number; name: string; message: string } }> => {
    const from = asString(email.from);
    const to = addressList(email.to);
    const subject = asString(email.subject);
    if (!from) return { error: { status: 422, name: 'missing_required_field', message: 'Missing `from` field.' } };
    if (!to.length) return { error: { status: 422, name: 'missing_required_field', message: 'Missing `to` field.' } };
    if (!subject) return { error: { status: 422, name: 'missing_required_field', message: 'Missing `subject` field.' } };
    if (to.length > 50) return { error: { status: 422, name: 'validation_error', message: 'Too many recipients. Max 50.' } };
    const html = asString(email.html);
    const text = asString(email.text) ?? (html ? stripHtml(html) : '');
    const id = uuid();
    const tags = Array.isArray(email.tags) ? (email.tags as unknown[]).map((t) => `${String(asRecord(t).name)}:${String(asRecord(t).value)}`) : [];
    const bounce = to.some((t) => !!ctx.scenarios.take('email_bounce', t.Email.toLowerCase(), undefined)) || to.some((t) => t.Email.toLowerCase().startsWith('bounce@'));
    const replyTo = addressList(email.reply_to ?? email.replyTo);
    const headers = asRecord(email.headers);
    let mailpitId: string | undefined;
    let forwardError: string | undefined;
    if (!bounce) {
      const out = await forwardToMailpit({
        From: parseAddress(from),
        To: to,
        Cc: addressList(email.cc),
        Bcc: addressList(email.bcc).map((a) => a.Email),
        ReplyTo: replyTo,
        Subject: subject,
        Text: text,
        HTML: html ?? '',
        Tags: ['resend', ...tags.map((t) => t.slice(0, 60))],
        Headers: { 'X-Resend-Id': id, ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, String(v)])) },
      });
      mailpitId = out.id;
      forwardError = out.error;
    }
    for (const rcpt of to) {
      const msg = store.add({
        id: `${id}:${rcpt.Email.toLowerCase()}`,
        externalId: id,
        to: rcpt.Email.toLowerCase(),
        from,
        channel: 'email',
        provider: 'resend',
        kind: 'email',
        subject,
        body: text,
        html,
        status: 'submitted',
        meta: { mailpitId, forwardError, tags },
      });
      publishMessage(ctx, msg);
      transition(ctx, store, msg, bounce || forwardError ? 'failed' : 'delivered', bounce ? { code: 'bounced', reason: 'Recipient address rejected' } : forwardError ? { code: 'mailpit', reason: forwardError } : undefined, false);
    }
    return { id };
  };

  const authorize = async (req: FastifyRequest, reply: FastifyReply, targets: string[]): Promise<boolean> => {
    const token = bearer(req.headers.authorization);
    if (!token) {
      resendError(reply, 401, 'missing_api_key', 'Missing API key in the authorization header. Include the following header in the request: Authorization: Bearer YOUR_API_KEY');
      return false;
    }
    const fault = await gate(ctx, { targets, credentialOk: allowed(config.resendApiKeys, token, ctx.strict) });
    if (fault === 'auth') {
      resendError(reply, 403, 'invalid_api_key', 'API key is invalid');
      return false;
    }
    if (fault === 'rate') {
      reply.header('retry-after', '1');
      resendError(reply, 429, 'rate_limit_exceeded', 'Too many requests. You can only make 2 requests per second.');
      return false;
    }
    if (fault === 'unavailable') {
      resendError(reply, 503, 'internal_server_error', 'Service unavailable');
      return false;
    }
    return true;
  };

  app.post(`${prefix}/emails`, async (req, reply) => {
    const body = asRecord(req.body);
    if (!(await authorize(req, reply, addressList(body.to).map((a) => a.Email.toLowerCase())))) return reply;
    const out = await sendOne(body);
    if (out.error) return resendError(reply, out.error.status, out.error.name, out.error.message);
    return reply.send({ id: out.id });
  });

  app.post(`${prefix}/emails/batch`, async (req, reply) => {
    const items = Array.isArray(req.body) ? (req.body as unknown[]).map(asRecord) : [];
    if (!(await authorize(req, reply, items.flatMap((i) => addressList(i.to).map((a) => a.Email.toLowerCase()))))) return reply;
    if (!items.length) return resendError(reply, 422, 'validation_error', 'Request body must be a non-empty array of emails.');
    if (items.length > 100) return resendError(reply, 422, 'validation_error', 'Batch size exceeds the limit of 100 emails.');
    const data: { id: string }[] = [];
    for (const item of items) {
      const out = await sendOne(item);
      if (out.error) return resendError(reply, out.error.status, out.error.name, out.error.message);
      data.push({ id: out.id! });
    }
    return reply.send({ data });
  });

  app.get(`${prefix}/emails/:id`, async (req, reply) => {
    const id = String(asRecord(req.params).id);
    const msgs = store.list({ provider: 'resend' }).filter((m) => m.externalId === id);
    if (!msgs.length) return resendError(reply, 404, 'not_found', 'Email not found');
    const m = msgs[0]!;
    return reply.send({
      object: 'email',
      id,
      to: msgs.map((x) => x.to),
      from: m.from,
      created_at: new Date(m.createdAt).toISOString(),
      subject: m.subject,
      html: m.html ?? null,
      text: m.body,
      last_event: m.status === 'failed' ? 'bounced' : 'delivered',
    });
  });
}
