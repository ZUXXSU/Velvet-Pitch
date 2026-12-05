import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { body, cfLegacy, params, query, type Ctx } from '../context.js';
import { amountPaymentOutcome } from '../scenarios.js';
import { digits, int, istIso, obj, str, toRupees, type Json } from '../util.js';
import { checkBearer, issueToken, verifyToken } from './cf-legacy.js';
import { normalizePhone } from './cashfree-pg.js';

const PROVIDER = 'cashfree_autocollect';
const SCOPE = 'autocollect';

export class AcBad extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function paymentTime(ms: number): string {
  return istIso(ms).slice(0, 19).replace('T', ' ');
}

export class AutoCollectService {
  constructor(private readonly ctx: Ctx) {}

  va(id: string): Json | undefined {
    return this.ctx.store.get('cf_va', id);
  }

  createVa(b: Json): Json {
    const id = str(b.vAccountId);
    if (!id) throw new AcBad(422, 'vAccountId is a required parameter');
    if (!/^[A-Za-z0-9]{3,30}$/.test(id)) throw new AcBad(422, 'vAccountId should be alphanumeric with length between 3 and 30');
    const name = str(b.name);
    if (!name) throw new AcBad(422, 'name is a required parameter');
    const phoneRaw = str(b.phone);
    if (!phoneRaw) throw new AcBad(422, 'phone is a required parameter');
    const phone = normalizePhone(phoneRaw);
    if (!phone) throw new AcBad(422, 'phone is invalid');
    const email = str(b.email);
    if (!email) throw new AcBad(422, 'email is a required parameter');
    if (this.va(id)) throw new AcBad(409, 'Virtual Account Id already exists');
    const va: Json = {
      vAccountId: id,
      virtualAccountNumber: `808081CF${id.toUpperCase()}`,
      ifsc: 'YESB0CMSNOC',
      name,
      phone,
      email,
      status: 'ACTIVE',
      remitterAccount: str(b.remitterAccount) ?? null,
      remitterIfsc: str(b.remitterIfsc) ?? null,
      notifGroup: str(b.notifGroup) ?? 'DEFAULT',
      amountCollected: 0,
      createdOn: paymentTime(this.ctx.clock.now()),
    };
    this.ctx.store.put('cf_va', id, va, { provider: PROVIDER });
    return va;
  }

  setStatus(id: string, status: string): Json {
    const va = this.va(id);
    if (!va) throw new AcBad(404, 'Virtual Account does not exist');
    if (status !== 'ACTIVE' && status !== 'INACTIVE') throw new AcBad(422, 'status should be ACTIVE or INACTIVE');
    va.status = status;
    return this.ctx.store.put('cf_va', id, va, { provider: PROVIDER });
  }

  credit(id: string, b: Json): Json {
    const va = this.va(id);
    if (!va) throw new AcBad(404, 'Virtual Account does not exist');
    if (va.status !== 'ACTIVE') throw new AcBad(400, 'Virtual Account is not active');
    const paise = int(b.amount) ?? 0;
    if (paise < 100) throw new AcBad(422, 'amount must be at least 100 paise');
    if (str(va.remitterAccount) && str(b.remitterAccount) && va.remitterAccount !== b.remitterAccount) {
      throw new AcBad(400, 'Remitter account does not match the allowed remitter for this virtual account');
    }
    const flow = amountPaymentOutcome(paise);
    const now = this.ctx.clock.now();
    const payment: Json = {
      referenceId: Number(digits(8)),
      utr: str(b.utr) ?? `${(str(b.mode) ?? 'NEFT').toUpperCase() === 'IMPS' ? '' : 'N'}${digits(12)}`,
      creditRefNo: digits(10),
      remitterAccount: str(b.remitterAccount) ?? str(va.remitterAccount) ?? '50200012345678',
      remitterName: str(b.remitterName) ?? 'Brand Payer Pvt Ltd',
      remitterIfsc: str(b.remitterIfsc) ?? str(va.remitterIfsc) ?? 'HDFC0000001',
      amount: toRupees(paise),
      paymentTime: paymentTime(now),
      vAccountId: id,
      vAccountNumber: va.virtualAccountNumber,
      email: va.email,
      phone: va.phone,
      isVpa: false,
    };
    this.ctx.store.put('cf_va_payment', String(payment.referenceId), payment, { provider: PROVIDER, parentId: id });
    va.amountCollected = Math.round((Number(va.amountCollected ?? 0) + toRupees(paise)) * 100) / 100;
    this.ctx.store.put('cf_va', id, va, { provider: PROVIDER });
    this.ctx.webhooks.form(
      'cashfree_autocollect',
      'AMOUNT_COLLECTED',
      {
        vAccountId: id,
        virtualVpaId: '',
        isVpa: 'false',
        amount: toRupees(paise).toFixed(2),
        reference_id: String(payment.referenceId),
        utr: String(payment.utr),
        creditRefNo: String(payment.creditRefNo),
        remitterAccount: String(payment.remitterAccount),
        remitterName: String(payment.remitterName),
        remitterIfsc: String(payment.remitterIfsc),
        email: String(va.email ?? ''),
        phone: String(va.phone ?? ''),
        paymentTime: String(payment.paymentTime),
      },
      { entityType: 'cf_va', entityId: id, suppress: flow === 'no_webhook', faults: flow === 'duplicate_webhook' ? ['duplicate'] : [] },
    );
    return payment;
  }
}

export function registerAutoCollect(app: FastifyInstance, ctx: Ctx): AutoCollectService {
  const svc = new AutoCollectService(ctx);
  const pair = { id: ctx.cfg.credentials.cashfreeAutoCollect.clientId, secret: ctx.cfg.credentials.cashfreeAutoCollect.clientSecret };

  ctx.transitions.register('cf_va', 'credit', (id, b) => svc.credit(id, { amount: b.amount ?? 100000, ...b }));
  ctx.transitions.register('cf_va', 'deactivate', (id) => svc.setStatus(id, 'INACTIVE'));
  ctx.transitions.register('cf_va', 'activate', (id) => svc.setStatus(id, 'ACTIVE'));

  type H = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown;
  const ac = (fn: H): H => async (req, reply) => {
    if (!checkBearer(ctx, req, reply, SCOPE)) return reply;
    try {
      return await fn(req, reply);
    } catch (e) {
      if (e instanceof AcBad) return cfLegacy(reply, e.status, String(e.status), e.message);
      throw e;
    }
  };

  app.post('/cac/v1/authorize', (req, reply) => issueToken(ctx, req, reply, SCOPE, pair));
  app.post('/cac/v1/verifyToken', (req, reply) => verifyToken(ctx, req, reply, SCOPE));

  app.post('/cac/v1/createVA', ac((req, reply) => {
    const va = svc.createVa(body(req));
    return cfLegacy(reply, 200, '200', 'Virtual account created successfully', { accountNumber: va.virtualAccountNumber, ifsc: va.ifsc });
  }));

  app.get('/cac/v1/va/:vAccountId', ac((req, reply) => {
    const va = svc.va(params(req).vAccountId);
    if (!va) throw new AcBad(404, 'Virtual Account does not exist');
    return cfLegacy(reply, 200, '200', 'Details of Virtual Account', va);
  }));

  app.get('/cac/v1/allVA', ac((req, reply) => {
    const q = query(req);
    const max = Math.min(Math.max(Number(q.maxReturn ?? 100) || 100, 1), 500);
    return cfLegacy(reply, 200, '200', 'List of Virtual Accounts', { vAccounts: ctx.store.list('cf_va').slice(0, max), isLastPage: true });
  }));

  app.get('/cac/v1/payments/:vAccountId', ac((req, reply) => {
    const id = params(req).vAccountId;
    if (!svc.va(id)) throw new AcBad(404, 'Virtual Account does not exist');
    const q = query(req);
    const max = Math.min(Math.max(Number(q.maxReturn ?? 100) || 100, 1), 500);
    return cfLegacy(reply, 200, '200', 'Payments for Virtual Account', { payments: ctx.store.list('cf_va_payment', (p) => p.vAccountId === id).slice(0, max), isLastPage: true });
  }));

  app.get('/cac/v1/payments', ac((req, reply) => {
    const q = query(req);
    const max = Math.min(Math.max(Number(q.maxReturn ?? 100) || 100, 1), 500);
    return cfLegacy(reply, 200, '200', 'List of payments', { payments: ctx.store.list('cf_va_payment').slice(0, max), isLastPage: true });
  }));

  app.post('/cac/v1/changeVAStatus', ac((req, reply) => {
    const b = body(req);
    const id = str(b.vAccountId);
    if (!id) throw new AcBad(422, 'vAccountId is a required parameter');
    svc.setStatus(id, String(b.status ?? ''));
    return cfLegacy(reply, 200, '200', 'Virtual account status updated');
  }));

  app.post('/cac/v1/editVA/:vAccountId', ac((req, reply) => {
    const id = params(req).vAccountId;
    const va = svc.va(id);
    if (!va) throw new AcBad(404, 'Virtual Account does not exist');
    const b = obj(body(req));
    for (const k of ['name', 'email', 'remitterAccount', 'remitterIfsc', 'notifGroup']) if (str(b[k])) va[k] = str(b[k]);
    if (str(b.phone)) va.phone = normalizePhone(b.phone) ?? va.phone;
    ctx.store.put('cf_va', id, va, { provider: PROVIDER });
    return cfLegacy(reply, 200, '200', 'Virtual account updated successfully');
  }));

  return svc;
}
