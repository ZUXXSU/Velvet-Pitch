import {
  asRecord,
  asString,
  firstHeader,
  queryOrBody,
  randomDigits,
  renderTemplate,
  toE164,
  uuid,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type PluginContext,
} from '@velvet-plugin/shared';
import { allowed, config, DEFAULT_WA_AUTH_TEXT } from '../config.js';
import { publishMessage, scheduleDelivery } from '../delivery.js';
import { dltRejected, gate, notOnWhatsApp, type Fault } from '../faults.js';
import type { MessagingStore } from '../store.js';

interface Deps {
  ctx: PluginContext;
  store: MessagingStore;
}

function faultReply(reply: FastifyReply, fault: Exclude<Fault, null>): FastifyReply {
  if (fault === 'auth') return reply.status(401).send({ status: 'error', message: 'Authentication Failed' });
  if (fault === 'rate') return reply.status(429).header('retry-after', '30').send({ status: 'error', message: 'Too Many Requests' });
  return reply.status(503).send({ status: 'error', message: 'Service Unavailable' });
}

function parseJsonField(v: unknown): Record<string, unknown> | string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'object') return asRecord(v);
  const s = String(v).trim();
  if (s.startsWith('{')) {
    try {
      return asRecord(JSON.parse(s));
    } catch {
      return s;
    }
  }
  return s;
}

export function registerGupshup(app: FastifyInstance, deps: Deps, prefix: string): void {
  const { ctx, store } = deps;
  const p = (path: string) => `${prefix}${path}`;

  const templateMsg = async (req: FastifyRequest, reply: FastifyReply) => {
    const params = queryOrBody(req);
    const destination = toE164(asString(params.destination));
    const fault = await gate(ctx, { targets: [destination], credentialOk: allowed(config.gupshupApiKeys, firstHeader(req.headers.apikey), ctx.strict) });
    if (fault) return faultReply(reply, fault);
    if (!destination || !asString(params.source)) return reply.status(400).send({ status: 'error', message: 'Invalid Destination or Source' });
    const tplField = parseJsonField(params.template ?? params.message);
    const tpl = typeof tplField === 'object' ? tplField : {};
    const templateId = asString(tpl.id);
    if (!templateId) return reply.status(400).send({ status: 'error', message: 'Template Id is required' });
    const values = Array.isArray(tpl.params) ? (tpl.params as unknown[]).map((v) => String(v)) : [];
    const wa = notOnWhatsApp(ctx, destination);
    if (wa.hit && wa.mode === 'sync') {
      ctx.hub.publish({ type: 'message', upstream: 'gupshup', phone: destination, summary: `Gupshup WhatsApp rejected: ${destination} not on WhatsApp (1002)` });
      return reply.status(400).send({ status: 'error', message: 'Number Does Not Exists On WhatsApp', code: 1002 });
    }
    const messageId = uuid();
    const text = config.gupshupTemplates[templateId] ?? DEFAULT_WA_AUTH_TEXT;
    const msg = store.add({
      id: messageId,
      externalId: messageId,
      to: destination,
      from: asString(params.source),
      channel: 'whatsapp',
      provider: 'gupshup',
      kind: 'wa-template',
      body: renderTemplate(text, Object.fromEntries(values.map((v, i) => [String(i + 1), v]))),
      otp: values[0] && /^\d{4,8}$/.test(values[0]) ? values[0] : undefined,
      templateId,
      templateName: asString(params['src.name']),
      buttons: ['Copy code'],
      status: 'submitted',
    });
    publishMessage(ctx, msg);
    scheduleDelivery(ctx, store, msg, wa.hit ? { failWith: { code: 1002, reason: 'Number Does Not Exists On WhatsApp' } } : {});
    return reply.status(202).send({ status: 'submitted', messageId });
  };

  app.post(p('/wa/api/v1/template/msg'), templateMsg);

  app.post(p('/wa/api/v1/msg'), async (req, reply) => {
    const params = queryOrBody(req);
    const destination = toE164(asString(params.destination));
    const fault = await gate(ctx, { targets: [destination], credentialOk: allowed(config.gupshupApiKeys, firstHeader(req.headers.apikey), ctx.strict) });
    if (fault) return faultReply(reply, fault);
    if (!destination) return reply.status(400).send({ status: 'error', message: 'Invalid Destination' });
    const m = parseJsonField(params.message);
    const text = typeof m === 'object' ? String(m.text ?? m.caption ?? JSON.stringify(m)) : (m ?? '');
    const wa = notOnWhatsApp(ctx, destination);
    if (wa.hit && wa.mode === 'sync') return reply.status(400).send({ status: 'error', message: 'Number Does Not Exists On WhatsApp', code: 1002 });
    const messageId = uuid();
    const msg = store.add({
      id: messageId,
      externalId: messageId,
      to: destination,
      from: asString(params.source),
      channel: 'whatsapp',
      provider: 'gupshup',
      kind: 'wa-session',
      body: text,
      status: 'submitted',
    });
    publishMessage(ctx, msg);
    scheduleDelivery(ctx, store, msg, wa.hit ? { failWith: { code: 1002, reason: 'Number Does Not Exists On WhatsApp' } } : {});
    return reply.status(202).send({ status: 'submitted', messageId });
  });

  app.post(p('/sm/api/v1/msg'), async (req, reply) => {
    const params = queryOrBody(req);
    const destination = toE164(asString(params.destination));
    const fault = await gate(ctx, { targets: [destination], credentialOk: allowed(config.gupshupApiKeys, firstHeader(req.headers.apikey), ctx.strict) });
    if (fault) return faultReply(reply, fault);
    if (!destination) return reply.status(400).send({ status: 'error', message: 'Invalid Destination' });
    const dltTemplateId = asString(params['dlt.template.id']) ?? asString(params.dltTemplateId);
    if (dltRejected(ctx, destination, dltTemplateId, config.dltTemplateIds)) {
      return reply.status(400).send({ status: 'error', message: 'Message content does not match the DLT registered template', code: 175 });
    }
    const messageId = uuid();
    const msg = store.add({
      id: messageId,
      externalId: messageId,
      to: destination,
      from: asString(params.source),
      channel: 'sms',
      provider: 'gupshup',
      kind: 'sms',
      body: String(params.message ?? ''),
      dltTemplateId,
      dltEntityId: asString(params['dlt.principal.entity.id']),
      status: 'submitted',
    });
    publishMessage(ctx, msg);
    scheduleDelivery(ctx, store, msg);
    return reply.status(202).send({ status: 'submitted', messageId });
  });

  app.get(p('/wa/api/v1/template/msg'), async (_req, reply) => reply.status(405).send({ status: 'error', message: 'Method Not Allowed' }));
}

export function registerGupshupEnterprise(app: FastifyInstance, deps: Deps, prefix: string): void {
  const { ctx, store } = deps;

  const handler = async (req: FastifyRequest, reply: FastifyReply) => {
    const params = queryOrBody(req);
    const asJson = String(params.format ?? '').toLowerCase() === 'json';
    reply.type(asJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8');
    const fail = (code: string, details: string, phone = '', httpStatus = 200) => {
      reply.status(httpStatus);
      if (asJson) return reply.send({ response: { id: code, phone, details, status: 'error' } });
      return reply.send(phone ? `error | ${code} | ${phone} | ${details}` : `error | ${code} | ${details}`);
    };
    const method = String(params.method ?? '').toLowerCase();
    const userid = asString(params.userid);
    const password = asString(params.password);
    const creds = userid && password ? `${userid}:${password}` : undefined;
    const destination = toE164(asString(params.send_to));
    const fault = await gate(ctx, { targets: [destination], credentialOk: allowed(config.gupshupSmsUsers, creds, ctx.strict) });
    if (fault === 'auth') return fail('105', 'Authentication failed. Invalid userid or password');
    if (fault === 'rate') return fail('429', 'Too many requests', '', 429);
    if (fault === 'unavailable') return fail('503', 'Service temporarily unavailable', '', 503);
    if (method !== 'sendmessage') return fail('101', `Unsupported method ${String(params.method ?? '')}`);
    if (!destination) return fail('102', 'The phone number is not a valid phone number');
    const text = String(params.msg ?? '');
    if (!text) return fail('103', 'Message text is empty');
    const dltTemplateId = asString(params.dltTemplateId);
    const phone = destination.replace(/\D/g, '');
    if (dltRejected(ctx, destination, dltTemplateId, config.dltTemplateIds)) {
      return fail('175', 'The message content does not match the registered DLT template', phone);
    }
    const id = `${randomDigits(19)}-${randomDigits(9)}`;
    const msg = store.add({
      id,
      externalId: id,
      to: destination,
      from: asString(params.mask) ?? asString(params.sender) ?? 'VELVETC',
      channel: 'sms',
      provider: 'gupshup-enterprise',
      kind: 'sms',
      body: text,
      dltTemplateId,
      dltEntityId: asString(params.principalEntityId),
      status: 'submitted',
    });
    publishMessage(ctx, msg);
    scheduleDelivery(ctx, store, msg);
    if (asJson) return reply.send({ response: { id, phone, details: 'Message submitted successfully', status: 'success' } });
    return reply.send(`success | ${phone} | ${id} |`);
  };

  for (const path of ['/GatewayAPI/rest', '/GatewayAPI/rest/']) {
    app.get(`${prefix}${path}`, handler);
    app.post(`${prefix}${path}`, handler);
  }
}
