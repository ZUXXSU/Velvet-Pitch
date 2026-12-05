import {
  asRecord,
  asString,
  bearer,
  randomHex,
  renderTemplate,
  toE164,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type PluginContext,
} from '@velvet-plugin/shared';
import { allowed, config, DEFAULT_WA_AUTH_TEXT } from '../config.js';
import { publishMessage, scheduleDelivery } from '../delivery.js';
import { gate, notOnWhatsApp, type Fault } from '../faults.js';
import type { MessagingStore } from '../store.js';

interface Deps {
  ctx: PluginContext;
  store: MessagingStore;
}

function graphError(reply: FastifyReply, status: number, code: number, message: string, type = 'OAuthException', details?: string): FastifyReply {
  return reply.status(status).send({
    error: {
      message,
      type,
      code,
      ...(details ? { error_data: { messaging_product: 'whatsapp', details } } : {}),
      fbtrace_id: `A${randomHex(10)}`,
    },
  });
}

function faultReply(reply: FastifyReply, fault: Exclude<Fault, null>): FastifyReply {
  if (fault === 'auth') return graphError(reply, 401, 190, 'Invalid OAuth access token - Cannot parse access token');
  if (fault === 'rate') return graphError(reply, 429, 130429, '(#130429) Rate limit hit', 'OAuthException', 'Cloud API message throughput has been reached.');
  return graphError(reply, 503, 131000, 'Something went wrong', 'OAuthException', 'Service temporarily unavailable');
}

function renderComponents(templateName: string, components: Record<string, unknown>[]): { text: string; values: string[]; buttons: string[] } {
  const values: string[] = [];
  const buttons: string[] = [];
  for (const c of components) {
    const type = String(c.type ?? '').toLowerCase();
    const params = Array.isArray(c.parameters) ? (c.parameters as unknown[]).map(asRecord) : [];
    if (type === 'body') for (const p of params) values.push(String(p.text ?? asRecord(p.currency).fallback_value ?? asRecord(p.date_time).fallback_value ?? ''));
    if (type === 'button') buttons.push(String(c.sub_type ?? 'button') === 'url' ? 'Copy code' : String(params[0]?.text ?? params[0]?.payload ?? 'Button'));
  }
  const tpl = config.metaTemplates[templateName] ?? DEFAULT_WA_AUTH_TEXT;
  return { text: renderTemplate(tpl, Object.fromEntries(values.map((v, i) => [String(i + 1), v]))), values, buttons };
}

export function registerMeta(app: FastifyInstance, deps: Deps, prefix: string): void {
  const { ctx, store } = deps;

  const send = async (req: FastifyRequest, reply: FastifyReply) => {
    const params = asRecord(req.params);
    const phoneNumberId = String(params.seg2 ?? params.seg1 ?? '');
    const body = asRecord(req.body);
    const to = toE164(asString(body.to));
    const token = bearer(req.headers.authorization) ?? asString(asRecord(req.query).access_token);
    const fault = await gate(ctx, { targets: [to], credentialOk: allowed(config.metaTokens, token, ctx.strict) });
    if (fault) return faultReply(reply, fault);
    if (body.messaging_product !== 'whatsapp') return graphError(reply, 400, 100, '(#100) The parameter messaging_product is required.');
    if (!to) return graphError(reply, 400, 100, '(#100) The parameter to is required.');
    if (!/^\d{5,20}$/.test(phoneNumberId)) return graphError(reply, 400, 100, `(#100) Unsupported post request. Object with ID '${phoneNumberId}' does not exist`, 'GraphMethodException');
    const type = String(body.type ?? 'text');
    let text = '';
    let templateName: string | undefined;
    let otp: string | undefined;
    let buttons: string[] = [];
    if (type === 'template') {
      const t = asRecord(body.template);
      templateName = asString(t.name);
      if (!templateName) return graphError(reply, 400, 132000, '(#132000) Number of parameters does not match the expected number of params');
      const rendered = renderComponents(templateName, Array.isArray(t.components) ? (t.components as unknown[]).map(asRecord) : []);
      text = rendered.text;
      buttons = rendered.buttons;
      otp = rendered.values.find((v) => /^\d{4,8}$/.test(v));
    } else if (type === 'text') {
      text = String(asRecord(body.text).body ?? '');
      if (!text) return graphError(reply, 400, 100, '(#100) Param text[\'body\'] is required.');
    } else {
      text = `[${type}] ${JSON.stringify(body[type] ?? {})}`;
    }
    const wa = notOnWhatsApp(ctx, to);
    if (wa.hit && wa.mode === 'sync') {
      ctx.hub.publish({ type: 'message', upstream: 'meta', phone: to, summary: `Meta WhatsApp rejected: ${to} (131026)` });
      return graphError(reply, 400, 131026, '(#131026) Message Undeliverable', 'OAuthException', 'Receiver is incapable of receiving this message');
    }
    const id = `wamid.HBgM${Buffer.from(`${to}${randomHex(8)}`).toString('base64').replace(/=+$/, '')}`;
    const msg = store.add({
      id,
      externalId: id,
      to,
      from: phoneNumberId,
      channel: 'whatsapp',
      provider: 'meta',
      kind: type === 'template' ? 'wa-template' : `wa-${type}`,
      body: text,
      otp,
      templateName,
      buttons,
      status: 'submitted',
      meta: { phoneNumberId, language: asRecord(asRecord(body.template).language).code },
    });
    publishMessage(ctx, msg);
    scheduleDelivery(ctx, store, msg, wa.hit ? { failWith: { code: 131026, reason: 'Message Undeliverable' } } : {});
    return reply.send({
      messaging_product: 'whatsapp',
      contacts: [{ input: asString(body.to) ?? to, wa_id: to.replace(/\D/g, '') }],
      messages: [{ id, ...(type === 'template' ? { message_status: 'accepted' } : {}) }],
    });
  };

  const templates = async (req: FastifyRequest, reply: FastifyReply) => {
    const token = bearer(req.headers.authorization) ?? asString(asRecord(req.query).access_token);
    if (!allowed(config.metaTokens, token, ctx.strict)) return faultReply(reply, 'auth');
    const names = new Set(['otp', 'velvet_otp', 'authentication', ...Object.keys(config.metaTemplates)]);
    return reply.send({
      data: [...names].map((name, i) => ({
        name,
        status: 'APPROVED',
        category: 'AUTHENTICATION',
        language: 'en',
        id: String(900000000000000 + i),
        components: [{ type: 'BODY', text: config.metaTemplates[name] ?? DEFAULT_WA_AUTH_TEXT }, { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }] }],
      })),
      paging: { cursors: { before: 'MAZDZD', after: 'MjQZD' } },
    });
  };

  app.post(`${prefix}/:seg1/:seg2/messages`, send);
  app.post(`${prefix}/:seg1/messages`, send);
  app.get(`${prefix}/:seg1/:seg2/message_templates`, templates);
  app.get(`${prefix}/:seg1/message_templates`, templates);
}
