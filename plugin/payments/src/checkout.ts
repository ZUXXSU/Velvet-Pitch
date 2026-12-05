import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { body, header, origin, params, query, razorpaySecretForKey, requestOrigin, type Ctx } from './context.js';
import type { CashfreePgService } from './providers/cashfree-pg.js';
import type { VrsService } from './providers/cashfree-vrs.js';
import type { RazorpayService } from './providers/razorpay.js';
import { RzpBad } from './providers/razorpay.js';
import { inr, int, obj, str, toPaise, type Json } from './util.js';
import { aadhaarXml, digilockerPage, hostedCheckoutPage, resultPage } from './web/pages.js';
import { cashfreeFailReasons, cashfreeShim, razorpayFailReasons, razorpayShim } from './web/shims.js';

export interface CheckoutDeps {
  razorpay: RazorpayService;
  cashfree: CashfreePgService;
  vrs: VrsService;
}

function html(reply: FastifyReply, status: number, page: string): FastifyReply {
  reply.request.responseText = `[html ${page.length} bytes]`;
  return reply.code(status).header('cache-control', 'no-store').type('text/html; charset=utf-8').send(page);
}

function json(reply: FastifyReply, status: number, payload: unknown): FastifyReply {
  const text = JSON.stringify(payload);
  reply.request.responseText = text;
  return reply.code(status).header('cache-control', 'no-store').type('application/json; charset=utf-8').send(text);
}

function js(reply: FastifyReply, source: string): FastifyReply {
  reply.request.responseText = `[javascript ${source.length} bytes]`;
  return reply.code(200).header('cache-control', 'no-store').header('access-control-allow-origin', '*').type('application/javascript; charset=utf-8').send(source);
}

function scriptOrigin(ctx: Ctx, req: FastifyRequest): string {
  return ctx.cfg.publicBase ?? requestOrigin(req);
}

function bracketFields(b: Json): Json {
  const out: Json = {};
  for (const [k, v] of Object.entries(b)) {
    const m = /^([^[\]]+)\[([^[\]]+)\]$/.exec(k);
    if (m) {
      const parent = obj(out[m[1]]);
      parent[m[2]] = v;
      out[m[1]] = parent;
    } else out[k] = v;
  }
  return out;
}

export function registerCheckout(app: FastifyInstance, ctx: Ctx, deps: CheckoutDeps): void {
  const { razorpay, cashfree, vrs } = deps;
  const merchant = ctx.cfg.merchantName;

  app.get('/v1/checkout.js', (req, reply) => js(reply, razorpayShim(scriptOrigin(ctx, req))));
  app.get('/js/v3/cashfree.js', (req, reply) => js(reply, cashfreeShim(scriptOrigin(ctx, req))));
  app.get('/js/v3/cashfree.sandbox.js', (req, reply) => js(reply, cashfreeShim(scriptOrigin(ctx, req))));

  app.get('/_checkout/razorpay/preview', (req, reply) => {
    const q = query(req);
    if (!razorpaySecretForKey(ctx, q.key)) {
      return json(reply, 200, { ok: false, error: { code: 'BAD_REQUEST_ERROR', description: 'The api key provided is invalid' }, merchant });
    }
    if (q.order_id) {
      const o = razorpay.order(q.order_id);
      if (!o) return json(reply, 200, { ok: false, error: { code: 'BAD_REQUEST_ERROR', description: 'The id provided does not exist' }, merchant });
      if (o.status === 'paid') return json(reply, 200, { ok: false, amount: o.amount, currency: o.currency, error: { code: 'BAD_REQUEST_ERROR', description: 'Order has already been paid' }, merchant });
      return json(reply, 200, { ok: true, amount: o.amount_due ?? o.amount, currency: o.currency, status: o.status, receipt: o.receipt, merchant });
    }
    const amount = int(q.amount);
    if (!amount || amount < 100) return json(reply, 200, { ok: false, error: { code: 'BAD_REQUEST_ERROR', description: 'The amount must be atleast INR 1.00' }, merchant });
    return json(reply, 200, { ok: true, amount, currency: q.currency ?? 'INR', merchant });
  });

  app.post('/_checkout/razorpay/pay', (req, reply) => {
    const b = body(req);
    const key = str(b.key);
    req.credential = key;
    if (!razorpaySecretForKey(ctx, key)) {
      return json(reply, 200, { ok: false, error: { code: 'BAD_REQUEST_ERROR', description: 'The api key provided is invalid', source: 'NA', step: 'NA', reason: 'NA', metadata: {} } });
    }
    let orderId = str(b.order_id);
    let standalone = false;
    if (!orderId) {
      try {
        const o = razorpay.createOrder({ amount: int(b.amount), currency: str(b.currency) ?? 'INR', payment_capture: 1 }, key);
        orderId = String(o.id);
        standalone = true;
      } catch (e) {
        if (e instanceof RzpBad) return json(reply, 200, { ok: false, error: { code: 'BAD_REQUEST_ERROR', description: e.message, source: 'business', step: 'payment_initiation', reason: 'input_validation_failed', metadata: {} } });
        throw e;
      }
    }
    const r = razorpay.pay(orderId, b, key, { description: str(b.description) });
    if (!r.ok) {
      req.scenario = r.dismissed ? 'dismissed' : 'failed';
      return json(reply, 200, { ok: false, dismissed: r.dismissed === true, error: r.error });
    }
    req.scenario = r.pending ? 'pending' : 'success';
    const handler = standalone ? { razorpay_payment_id: r.handler.razorpay_payment_id } : r.handler;
    return json(reply, 200, { ok: true, pending: r.pending, handler });
  });

  const rzpLinkPage = (req: FastifyRequest, reply: FastifyReply, error?: string) => {
    const id = params(req).id;
    const link = ctx.store.get('rzp_link', id);
    if (!link) return html(reply, 404, resultPage('bad', 'Link not found', 'This payment link does not exist.'));
    if (link.status === 'paid') {
      return html(reply, 200, resultPage('ok', 'Already paid', 'This payment link has been paid.', [['Amount', inr(Number(link.amount))], ['Link', id]]));
    }
    if (link.status !== 'created' && link.status !== 'partially_paid') {
      return html(reply, 410, resultPage('bad', `Link ${String(link.status)}`, `This payment link is ${String(link.status)}.`, [['Link', id]]));
    }
    const customer = obj(link.customer);
    return html(
      reply,
      200,
      hostedCheckoutPage({
        title: `Pay ${merchant}`,
        brand: 'razorpay',
        brandLabel: 'Razorpay Payment Link',
        merchant,
        description: String(link.description ?? ''),
        amountPaise: Number(link.amount) - Number(link.amount_paid ?? 0),
        currency: String(link.currency ?? 'INR'),
        reference: String(link.reference_id || id),
        badge: str(customer.name),
        actionUrl: `${origin(ctx, req)}/_checkout/razorpay/link/${encodeURIComponent(id)}/pay`,
        failReasons: razorpayFailReasons(),
        defaults: { vpa: 'success@razorpay', vpaHint: 'success@razorpay succeeds, failure@razorpay fails', card: '4100280000001007' },
        initialError: error,
      }),
    );
  };
  app.get('/_checkout/razorpay/link/:id', (req, reply) => rzpLinkPage(req, reply));
  app.post('/_checkout/razorpay/link/:id/pay', (req, reply) => {
    const id = params(req).id;
    const out = razorpay.payLink(id, { ...body(req), email: str(obj(ctx.store.get('rzp_link', id)?.customer).email), contact: str(obj(ctx.store.get('rzp_link', id)?.customer).contact) });
    const r = out.result;
    if (!r.ok) return json(reply, 200, { ok: false, dismissed: r.dismissed === true, error: r.error });
    if (out.redirect) return json(reply, 200, { ok: true, message: r.pending ? 'Payment pending' : 'Payment successful', redirect: out.redirect });
    const qs = new URLSearchParams({
      status: r.pending ? 'pending' : 'paid',
      title: r.pending ? 'Payment pending' : 'Payment successful',
      payment_id: String(r.payment.id),
      link_id: id,
      amount: String(r.payment.amount),
    });
    return json(reply, 200, { ok: true, message: 'Payment successful', redirect: `${origin(ctx, req)}/_checkout/result?${qs.toString()}` });
  });

  const embedded = (req: FastifyRequest, reply: FastifyReply) => {
    const b = bracketFields({ ...query(req), ...body(req) });
    const key = str(b.key_id) ?? str(b.key);
    if (!razorpaySecretForKey(ctx, key)) return html(reply, 400, resultPage('bad', 'Invalid key', 'The api key provided is invalid.'));
    const orderId = str(b.order_id);
    if (!orderId) return html(reply, 400, resultPage('bad', 'Order required', 'order_id is required for hosted checkout.'));
    const o = razorpay.order(orderId);
    if (!o) return html(reply, 400, resultPage('bad', 'Order not found', 'The id provided does not exist.'));
    const prefill = obj(b.prefill);
    return html(
      reply,
      200,
      hostedCheckoutPage({
        title: `Pay ${str(b.name) ?? merchant}`,
        brand: 'razorpay',
        brandLabel: 'Razorpay Hosted Checkout',
        merchant: str(b.name) ?? merchant,
        description: str(b.description),
        amountPaise: Number(o.amount_due ?? o.amount),
        currency: String(o.currency ?? 'INR'),
        reference: orderId,
        actionUrl: `${origin(ctx, req)}/_checkout/razorpay/embedded/pay`,
        extra: { key_id: key, order_id: orderId, callback_url: str(b.callback_url) ?? '', cancel_url: str(b.cancel_url) ?? '', email: str(prefill.email), contact: str(prefill.contact) },
        cancelUrl: str(b.cancel_url),
        failReasons: razorpayFailReasons(),
        defaults: { vpa: str(prefill.vpa) ?? 'success@razorpay', vpaHint: 'success@razorpay succeeds, failure@razorpay fails', card: '4100280000001007' },
        initialError: o.status === 'paid' ? 'Order has already been paid' : undefined,
      }),
    );
  };
  app.get('/v1/checkout/embedded', embedded);
  app.post('/v1/checkout/embedded', embedded);

  app.post('/_checkout/razorpay/embedded/pay', (req, reply) => {
    const b = body(req);
    const key = str(b.key_id);
    const orderId = str(b.order_id) ?? '';
    const callback = str(b.callback_url);
    const cancel = str(b.cancel_url);
    const r = razorpay.pay(orderId, b, key, {});
    if (r.ok) {
      if (callback) return json(reply, 200, { ok: true, form: { url: callback, method: 'POST', fields: r.handler } });
      const qs = new URLSearchParams({ status: 'paid', title: 'Payment successful', payment_id: r.handler.razorpay_payment_id, order_id: orderId });
      return json(reply, 200, { ok: true, redirect: `${origin(ctx, req)}/_checkout/result?${qs.toString()}` });
    }
    if (r.dismissed) return json(reply, 200, { ok: false, dismissed: true, redirect: cancel, error: r.error });
    const err = obj(r.error);
    if (callback) {
      return json(reply, 200, {
        ok: false,
        error: r.error,
        form: {
          url: callback,
          method: 'POST',
          fields: {
            'error[code]': err.code,
            'error[description]': err.description,
            'error[source]': err.source,
            'error[step]': err.step,
            'error[reason]': err.reason,
            'error[metadata]': JSON.stringify(err.metadata ?? {}),
          },
        },
      });
    }
    return json(reply, 200, { ok: false, error: r.error });
  });

  const cfSessionInfo = (sid: string): { ok: boolean; error?: { code: string; message: string; type: string }; [k: string]: unknown } => {
    const o = cashfree.orderBySession(sid);
    if (!o) return { ok: false, merchant, error: { code: 'payment_session_id_invalid', message: 'payment_session_id is not present or is invalid', type: 'request_failed' } };
    const base = {
      merchant,
      order_id: o.order_id,
      amount_paise: toPaise(Number(o.order_amount) - Number(o._amount_paid ?? 0)),
      currency: o.order_currency,
      order_note: o.order_note,
      order_status: o.order_status,
      customer: { name: obj(o.customer_details).customer_name ?? null, phone: obj(o.customer_details).customer_phone ?? null },
      return_url: cashfree.returnUrl(o) ?? null,
    };
    if (o.order_status !== 'ACTIVE') return { ok: false, ...base, error: { code: 'order_not_active', message: `order is ${String(o.order_status)}`, type: 'invalid_request_error' } };
    return { ok: true, ...base };
  };

  app.get('/_checkout/cashfree/session', (req, reply) => json(reply, 200, cfSessionInfo(query(req).payment_session_id ?? '')));

  app.post('/_checkout/cashfree/pay', (req, reply) => {
    const b = body(req);
    const sid = str(b.payment_session_id) ?? str(b.paymentSessionId) ?? '';
    const r = cashfree.pay(sid, b);
    req.scenario = r.ok ? (r.pending ? 'pending' : 'success') : r.dismissed ? 'dismissed' : 'failed';
    return json(reply, 200, {
      ok: r.ok,
      pending: r.pending === true,
      dismissed: r.dismissed === true,
      message: r.message,
      order_id: r.order?.order_id,
      cf_payment_id: r.payment?.cf_payment_id,
      return_url: r.returnUrl ?? null,
      error: r.error,
    });
  });

  app.get('/_checkout/cashfree/session/:sid', (req, reply) => {
    const sid = params(req).sid;
    const info = cfSessionInfo(sid);
    const amount = 'amount_paise' in info ? Number(info.amount_paise) : 0;
    return html(
      reply,
      info.ok ? 200 : 400,
      hostedCheckoutPage({
        title: `Pay ${merchant}`,
        brand: 'cashfree',
        brandLabel: 'Cashfree Hosted Checkout',
        merchant,
        description: 'order_note' in info ? String(info.order_note ?? '') : '',
        amountPaise: amount,
        currency: 'currency' in info ? String(info.currency ?? 'INR') : 'INR',
        reference: 'order_id' in info ? String(info.order_id ?? '') : '',
        actionUrl: `${origin(ctx, req)}/_checkout/cashfree/session/${encodeURIComponent(sid)}/pay`,
        failReasons: cashfreeFailReasons(),
        defaults: { vpa: 'testsuccess@gocash', vpaHint: 'testsuccess@gocash succeeds, testfailure@gocash fails', card: '4706131211212123', expiry: '03 / 28', cvv: '123' },
        initialError: info.ok ? undefined : info.error?.message,
      }),
    );
  });

  app.post('/_checkout/cashfree/session/:sid/pay', (req, reply) => {
    const sid = params(req).sid;
    const r = cashfree.pay(sid, body(req));
    const fallback = (status: string, title: string) =>
      `${origin(ctx, req)}/_checkout/result?${new URLSearchParams({ status, title, order_id: String(r.order?.order_id ?? ''), cf_payment_id: String(r.payment?.cf_payment_id ?? '') }).toString()}`;
    if (r.ok) return json(reply, 200, { ok: true, message: r.message, redirect: r.returnUrl ?? fallback(r.pending ? 'pending' : 'paid', r.pending ? 'Payment pending' : 'Payment successful') });
    if (r.dismissed) return json(reply, 200, { ok: false, dismissed: true, error: r.error });
    return json(reply, 200, { ok: false, error: r.error, redirect: r.returnUrl ?? fallback('failed', 'Payment failed') });
  });

  app.get('/_checkout/cashfree/link/:id', (req, reply) => {
    const id = params(req).id;
    const link = ctx.store.get('cf_link', id);
    if (!link) return html(reply, 404, resultPage('bad', 'Link not found', 'This payment link does not exist.'));
    if (link.link_status === 'PAID') return html(reply, 200, resultPage('ok', 'Already paid', 'This payment link has been paid.', [['Amount', inr(toPaise(Number(link.link_amount)))], ['Link', id]]));
    if (link.link_status !== 'ACTIVE' && link.link_status !== 'PARTIALLY_PAID') {
      return html(reply, 410, resultPage('bad', `Link ${String(link.link_status).toLowerCase()}`, `This payment link is ${String(link.link_status).toLowerCase()}.`, [['Link', id]]));
    }
    return html(
      reply,
      200,
      hostedCheckoutPage({
        title: `Pay ${merchant}`,
        brand: 'cashfree',
        brandLabel: 'Cashfree Payment Link',
        merchant,
        description: String(link.link_purpose ?? ''),
        amountPaise: toPaise(Number(link.link_amount) - Number(link.link_amount_paid ?? 0)),
        currency: String(link.link_currency ?? 'INR'),
        reference: id,
        badge: str(obj(link.customer_details).customer_name),
        actionUrl: `${origin(ctx, req)}/_checkout/cashfree/link/${encodeURIComponent(id)}/pay`,
        failReasons: cashfreeFailReasons(),
        defaults: { vpa: 'testsuccess@gocash', vpaHint: 'testsuccess@gocash succeeds, testfailure@gocash fails', card: '4706131211212123', expiry: '03 / 28', cvv: '123' },
      }),
    );
  });

  app.post('/_checkout/cashfree/link/:id/pay', (req, reply) => {
    const id = params(req).id;
    const r = cashfree.payLink(id, body(req), origin(ctx, req));
    const fallback = (status: string, title: string) =>
      `${origin(ctx, req)}/_checkout/result?${new URLSearchParams({ status, title, link_id: id, order_id: String(r.order?.order_id ?? '') }).toString()}`;
    if (r.ok) return json(reply, 200, { ok: true, message: r.message, redirect: r.returnUrl ?? fallback(r.pending ? 'pending' : 'paid', r.pending ? 'Payment pending' : 'Payment successful') });
    if (r.dismissed) return json(reply, 200, { ok: false, dismissed: true, error: r.error });
    return json(reply, 200, { ok: false, error: r.error });
  });

  app.get('/_checkout/result', (req, reply) => {
    const q = query(req);
    const status = q.status ?? 'info';
    const kind = status === 'paid' || status === 'success' ? 'ok' : status === 'failed' ? 'bad' : 'info';
    const details: Array<[string, string]> = [];
    for (const k of ['payment_id', 'cf_payment_id', 'order_id', 'link_id']) if (q[k]) details.push([k.replace(/_/g, ' '), q[k]]);
    if (q.amount && int(q.amount) !== undefined) details.push(['amount', inr(Number(q.amount))]);
    return html(reply, 200, resultPage(kind, q.title ?? 'Done', kind === 'ok' ? 'You can close this window now.' : kind === 'bad' ? 'The payment did not go through.' : 'We will confirm the status shortly.', details));
  });

  const consent = (req: FastifyRequest, reply: FastifyReply, error?: string, values?: Record<string, string>) => {
    const s = vrs.byReference(params(req).ref);
    if (!s) return html(reply, 404, resultPage('bad', 'Request not found', 'This DigiLocker request does not exist.'));
    return html(
      reply,
      200,
      digilockerPage({
        reference: String(s.reference_id),
        verificationId: String(s.verification_id),
        documents: (s.document_requested as string[]) ?? ['AADHAAR'],
        status: String(s.status),
        merchant,
        error,
        values,
      }),
    );
  };
  app.get('/_checkout/digilocker/:ref', (req, reply) => consent(req, reply));
  app.post('/_checkout/digilocker/:ref', (req, reply) => {
    const s = vrs.byReference(params(req).ref);
    if (!s) return html(reply, 404, resultPage('bad', 'Request not found', 'This DigiLocker request does not exist.'));
    const b = body(req);
    const raw = str(b.decision) ?? 'allow';
    const decision = raw === 'deny' ? 'deny' : raw === 'expire' ? 'expire' : 'allow';
    const values = { mobile: str(b.mobile) ?? '', name: str(b.name) ?? '', dob: str(b.dob) ?? '', gender: str(b.gender) ?? 'M', aadhaarLast4: str(b.aadhaarLast4) ?? '' };
    const out = vrs.decide(String(s.verification_id), { decision, ...values });
    if (out.error && !out.redirect) return consent(req, reply, out.error, values);
    if (out.redirect) {
      reply.request.responseText = `[redirect ${out.redirect}]`;
      return reply.code(303).header('location', out.redirect).send();
    }
    return html(reply, 200, resultPage(decision === 'allow' ? 'ok' : 'bad', `DigiLocker ${String(out.session.status).toLowerCase()}`, 'You can close this window now.'));
  });
  app.get('/_checkout/digilocker/:ref/aadhaar.xml', (req, reply) => {
    const s = vrs.byReference(params(req).ref);
    if (!s || s.status !== 'AUTHENTICATED') return reply.code(404).type('text/plain').send('not found');
    const u = obj(s.user_details);
    return reply
      .code(200)
      .type('application/xml; charset=utf-8')
      .send(aadhaarXml(String(s.reference_id), String(u.name ?? ''), String(u.dob ?? ''), String(u.gender ?? ''), String(s._aadhaar_last4 ?? '1234')));
  });

  app.options('/_checkout/*', (req, reply) => {
    reply.request.responseText = '';
    return reply
      .code(204)
      .header('access-control-allow-origin', header(req, 'origin') ?? '*')
      .header('access-control-allow-methods', 'GET, POST, OPTIONS')
      .header('access-control-allow-headers', header(req, 'access-control-request-headers') ?? 'content-type')
      .header('access-control-max-age', '600')
      .send();
  });
}
