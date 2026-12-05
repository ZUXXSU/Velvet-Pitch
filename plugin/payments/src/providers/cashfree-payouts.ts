import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { body, cashfreeHeaderAuth, cfError, cfLegacy, header, query, sendCf, type Ctx } from '../context.js';
import { amountPayoutOutcome, bankOutcome, type PayoutOutcome } from '../scenarios.js';
import { digits, numeric, obj, sleep, str, toPaise, toRupees, utcIso, type Json } from '../util.js';
import { evaluateBank } from './bank.js';
import { checkBearer, issueToken, verifyToken } from './cf-legacy.js';
import { CfBad } from './cashfree-pg.js';
import { IFSC_RE, VPA_RE } from './common.js';

const PROVIDER = 'cashfree_payouts';
const SCOPE = 'payout';
const MODES = ['banktransfer', 'imps', 'neft', 'rtgs', 'upi', 'paytm', 'amazonpay', 'card', 'cardupi'];

const FAILURES: Record<string, { code: string; description: string }> = {
  insufficient_funds: { code: 'INSUFFICIENT_BALANCE', description: 'Insufficient balance in the fund source.' },
  invalid_ifsc: { code: 'INVALID_IFSC_FAIL', description: 'The IFSC code provided is invalid.' },
  invalid_account: { code: 'INVALID_ACCOUNT_FAIL', description: 'The beneficiary bank account number is invalid.' },
  bank_failure: { code: 'BENEFICIARY_BANK_OFFLINE', description: 'The beneficiary bank is offline. Please retry after some time.' },
  vpa_failure: { code: 'INVALID_VPA', description: 'The beneficiary VPA is invalid.' },
};

function charge(amountRupees: number, mode: string): { charge: number; tax: number } {
  const c = mode === 'neft' || mode === 'rtgs' ? 1.75 : amountRupees <= 1000 ? 2.5 : amountRupees <= 25000 ? 5 : 10;
  return { charge: c, tax: Math.round(c * 0.18 * 100) / 100 };
}

export class CashfreePayoutsService {
  constructor(private readonly ctx: Ctx) {}

  private now(): number {
    return this.ctx.clock.now();
  }

  beneficiary(id: string): Json | undefined {
    return this.ctx.store.get('cf_beneficiary', id);
  }

  createBeneficiary(b: Json): Json {
    const id = str(b.beneficiary_id);
    if (!id) throw new CfBad(400, 'beneficiary_id : is missing in the request', 'beneficiary_id_missing');
    if (!/^[A-Za-z0-9_|-]{1,50}$/.test(id)) throw new CfBad(400, 'beneficiary_id : invalid value provided', 'beneficiary_id_invalid');
    const name = str(b.beneficiary_name);
    if (!name) throw new CfBad(400, 'beneficiary_name : is missing in the request', 'beneficiary_name_missing');
    if (!/^[A-Za-z .]{1,100}$/.test(name)) throw new CfBad(400, 'beneficiary_name : should contain only alphabets, spaces and dots', 'beneficiary_name_invalid');
    const inst = obj(b.beneficiary_instrument_details);
    const acc = str(inst.bank_account_number);
    const ifsc = str(inst.bank_ifsc)?.toUpperCase();
    const vpa = str(inst.vpa)?.toLowerCase();
    if (!acc && !vpa) throw new CfBad(400, 'beneficiary_instrument_details : bank_account_number and bank_ifsc or vpa is required', 'beneficiary_instrument_details_missing');
    if (acc && !ifsc) throw new CfBad(400, 'beneficiary_instrument_details.bank_ifsc : is missing in the request', 'bank_ifsc_missing');
    if (acc && !/^[A-Za-z0-9]{4,40}$/.test(acc)) throw new CfBad(400, 'beneficiary_instrument_details.bank_account_number : invalid value provided', 'bank_account_number_invalid');
    if (ifsc && !IFSC_RE.test(ifsc)) throw new CfBad(400, 'beneficiary_instrument_details.bank_ifsc : invalid value provided', 'bank_ifsc_invalid');
    if (vpa && !VPA_RE.test(vpa)) throw new CfBad(400, 'beneficiary_instrument_details.vpa : invalid value provided', 'vpa_invalid');
    if (this.beneficiary(id)) throw new CfBad(409, 'beneficiary_id already exists', 'beneficiary_id_already_exists');
    if (acc && this.ctx.store.find('cf_beneficiary', (x) => obj(x.beneficiary_instrument_details).bank_account_number === acc && obj(x.beneficiary_instrument_details).bank_ifsc === ifsc && x.beneficiary_status !== 'DELETED')) {
      throw new CfBad(409, 'beneficiary with the same bank account number and ifsc already exists', 'beneficiary_already_exists');
    }
    const c = obj(b.beneficiary_contact_details);
    const ben: Json = {
      beneficiary_id: id,
      beneficiary_name: name,
      beneficiary_instrument_details: { bank_account_number: acc ?? null, bank_ifsc: ifsc ?? null, vpa: vpa ?? null },
      beneficiary_contact_details: {
        beneficiary_email: str(c.beneficiary_email) ?? null,
        beneficiary_phone: str(c.beneficiary_phone) ?? null,
        beneficiary_country_code: str(c.beneficiary_country_code) ?? null,
        beneficiary_address: str(c.beneficiary_address) ?? null,
        beneficiary_city: str(c.beneficiary_city) ?? null,
        beneficiary_state: str(c.beneficiary_state) ?? null,
        beneficiary_postal_code: str(c.beneficiary_postal_code) ?? null,
      },
      beneficiary_status: 'VERIFIED',
      added_on: utcIso(this.now()),
    };
    return this.ctx.store.put('cf_beneficiary', id, ben, { provider: PROVIDER });
  }

  private outcome(b: Json, inst: Json, paise: number): PayoutOutcome {
    const byAmount = amountPayoutOutcome(paise);
    if (byAmount) return byAmount;
    const armed = this.ctx.scenarios.consume(PROVIDER, 'transfer', {
      transfer_id: b.transfer_id,
      amount: paise,
      beneficiary_id: obj(b.beneficiary_details).beneficiary_id,
      bank_account_number: inst.bank_account_number,
      vpa: inst.vpa,
    });
    if (armed) return armed.outcome as PayoutOutcome;
    const vpa = str(inst.vpa);
    if (vpa && !str(inst.bank_account_number)) return vpa === 'failure@upi' ? 'failed' : 'processed';
    switch (bankOutcome(str(inst.bank_account_number), str(inst.bank_ifsc))) {
      case 'reversed':
        return 'reversed';
      case 'invalid_ifsc':
        return 'invalid_ifsc';
      case 'invalid_account':
        return 'invalid_account';
      case 'pending':
        return 'pending';
      case 'pending_success':
        return 'pending_processed';
      case 'pending_failure':
        return 'pending_failed';
      case 'timeout_success':
        return 'timeout_success';
      case 'bank_failure':
        return 'failed';
      default:
        return 'processed';
    }
  }

  createTransfer(b: Json): { transfer: Json; outcome: PayoutOutcome } {
    const id = str(b.transfer_id);
    if (!id) throw new CfBad(400, 'transfer_id : is missing in the request', 'transfer_id_missing');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new CfBad(400, 'transfer_id : invalid value provided', 'transfer_id_invalid');
    if (this.ctx.store.get('cf_transfer', id)) throw new CfBad(409, 'transfer_id already exists', 'transfer_id_already_exists');
    const amount = numeric(b.transfer_amount);
    if (amount === undefined) throw new CfBad(400, 'transfer_amount : is missing in the request', 'transfer_amount_missing');
    if (amount < 1) throw new CfBad(400, 'transfer_amount : should be greater than or equal to 1.00', 'transfer_amount_invalid');
    const currency = str(b.transfer_currency) ?? 'INR';
    if (currency !== 'INR') throw new CfBad(400, 'transfer_currency : invalid value provided', 'transfer_currency_invalid');
    const mode = (str(b.transfer_mode) ?? 'banktransfer').toLowerCase();
    if (!MODES.includes(mode)) throw new CfBad(400, 'transfer_mode : invalid value provided', 'transfer_mode_invalid');
    const bd = obj(b.beneficiary_details);
    let inst: Json;
    let benId: string | null = null;
    const bid = str(bd.beneficiary_id);
    if (bid) {
      const ben = this.beneficiary(bid);
      if (!ben || ben.beneficiary_status === 'DELETED') throw new CfBad(404, 'beneficiary does not exist', 'beneficiary_not_found');
      inst = obj(ben.beneficiary_instrument_details);
      benId = bid;
    } else {
      inst = obj(bd.beneficiary_instrument_details);
      if (!str(inst.bank_account_number) && !str(inst.vpa)) throw new CfBad(400, 'beneficiary_details : is missing in the request', 'beneficiary_details_missing');
    }
    if (mode === 'upi' && !str(inst.vpa)) throw new CfBad(400, 'transfer_mode : upi requires a vpa beneficiary', 'transfer_mode_invalid');
    if (mode === 'rtgs' && amount < 200000) throw new CfBad(400, 'transfer_amount : minimum amount for rtgs is 200000.00', 'transfer_amount_invalid');
    const paise = toPaise(amount);
    const outcome = this.outcome(b, inst, paise);
    const fee = charge(amount, mode);
    const t: Json = {
      transfer_id: id,
      cf_transfer_id: digits(9),
      status: 'RECEIVED',
      status_code: 'RECEIVED',
      status_description: 'Request received for processing.',
      beneficiary_details: {
        beneficiary_id: benId,
        beneficiary_instrument_details: { bank_account_number: inst.bank_account_number ?? null, bank_ifsc: inst.bank_ifsc ?? null, vpa: inst.vpa ?? null },
      },
      transfer_amount: amount,
      transfer_service_charge: null,
      transfer_service_tax: null,
      transfer_mode: mode,
      transfer_currency: currency,
      transfer_utr: null,
      transfer_remarks: str(b.transfer_remarks) ?? null,
      fundsource_id: str(b.fundsource_id) ?? 'CASHFREE_1',
      added_on: utcIso(this.now()),
      updated_on: utcIso(this.now()),
      _outcome: outcome,
      _charge: fee.charge,
      _tax: fee.tax,
      _debited: false,
    };
    this.ctx.store.put('cf_transfer', id, t, { provider: PROVIDER, parentId: benId ?? undefined });
    const needPaise = paise + toPaise(fee.charge + fee.tax);
    if (outcome === 'queued' || needPaise > this.ctx.settings.balance('cashfree_payouts')) {
      this.setState(t, 'PENDING', 'INSUFFICIENT_BALANCE', 'Transfer is queued as the fund source has insufficient balance.');
      t._queued = true;
      this.save(t);
      return { transfer: t, outcome: 'queued' };
    }
    this.begin(t);
    return { transfer: t, outcome };
  }

  private save(t: Json): void {
    t.updated_on = utcIso(this.now());
    this.ctx.store.put('cf_transfer', String(t.transfer_id), t, { provider: PROVIDER });
  }

  private setState(t: Json, status: string, code: string, description: string): void {
    t.status = status;
    t.status_code = code;
    t.status_description = description;
  }

  private emit(t: Json, type: string, extraDelayMs = 0): void {
    this.ctx.webhooks.cashfree('cashfree_payouts', type, t, {
      entityType: 'cf_transfer',
      entityId: String(t.transfer_id),
      suppress: t._outcome === 'no_webhook',
      extraDelayMs,
    });
  }

  private begin(t: Json): void {
    if (!t._debited) {
      this.ctx.settings.adjust('cashfree_payouts', -toPaise(Number(t.transfer_amount) + Number(t._charge) + Number(t._tax)));
      t._debited = true;
    }
    t._queued = false;
    this.save(t);
    const s = this.ctx.settings.get();
    const step = s.lifecycleStepMs;
    const outcome = String(t._outcome) as PayoutOutcome;
    switch (outcome) {
      case 'pending':
        this.ctx.jobs.schedule('cf.transfer.step', step, { id: t.transfer_id, to: 'PENDING' });
        return;
      case 'pending_processed':
        this.ctx.jobs.schedule('cf.transfer.step', step, { id: t.transfer_id, to: 'PENDING' });
        this.ctx.jobs.schedule('cf.transfer.step', s.pendingMs, { id: t.transfer_id, to: 'SUCCESS' });
        return;
      case 'pending_failed':
        this.ctx.jobs.schedule('cf.transfer.step', step, { id: t.transfer_id, to: 'PENDING' });
        this.ctx.jobs.schedule('cf.transfer.step', s.pendingMs, { id: t.transfer_id, to: 'FAILED', reason: 'bank_failure' });
        return;
      case 'failed':
        this.ctx.jobs.schedule('cf.transfer.step', step, {
          id: t.transfer_id,
          to: 'FAILED',
          reason: toPaise(Number(t.transfer_amount)) % 100 === 11 ? 'insufficient_funds' : str(obj(obj(t.beneficiary_details).beneficiary_instrument_details).bank_account_number) ? 'bank_failure' : 'vpa_failure',
        });
        return;
      case 'invalid_ifsc':
      case 'invalid_account':
        this.ctx.jobs.schedule('cf.transfer.step', step, { id: t.transfer_id, to: 'FAILED', reason: outcome });
        return;
      case 'rejected':
        this.ctx.jobs.schedule('cf.transfer.step', step, { id: t.transfer_id, to: 'REJECTED' });
        return;
      case 'reversed':
        this.ctx.jobs.schedule('cf.transfer.step', step, { id: t.transfer_id, to: 'SUCCESS', then: 'REVERSED' });
        return;
      default:
        this.ctx.jobs.schedule('cf.transfer.step', step, { id: t.transfer_id, to: 'SUCCESS' });
    }
  }

  step(id: string, to: string, opts: { reason?: string; then?: string } = {}): Json {
    const t = this.ctx.store.get('cf_transfer', id);
    if (!t) throw new CfBad(404, 'transfer_id does not exist', 'transfer_not_found');
    const final = ['SUCCESS', 'FAILED', 'REVERSED', 'REJECTED'];
    if (to === 'PENDING') {
      if (t.status !== 'RECEIVED') return t;
      this.setState(t, 'PENDING', 'PENDING', 'Transfer is pending with the beneficiary bank.');
      this.save(t);
      return t;
    }
    if (to === 'SUCCESS') {
      if (final.includes(String(t.status)) || t._queued) throw new CfBad(400, `transfer in ${String(t.status)} state cannot succeed`, 'transfer_state_invalid');
      this.setState(t, 'SUCCESS', 'SENT_TO_BENEFICIARY', 'Transfer has been successfully processed by the beneficiary bank.');
      t.transfer_utr = `TESTR9${new Date(this.now()).toISOString().slice(0, 10).replace(/-/g, '')}${digits(6)}`;
      t.transfer_service_charge = t._charge;
      t.transfer_service_tax = t._tax;
      this.save(t);
      this.emit(t, 'TRANSFER_SUCCESS');
      const ack = { ...t, status_code: 'COMPLETED', status_description: 'Beneficiary bank has acknowledged the credit.' };
      this.ctx.webhooks.cashfree('cashfree_payouts', 'TRANSFER_ACKNOWLEDGED', ack, { entityType: 'cf_transfer', entityId: id, suppress: t._outcome === 'no_webhook', extraDelayMs: 500 });
      if (opts.then === 'REVERSED') this.ctx.jobs.schedule('cf.transfer.step', this.ctx.settings.get().reversalMs, { id, to: 'REVERSED' });
      return t;
    }
    if (to === 'REVERSED') {
      if (t.status !== 'SUCCESS') throw new CfBad(400, `transfer in ${String(t.status)} state cannot be reversed`, 'transfer_state_invalid');
      this.setState(t, 'REVERSED', 'REVERSED_BY_BENEFICIARY_BANK', 'Transfer was reversed by the beneficiary bank.');
      if (t._debited) this.ctx.settings.adjust('cashfree_payouts', toPaise(Number(t.transfer_amount)));
      this.save(t);
      this.emit(t, 'TRANSFER_REVERSED');
      return t;
    }
    if (to === 'FAILED') {
      if (final.includes(String(t.status))) throw new CfBad(400, `transfer in ${String(t.status)} state cannot fail`, 'transfer_state_invalid');
      const f = FAILURES[opts.reason ?? 'bank_failure'] ?? FAILURES.bank_failure;
      this.setState(t, 'FAILED', f.code, f.description);
      t.transfer_utr = null;
      this.refund(t);
      this.save(t);
      this.emit(t, 'TRANSFER_FAILED');
      return t;
    }
    if (to === 'REJECTED') {
      if (final.includes(String(t.status))) throw new CfBad(400, `transfer in ${String(t.status)} state cannot be rejected`, 'transfer_state_invalid');
      this.setState(t, 'REJECTED', 'BENEFICIARY_BLACKLISTED', 'Transfer was rejected as the beneficiary is blacklisted.');
      this.refund(t);
      this.save(t);
      this.emit(t, 'TRANSFER_REJECTED');
      return t;
    }
    if (to === 'DEQUEUE') {
      if (!t._queued) throw new CfBad(400, 'transfer is not queued', 'transfer_state_invalid');
      if (t._outcome === 'queued') t._outcome = 'processed';
      this.setState(t, 'RECEIVED', 'RECEIVED', 'Request received for processing.');
      this.begin(t);
      return t;
    }
    throw new CfBad(400, `unknown transition ${to}`, 'transition_invalid');
  }

  private refund(t: Json): void {
    if (!t._debited) return;
    this.ctx.settings.adjust('cashfree_payouts', toPaise(Number(t.transfer_amount) + Number(t._charge) + Number(t._tax)));
    t._debited = false;
  }

  processQueued(): number {
    let n = 0;
    const queued = this.ctx.store.list('cf_transfer', (t) => t._queued === true).reverse();
    for (const t of queued) {
      const need = toPaise(Number(t.transfer_amount) + Number(t._charge) + Number(t._tax));
      if (need > this.ctx.settings.balance('cashfree_payouts')) continue;
      this.step(String(t.transfer_id), 'DEQUEUE');
      n++;
    }
    return n;
  }
}

export function registerCashfreePayouts(app: FastifyInstance, ctx: Ctx): CashfreePayoutsService {
  const svc = new CashfreePayoutsService(ctx);
  const c = ctx.cfg.credentials.cashfreePayout;
  const pair = { id: c.clientId, secret: c.clientSecret };

  ctx.jobs.register('cf.transfer.step', (d) => {
    try {
      svc.step(String(d.id), String(d.to), { reason: str(d.reason), then: str(d.then) });
    } catch (err) {
      if (!(err instanceof CfBad)) throw err;
    }
  });

  for (const to of ['SUCCESS', 'FAILED', 'REVERSED', 'REJECTED', 'PENDING', 'DEQUEUE']) {
    ctx.transitions.register('cf_transfer', to.toLowerCase(), (id, b) => svc.step(id, to, { reason: str(b.reason) }));
  }
  ctx.transitions.register('cf_beneficiary', 'delete', (id) => {
    const ben = svc.beneficiary(id);
    if (!ben) throw new CfBad(404, 'beneficiary does not exist', 'beneficiary_not_found');
    ben.beneficiary_status = 'DELETED';
    return ctx.store.put('cf_beneficiary', id, ben, { provider: PROVIDER });
  });

  type H = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown;
  const v2 = (fn: H): H => async (req, reply) => {
    if (!cashfreeHeaderAuth(ctx, req, reply, [pair], { status: 401, message: 'Invalid clientId and clientSecret combination', code: 'authentication_failed', type: 'authentication_error' })) {
      return reply;
    }
    if (!header(req, 'x-api-version')) return cfError(reply, 400, 'x-api-version : is missing in the request', 'x_api_version_missing');
    if (header(req, 'x-cf-signature')) req.scenario = req.scenario ?? 'x-cf-signature';
    try {
      return await fn(req, reply);
    } catch (e) {
      if (e instanceof CfBad) return cfError(reply, e.status, e.message, e.code, e.status >= 500 ? 'api_error' : e.type);
      throw e;
    }
  };

  app.post('/payout/beneficiary', v2((req, reply) => sendCf(reply, 201, svc.createBeneficiary(body(req)))));

  app.get('/payout/beneficiary', v2((req, reply) => {
    const q = query(req);
    let ben: Json | undefined;
    if (q.beneficiary_id) ben = svc.beneficiary(q.beneficiary_id);
    else if (q.bank_account_number && q.bank_ifsc) {
      ben = ctx.store.find('cf_beneficiary', (x) => obj(x.beneficiary_instrument_details).bank_account_number === q.bank_account_number && obj(x.beneficiary_instrument_details).bank_ifsc === q.bank_ifsc.toUpperCase());
    } else throw new CfBad(400, 'beneficiary_id or bank_account_number and bank_ifsc are required', 'beneficiary_id_missing');
    if (!ben || ben.beneficiary_status === 'DELETED') return cfError(reply, 404, 'beneficiary does not exist', 'beneficiary_not_found');
    return sendCf(reply, 200, ben);
  }));

  app.delete('/payout/beneficiary', v2((req, reply) => {
    const id = query(req).beneficiary_id;
    if (!id) throw new CfBad(400, 'beneficiary_id : is missing in the request', 'beneficiary_id_missing');
    const ben = svc.beneficiary(id);
    if (!ben || ben.beneficiary_status === 'DELETED') return cfError(reply, 404, 'beneficiary does not exist', 'beneficiary_not_found');
    ben.beneficiary_status = 'DELETED';
    ctx.store.put('cf_beneficiary', id, ben, { provider: PROVIDER });
    return sendCf(reply, 200, ben);
  }));

  app.post('/payout/transfers', v2(async (req, reply) => {
    const b = body(req);
    const amount = numeric(b.transfer_amount);
    if (amount !== undefined && amountPayoutOutcome(toPaise(amount)) === 'http500' && ctx.scenarios.failOnce(`cf.transfer:${str(b.transfer_id) ?? amount}`)) {
      req.scenario = 'http500';
      return cfError(reply, 500, 'internal server error, please retry', 'internal_error', 'api_error');
    }
    const { transfer, outcome } = svc.createTransfer(b);
    req.scenario = outcome;
    if (outcome === 'timeout_success') {
      await sleep(ctx.settings.get().payoutTimeoutSleepMs);
      return sendCf(reply, 200, ctx.store.get('cf_transfer', String(transfer.transfer_id)) ?? transfer);
    }
    return sendCf(reply, 200, transfer);
  }));

  app.get('/payout/transfers', v2((req, reply) => {
    const q = query(req);
    let t: Json | undefined;
    if (q.transfer_id) t = ctx.store.get('cf_transfer', q.transfer_id);
    else if (q.cf_transfer_id) t = ctx.store.find('cf_transfer', (x) => x.cf_transfer_id === q.cf_transfer_id);
    else throw new CfBad(400, 'transfer_id or cf_transfer_id is required', 'transfer_id_missing');
    return t ? sendCf(reply, 200, t) : cfError(reply, 404, 'transfer_id does not exist', 'transfer_not_found');
  }));

  app.get('/payout/balances', v2((req, reply) => {
    const bal = toRupees(ctx.settings.balance('cashfree_payouts'));
    return sendCf(reply, 200, [{ fundsource_id: 'CASHFREE_1', balance: bal, available_balance: bal, account_type: 'PAYOUT' }]);
  }));

  app.post('/payout/v1/authorize', (req, reply) => issueToken(ctx, req, reply, SCOPE, pair));
  app.post('/payout/v1/verifyToken', (req, reply) => verifyToken(ctx, req, reply, SCOPE));

  const legacy = (fn: H): H => async (req, reply) => {
    if (!checkBearer(ctx, req, reply, SCOPE)) return reply;
    return fn(req, reply);
  };

  const balance = (_req: FastifyRequest, reply: FastifyReply) => {
    const bal = toRupees(ctx.settings.balance('cashfree_payouts'));
    return cfLegacy(reply, 200, '200', 'Ledger balance for the account', { balance: bal.toFixed(2), availableBalance: bal.toFixed(2) });
  };
  app.get('/payout/v1/getBalance', legacy(balance));
  app.get('/payout/v1.2/getBalance', legacy(balance));
  app.get('/payout/v1.2/balance', legacy(balance));

  const bav = (req: FastifyRequest, reply: FastifyReply) => {
    const q = query(req);
    if (!q.bankAccount) return cfLegacy(reply, 422, '422', 'bankAccount is a required parameter');
    if (!q.ifsc) return cfLegacy(reply, 422, '422', 'ifsc is a required parameter');
    const r = evaluateBank(ctx, { account: q.bankAccount, ifsc: q.ifsc, name: q.name, provider: PROVIDER });
    const refId = digits(7);
    ctx.store.put('cf_bav', refId, { refId, bankAccount: q.bankAccount, ifsc: q.ifsc, name: q.name ?? null, result: r as unknown as Json }, { provider: PROVIDER });
    if (r.status === 'VALID') {
      return sendCf(reply, 200, {
        status: 'SUCCESS',
        subCode: '200',
        message: 'Amount Deposited Successfully',
        accountStatus: 'VALID',
        accountStatusCode: 'ACCOUNT_IS_VALID',
        data: {
          nameAtBank: r.nameAtBank,
          accountExists: 'YES',
          amountDeposited: 1,
          refId,
          bankName: r.bankName,
          utr: digits(12),
          city: 'MUMBAI',
          branch: 'MAIN BRANCH',
          micr: Number(digits(9)),
          nameMatchScore: r.nameMatchScore !== null ? r.nameMatchScore.toFixed(2) : null,
          nameMatchResult: r.nameMatchResult,
        },
      });
    }
    if (r.status === 'PENDING') {
      return sendCf(reply, 200, { status: 'SUCCESS', subCode: '202', message: 'Validation in progress', accountStatus: 'RECEIVED', accountStatusCode: 'RECEIVED', data: { refId } });
    }
    return sendCf(reply, 200, {
      status: 'SUCCESS',
      subCode: '200',
      message: r.code === 'INVALID_IFSC_FAIL' ? 'Invalid IFSC code' : r.status === 'FAILED' ? 'Bank validation failed at the beneficiary bank' : 'Invalid account number or ifsc provided',
      accountStatus: r.status,
      accountStatusCode: r.code,
      data: { nameAtBank: null, accountExists: 'NO', amountDeposited: null, refId },
    });
  };
  app.get('/payout/v1/validation/bankDetails', legacy(bav));
  app.get('/payout/v1.2/validation/bankDetails', legacy(bav));

  return svc;
}
