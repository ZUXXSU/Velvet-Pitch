import {
  asRecord,
  asString,
  firstHeader,
  queryOrBody,
  randomDigits,
  randomHex,
  renderTemplate,
  toE164,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type PluginContext,
} from '@velvet-plugin/shared';
import { allowed, config, DEFAULT_OTP_TEXT, DEFAULT_WA_AUTH_TEXT } from '../config.js';
import { publishMessage, scheduleDelivery } from '../delivery.js';
import { dltRejected, gate, notOnWhatsApp, type Fault } from '../faults.js';
import type { Message, MessagingStore } from '../store.js';

interface Deps {
  ctx: PluginContext;
  store: MessagingStore;
}

function faultReply(reply: FastifyReply, fault: Exclude<Fault, null>): FastifyReply {
  if (fault === 'auth') return reply.status(401).send({ type: 'error', message: 'Authentication failure', code: '401' });
  if (fault === 'rate') return reply.status(429).header('retry-after', '30').send({ type: 'error', message: 'Too many requests, please try after some time', code: '429' });
  return reply.status(503).send({ type: 'error', message: 'Service temporarily unavailable', code: '503' });
}

function authkeyOf(headers: Record<string, string | string[] | undefined>, params: Record<string, unknown>): string | undefined {
  return firstHeader(headers.authkey) ?? asString(params.authkey);
}

export function registerMsg91(app: FastifyInstance, deps: Deps, prefix: string): void {
  const { ctx, store } = deps;
  const p = (path: string) => `${prefix}${path}`;

  const sendOtp = async (req: FastifyRequest, reply: FastifyReply) => {
    const params = queryOrBody(req);
    const mobile = toE164(asString(params.mobile));
    const fault = await gate(ctx, { targets: [mobile], credentialOk: allowed(config.msg91Authkeys, authkeyOf(req.headers, params), ctx.strict) });
    if (fault) return faultReply(reply, fault);
    if (!mobile) return reply.status(400).send({ type: 'error', message: 'Mobile number is required' });
    const templateId = asString(params.template_id);
    if (!templateId) return reply.status(400).send({ type: 'error', message: 'Template ID missing' });
    if (dltRejected(ctx, mobile, templateId, config.dltTemplateIds)) return reply.status(400).send({ type: 'error', message: 'DLT template not approved or content mismatch', code: '418' });
    const length = Math.max(4, Math.min(9, Number(params.otp_length ?? config.otpLength) || config.otpLength));
    const expiry = Math.max(1, Number(params.otp_expiry ?? config.otpExpiryMinutes) || config.otpExpiryMinutes);
    const otp = asString(params.otp) ?? randomDigits(length);
    const requestId = randomHex(12);
    const now = ctx.clock.now();
    store.putOtp({ mobile, otp, requestId, templateId, createdAt: now, expiresAt: now + expiry * 60_000, attempts: 0, verified: false });
    const tpl = config.msg91Templates[templateId] ?? DEFAULT_OTP_TEXT;
    const vars = { ...asRecord(params), ...asRecord(params.params), otp, OTP: otp, minutes: expiry, expiry };
    const msg = store.add({
      id: requestId,
      requestId,
      to: mobile,
      from: asString(params.sender) ?? 'VELVETC',
      channel: 'sms',
      provider: 'msg91',
      kind: 'otp',
      body: renderTemplate(tpl, vars),
      otp,
      templateId,
      dltTemplateId: asString(params.DLT_TE_ID) ?? templateId,
      status: 'submitted',
    });
    publishMessage(ctx, msg);
    scheduleDelivery(ctx, store, msg);
    return reply.send({ type: 'success', request_id: requestId });
  };

  app.post(p('/api/v5/otp'), sendOtp);
  app.get(p('/api/v5/otp'), sendOtp);
  app.post(p('/api/v5/otp/'), sendOtp);

  const verify = async (req: FastifyRequest, reply: FastifyReply) => {
    const params = queryOrBody(req);
    const mobile = toE164(asString(params.mobile));
    const fault = await gate(ctx, { targets: [mobile], credentialOk: allowed(config.msg91Authkeys, authkeyOf(req.headers, params), ctx.strict) });
    if (fault) return faultReply(reply, fault);
    const otp = asString(params.otp);
    const session = store.getOtp(mobile);
    if (!session) return reply.send({ type: 'error', message: 'No OTP request found for this mobile number' });
    if (session.verified) return reply.send({ type: 'error', message: 'Mobile no. already verified' });
    session.attempts += 1;
    if (ctx.scenarios.take('otp_expired', mobile, undefined) || session.expiresAt < ctx.clock.now()) {
      ctx.hub.publish({ type: 'verification', phone: mobile, summary: 'MSG91 verify: expired' });
      return reply.send({ type: 'error', message: 'OTP expired' });
    }
    if (session.attempts > 5) return reply.send({ type: 'error', message: 'Max limit reached for this otp verification' });
    if (otp !== session.otp) {
      ctx.hub.publish({ type: 'verification', phone: mobile, summary: 'MSG91 verify: mismatch' });
      return reply.send({ type: 'error', message: 'OTP not match' });
    }
    session.verified = true;
    ctx.hub.publish({ type: 'verification', phone: mobile, summary: 'MSG91 verify: success' });
    return reply.send({ type: 'success', message: 'OTP verified success' });
  };

  app.get(p('/api/v5/otp/verify'), verify);
  app.post(p('/api/v5/otp/verify'), verify);

  const retry = async (req: FastifyRequest, reply: FastifyReply) => {
    const params = queryOrBody(req);
    const mobile = toE164(asString(params.mobile));
    const fault = await gate(ctx, { targets: [mobile], credentialOk: allowed(config.msg91Authkeys, authkeyOf(req.headers, params), ctx.strict) });
    if (fault) return faultReply(reply, fault);
    const session = store.getOtp(mobile);
    if (!session) return reply.send({ type: 'error', message: 'No OTP request found for this mobile number' });
    if (session.verified) return reply.send({ type: 'error', message: 'Mobile no. already verified' });
    const voice = String(params.retrytype ?? 'text').toLowerCase() === 'voice';
    const tpl = config.msg91Templates[session.templateId ?? ''] ?? DEFAULT_OTP_TEXT;
    const body = voice ? `Voice call: your Velvet Pitch verification code is ${session.otp.split('').join(' ')}` : renderTemplate(tpl, { otp: session.otp, minutes: Math.max(1, Math.round((session.expiresAt - ctx.clock.now()) / 60_000)) });
    const msg = store.add({
      id: randomHex(12),
      requestId: session.requestId,
      to: mobile,
      channel: voice ? 'voice' : 'sms',
      provider: 'msg91',
      kind: 'otp-retry',
      body,
      otp: session.otp,
      templateId: session.templateId,
      status: 'submitted',
    });
    publishMessage(ctx, msg);
    scheduleDelivery(ctx, store, msg);
    return reply.send({ type: 'success', message: 'retry send successfully' });
  };

  app.get(p('/api/v5/otp/retry'), retry);
  app.post(p('/api/v5/otp/retry'), retry);

  const flow = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = asRecord(req.body);
    const recipients = Array.isArray(body.recipients) ? (body.recipients as unknown[]).map(asRecord) : [];
    const firstMobile = toE164(asString(recipients[0]?.mobiles));
    const fault = await gate(ctx, { targets: [firstMobile], credentialOk: allowed(config.msg91Authkeys, authkeyOf(req.headers, asRecord(req.query)), ctx.strict) });
    if (fault) return faultReply(reply, fault);
    const templateId = asString(body.template_id) ?? asString(body.flow_id);
    if (!templateId) return reply.status(400).send({ type: 'error', message: 'template_id is required' });
    if (!recipients.length) return reply.status(400).send({ type: 'error', message: 'recipients are required' });
    const requestId = randomHex(12);
    const created: Message[] = [];
    for (const r of recipients) {
      const mobiles = String(r.mobiles ?? '')
        .split(',')
        .map((m) => toE164(m))
        .filter(Boolean);
      for (const mobile of mobiles) {
        if (dltRejected(ctx, mobile, templateId, config.dltTemplateIds)) {
          return reply.status(400).send({ type: 'error', message: 'Template content does not match the DLT approved template', code: '418' });
        }
        const tpl = config.msg91Templates[templateId] ?? (r.otp !== undefined ? DEFAULT_OTP_TEXT : Object.entries(r).filter(([k]) => k !== 'mobiles').map(([k, v]) => `${k}: ${String(v)}`).join('\n'));
        const msg = store.add({
          id: `${requestId}-${created.length}`,
          requestId,
          to: mobile,
          from: asString(body.sender) ?? 'VELVETC',
          channel: 'sms',
          provider: 'msg91',
          kind: 'flow',
          body: renderTemplate(tpl, { ...r, minutes: r.minutes ?? config.otpExpiryMinutes }),
          otp: asString(r.otp) ?? asString(r.OTP) ?? asString(r.var1) ?? asString(r.VAR1),
          templateId,
          dltTemplateId: templateId,
          status: 'submitted',
          meta: { short_url: body.short_url, vars: r },
        });
        created.push(msg);
        publishMessage(ctx, msg);
        scheduleDelivery(ctx, store, msg);
      }
    }
    return reply.send({ type: 'success', message: requestId });
  };

  app.post(p('/api/v5/flow'), flow);
  app.post(p('/api/v5/flow/'), flow);

  const whatsapp = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = asRecord(req.body);
    const payload = asRecord(body.payload);
    const template = asRecord(payload.template ?? body.template);
    const toAndComponents = Array.isArray(template.to_and_components) ? (template.to_and_components as unknown[]).map(asRecord) : [];
    const targets: { to: string; values: string[] }[] = [];
    if (toAndComponents.length) {
      for (const tc of toAndComponents) {
        const comps = asRecord(tc.components);
        const values = Object.keys(comps)
          .filter((k) => k.startsWith('body'))
          .sort()
          .map((k) => String(asRecord(comps[k]).value ?? ''));
        const buttonValue = Object.keys(comps)
          .filter((k) => k.startsWith('button'))
          .map((k) => String(asRecord(comps[k]).value ?? ''))[0];
        for (const to of Array.isArray(tc.to) ? (tc.to as unknown[]) : [tc.to]) targets.push({ to: toE164(asString(to)), values: values.length ? values : buttonValue ? [buttonValue] : [] });
      }
    } else {
      const comps = Array.isArray(template.components) ? (template.components as unknown[]).map(asRecord) : [];
      const values = comps.filter((c) => c.type === 'body').flatMap((c) => (Array.isArray(c.parameters) ? (c.parameters as unknown[]).map((x) => String(asRecord(x).text ?? '')) : []));
      targets.push({ to: toE164(asString(body.recipient_number ?? payload.to)), values });
    }
    const first = targets[0]?.to;
    const fault = await gate(ctx, { targets: [first], credentialOk: allowed(config.msg91Authkeys, authkeyOf(req.headers, asRecord(req.query)), ctx.strict) });
    if (fault) return faultReply(reply, fault);
    if (!targets.length || !first) return reply.status(400).send({ status: 'fail', hasError: true, errors: 'Recipient number is required' });
    const templateName = asString(template.name) ?? 'otp';
    const requestId = randomHex(12);
    for (const t of targets) {
      const wa = notOnWhatsApp(ctx, t.to);
      if (wa.hit && wa.mode === 'sync') {
        ctx.hub.publish({ type: 'message', upstream: 'msg91', phone: t.to, summary: `MSG91 WhatsApp rejected: ${t.to} not on WhatsApp` });
        return reply.status(400).send({ status: 'fail', hasError: true, errors: `${t.to.replace(/\D/g, '')} is not a valid WhatsApp user`, code: 1002 });
      }
      const otp = t.values[0];
      const tpl = config.msg91Templates[templateName] ?? DEFAULT_WA_AUTH_TEXT;
      const msg = store.add({
        id: `${requestId}-${t.to.replace(/\D/g, '')}`,
        requestId,
        to: t.to,
        from: asString(body.integrated_number),
        channel: 'whatsapp',
        provider: 'msg91',
        kind: 'wa-template',
        body: renderTemplate(tpl, Object.fromEntries(t.values.map((v, i) => [String(i + 1), v]))),
        otp,
        templateName,
        buttons: ['Copy code'],
        status: 'submitted',
      });
      publishMessage(ctx, msg);
      scheduleDelivery(ctx, store, msg, wa.hit ? { failWith: { code: 1002, reason: 'Number does not exist on WhatsApp' } } : {});
    }
    return reply.send({ status: 'success', hasError: false, data: 'Message sent successfully', request_id: requestId });
  };

  for (const path of ['/api/v5/whatsapp/whatsapp-outbound-message', '/api/v5/whatsapp/whatsapp-outbound-message/', '/api/v5/whatsapp/whatsapp-outbound-message/bulk', '/api/v5/whatsapp/whatsapp-outbound-message/bulk/']) {
    app.post(p(path), whatsapp);
  }
}
