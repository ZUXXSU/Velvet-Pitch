import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  body,
  collection,
  header,
  idemLookup,
  idemMatches,
  idemSave,
  pageOf,
  params,
  query,
  razorpayAuth,
  rzpError,
  rzpNotFound,
  sendRzp,
  type Ctx,
} from '../context.js';
import { amountPayoutOutcome, bankOutcome, type PayoutOutcome } from '../scenarios.js';
import { digits, int, obj, rid, sleep, str, unix, upperName, type Json } from '../util.js';
import { bankName, IFSC_RE, VPA_RE } from './common.js';
import { RzpBad } from './razorpay.js';

const PROVIDER = 'razorpayx';

const DETAILS: Record<string, Json> = {
  processing: { description: 'Payout is being processed by our partner bank.', source: 'bank', reason: 'payout_bank_processing' },
  processed: { description: 'Payout is processed and the money has been credited into the beneficiary account.', source: 'beneficiary_bank', reason: 'payout_processed' },
  reversed: { description: 'Beneficiary bank rejected the payout. Please retry with a different account.', source: 'beneficiary_bank', reason: 'beneficiary_bank_rejected' },
  queued: { description: 'Payout is queued as there is insufficient balance in your account.', source: 'internal', reason: 'low_balance' },
  pending: { description: 'Payout is pending approval.', source: 'internal', reason: 'pending_approval' },
  rejected: { description: 'Payout was rejected by the approver.', source: 'internal', reason: 'rejected_by_approver' },
  cancelled: { description: 'Payout was cancelled by the user.', source: 'internal', reason: 'cancelled_by_user' },
  insufficient_funds: { description: 'Payout failed as there is insufficient balance in your account.', source: 'internal', reason: 'insufficient_funds' },
  invalid_ifsc: { description: 'The IFSC code is invalid. Please retry with a valid IFSC.', source: 'beneficiary_bank', reason: 'invalid_ifsc_code' },
  invalid_account: { description: 'The beneficiary account number is invalid. Please retry with a valid account.', source: 'beneficiary_bank', reason: 'invalid_beneficiary_account' },
  bank_failure: { description: 'Payout failed as the beneficiary bank is not responding.', source: 'beneficiary_bank', reason: 'beneficiary_bank_offline' },
  vpa_failure: { description: 'Payout failed as the beneficiary VPA is invalid.', source: 'beneficiary_bank', reason: 'invalid_vpa' },
};

function fees(amount: number, mode: string): { fees: number; tax: number } {
  const base = mode === 'NEFT' || mode === 'RTGS' ? 500 : mode === 'UPI' ? 300 : amount <= 100000 ? 300 : amount <= 2500000 ? 500 : 1000;
  const tax = Math.round(base * 0.18);
  return { fees: base + tax, tax };
}

export class RazorpayxService {
  constructor(private readonly ctx: Ctx) {}

  private nowS(): number {
    return unix(this.ctx.clock.now());
  }

  private put(type: string, d: Json, parentId?: string): Json {
    return this.ctx.store.put(type, String(d.id), d, { provider: PROVIDER, parentId });
  }

  createContact(b: Json): { contact: Json; created: boolean } {
    const name = str(b.name);
    if (!name) throw new RzpBad('The name field is required.', 'name');
    if (name.length < 3 || name.length > 50) throw new RzpBad('The name must be between 3 and 50 characters.', 'name');
    const email = str(b.email) ?? null;
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new RzpBad('The email must be a valid email address.', 'email');
    const contactNo = str(b.contact) ?? null;
    if (contactNo && !/^\+?\d{8,15}$/.test(contactNo)) throw new RzpBad('The contact format is invalid.', 'contact');
    const type = str(b.type) ?? null;
    if (type && !['employee', 'vendor', 'customer', 'self'].includes(type)) throw new RzpBad('Invalid type: ' + type, 'type');
    const existing = this.ctx.store.find('rzpx_contact', (c) => c.name === name && c.email === email && c.contact === contactNo && c.type === type);
    if (existing) return { contact: existing, created: false };
    const c: Json = {
      id: rid('cont'),
      entity: 'contact',
      name,
      contact: contactNo,
      email,
      type,
      reference_id: str(b.reference_id) ?? null,
      batch_id: null,
      active: true,
      notes: Object.keys(obj(b.notes)).length > 0 ? obj(b.notes) : [],
      created_at: this.nowS(),
    };
    return { contact: this.put('rzpx_contact', c), created: true };
  }

  createFundAccount(b: Json): { fa: Json; created: boolean } {
    const contactId = str(b.contact_id);
    if (!contactId) throw new RzpBad('The contact id field is required.', 'contact_id');
    const contact = this.ctx.store.get('rzpx_contact', contactId);
    if (!contact) throw new RzpBad('The id provided does not exist', 'contact_id');
    const type = str(b.account_type);
    if (type !== 'bank_account' && type !== 'vpa') throw new RzpBad('Invalid account type: ' + String(type ?? ''), 'account_type');
    const fa: Json = { id: rid('fa'), entity: 'fund_account', contact_id: contactId, account_type: type, batch_id: null, active: true, created_at: this.nowS() };
    if (type === 'bank_account') {
      const ba = obj(b.bank_account);
      const ifsc = (str(ba.ifsc) ?? '').toUpperCase();
      const acc = str(ba.account_number) ?? '';
      const name = str(ba.name);
      if (!name) throw new RzpBad('The bank account.name field is required.', 'name');
      if (!IFSC_RE.test(ifsc)) throw new RzpBad('Invalid IFSC Code in Bank Account', 'ifsc');
      if (!/^[A-Za-z0-9]{5,35}$/.test(acc)) throw new RzpBad('The account number format is invalid.', 'account_number');
      const dup = this.ctx.store.find('rzpx_fund_account', (f) => f.contact_id === contactId && obj(f.bank_account).account_number === acc && obj(f.bank_account).ifsc === ifsc);
      if (dup) return { fa: dup, created: false };
      fa.bank_account = { ifsc, bank_name: bankName(ifsc), name, notes: [], account_number: acc };
    } else {
      const address = (str(obj(b.vpa).address) ?? '').toLowerCase();
      if (!VPA_RE.test(address)) throw new RzpBad('Invalid VPA address', 'address');
      const dup = this.ctx.store.find('rzpx_fund_account', (f) => f.contact_id === contactId && obj(f.vpa).address === address);
      if (dup) return { fa: dup, created: false };
      const [username, handle] = address.split('@');
      fa.vpa = { username, handle, address };
    }
    return { fa: this.put('rzpx_fund_account', fa, contactId), created: true };
  }

  private requireAccount(acc: string | undefined): void {
    if (!acc) throw new RzpBad('The account number field is required.', 'account_number');
    if (this.ctx.settings.get().strictAuth && acc !== this.ctx.cfg.credentials.razorpayx.accountNumber) {
      throw new RzpBad('The account number is invalid', 'account_number');
    }
  }

  createValidation(b: Json): Json {
    this.requireAccount(str(b.account_number));
    const faId = str(obj(b.fund_account).id);
    if (!faId) throw new RzpBad('The fund account.id field is required.', 'fund_account.id');
    const fa = this.ctx.store.get('rzpx_fund_account', faId);
    if (!fa) throw new RzpBad('The id provided does not exist', 'fund_account.id');
    const amount = int(b.amount) ?? 100;
    const contact = this.ctx.store.get('rzpx_contact', String(fa.contact_id));
    const fav: Json = {
      id: rid('fav'),
      entity: 'fund_account.validation',
      fund_account: { ...fa, details: fa.account_type === 'vpa' ? fa.vpa : fa.bank_account, contact: contact ?? undefined },
      status: 'created',
      amount,
      currency: str(b.currency) ?? 'INR',
      notes: Object.keys(obj(b.notes)).length > 0 ? obj(b.notes) : [],
      results: { account_status: null, registered_name: null },
      created_at: this.nowS(),
      utr: null,
      status_details: null,
    };
    this.put('rzpx_validation', fav, faId);
    const outcome = this.validationOutcome(fa);
    this.ctx.jobs.schedule('rzpx.fav.complete', this.ctx.settings.get().validationDelayMs, { id: fav.id, outcome });
    return fav;
  }

  private validationOutcome(fa: Json): string {
    const ba = obj(fa.bank_account);
    const vpa = obj(fa.vpa);
    const armed = this.ctx.scenarios.consume(PROVIDER, 'validation', {
      fund_account_id: fa.id,
      account_number: ba.account_number,
      ifsc: ba.ifsc,
      vpa: vpa.address,
    });
    if (armed) return armed.outcome;
    if (fa.account_type === 'vpa') return vpa.address === 'failure@upi' || vpa.address === 'failure@razorpay' ? 'invalid' : 'active';
    const acc = String(ba.account_number ?? '');
    const table = bankOutcome(acc, str(ba.ifsc));
    if (table === 'invalid_account' || table === 'invalid_ifsc') return 'invalid';
    if (table === 'bank_failure') return 'failed';
    if (table) return 'active';
    if (acc.endsWith('0000')) return 'invalid';
    if (acc.endsWith('9999')) return 'name_mismatch';
    return 'active';
  }

  completeValidation(id: string, outcome: string): Json {
    const fav = this.ctx.store.get('rzpx_validation', id);
    if (!fav) throw new RzpBad('The id provided does not exist');
    if (fav.status !== 'created') return fav;
    const fa = obj(fav.fund_account);
    const contact = obj(fa.contact);
    const holder = str(obj(fa.bank_account).name) ?? str(contact.name);
    if (outcome === 'failed') {
      fav.status = 'failed';
      fav.status_details = { description: 'Validation failed as the beneficiary bank is not responding.', source: 'beneficiary_bank', reason: 'beneficiary_bank_offline' };
      this.put('rzpx_validation', fav);
      this.ctx.webhooks.razorpay('razorpayx', 'fund_account.validation.failed', { 'fund_account.validation': fav }, { entityType: 'rzpx_validation', entityId: id });
      return fav;
    }
    fav.status = 'completed';
    fav.utr = `${digits(12)}`;
    fav.results =
      outcome === 'invalid'
        ? { account_status: 'invalid', registered_name: null }
        : { account_status: 'active', registered_name: outcome === 'name_mismatch' ? 'SOMEONE ELSE' : upperName(holder) };
    fav.status_details = {
      description: outcome === 'invalid' ? 'The account number is invalid.' : 'The account is active.',
      source: 'beneficiary_bank',
      reason: outcome === 'invalid' ? 'invalid_account_number' : 'account_active',
    };
    this.put('rzpx_validation', fav);
    this.ctx.webhooks.razorpay('razorpayx', 'fund_account.validation.completed', { 'fund_account.validation': fav }, { entityType: 'rzpx_validation', entityId: id });
    return fav;
  }

  private payoutOutcome(b: Json, fa: Json, amount: number): PayoutOutcome {
    const byAmount = amountPayoutOutcome(amount);
    if (byAmount) return byAmount;
    const armed = this.ctx.scenarios.consume(PROVIDER, 'payout', {
      fund_account_id: fa.id,
      amount,
      reference_id: b.reference_id,
      mode: b.mode,
      account_number: obj(fa.bank_account).account_number,
    });
    if (armed) return armed.outcome as PayoutOutcome;
    if (fa.account_type === 'vpa') return obj(fa.vpa).address === 'failure@upi' ? 'failed' : 'processed';
    const ba = obj(fa.bank_account);
    switch (bankOutcome(str(ba.account_number), str(ba.ifsc))) {
      case 'reversed':
        return 'reversed';
      case 'invalid_ifsc':
        return 'invalid_ifsc';
      case 'invalid_account':
        return 'invalid_account';
      case 'bank_failure':
        return 'failed';
      case 'pending':
        return 'pending';
      case 'pending_success':
        return 'pending_processed';
      case 'pending_failure':
        return 'pending_failed';
      case 'timeout_success':
        return 'timeout_success';
      default:
        return 'processed';
    }
  }

  createPayout(b: Json): { payout: Json; outcome: PayoutOutcome } {
    this.requireAccount(str(b.account_number));
    const faId = str(b.fund_account_id);
    if (!faId) throw new RzpBad('The fund account id field is required.', 'fund_account_id');
    const fa = this.ctx.store.get('rzpx_fund_account', faId);
    if (!fa) throw new RzpBad('The id provided does not exist', 'fund_account_id');
    if (fa.active === false) throw new RzpBad('Payouts cannot be made to an inactive fund account', 'fund_account_id');
    const amount = int(b.amount);
    if (amount === undefined) throw new RzpBad('The amount field is required.', 'amount');
    if (amount < 100) throw new RzpBad('The amount must be atleast INR 1.00', 'amount');
    const currency = str(b.currency);
    if (!currency) throw new RzpBad('The currency field is required.', 'currency');
    if (currency !== 'INR') throw new RzpBad('Currency is not supported', 'currency');
    const mode = (str(b.mode) ?? '').toUpperCase();
    if (!mode) throw new RzpBad('The mode field is required.', 'mode');
    if (!['IMPS', 'NEFT', 'RTGS', 'UPI', 'CARD'].includes(mode)) throw new RzpBad('Invalid payout mode', 'mode');
    if (fa.account_type === 'vpa' && mode !== 'UPI') throw new RzpBad('Mode must be UPI for a VPA fund account', 'mode');
    if (fa.account_type === 'bank_account' && mode === 'UPI') throw new RzpBad('UPI is not a valid mode for a bank account fund account', 'mode');
    if (mode === 'RTGS' && amount < 20000000) throw new RzpBad('Minimum amount for RTGS is INR 2,00,000', 'amount');
    if (mode === 'IMPS' && amount > 50000000) throw new RzpBad('Maximum amount for IMPS is INR 5,00,000', 'amount');
    const purpose = str(b.purpose);
    if (!purpose) throw new RzpBad('The purpose field is required.', 'purpose');
    const ref = str(b.reference_id);
    if (ref && ref.length > 40) throw new RzpBad('The reference id may not be greater than 40 characters.', 'reference_id');
    const narration = str(b.narration);
    if (narration && (narration.length > 30 || /[^A-Za-z0-9 ]/.test(narration))) throw new RzpBad('The narration format is invalid.', 'narration');
    const outcome = this.payoutOutcome(b, fa, amount);
    const f = fees(amount, mode);
    const p: Json = {
      id: rid('pout'),
      entity: 'payout',
      fund_account_id: faId,
      amount,
      currency,
      notes: Object.keys(obj(b.notes)).length > 0 ? obj(b.notes) : [],
      fees: 0,
      tax: 0,
      status: 'processing',
      purpose,
      utr: null,
      mode,
      reference_id: ref ?? null,
      narration: narration ?? null,
      batch_id: null,
      status_details: null,
      created_at: this.nowS(),
      fee_type: null,
      status_details_id: null,
      merchant_id: this.ctx.cfg.accountId.replace(/^acc_/, ''),
      failure_reason: null,
      error: { description: null, source: null, reason: null },
      _outcome: outcome,
      _fees: f.fees,
      _tax: f.tax,
      _debited: false,
    };
    const queueIfLow = b.queue_if_low_balance === true || b.queue_if_low_balance === 1 || b.queue_if_low_balance === '1' || b.queue_if_low_balance === 'true';
    const balance = this.ctx.settings.balance('razorpayx');
    const low = amount + f.fees > balance;
    if (low && !queueIfLow && outcome !== 'queued') throw new RzpBad('Your account does not have enough balance to carry out the payout operation.');
    if (outcome === 'rejected') {
      this.setStatus(p, 'pending', DETAILS.pending);
      this.put('rzpx_payout', p, faId);
      this.emit(p, 'payout.pending');
      this.ctx.jobs.schedule('rzpx.payout.step', this.ctx.settings.get().lifecycleStepMs, { id: p.id, to: 'rejected' });
      return { payout: p, outcome };
    }
    if (low || outcome === 'queued') {
      this.setStatus(p, 'queued', DETAILS.queued);
      p._force_queue = outcome === 'queued' && !low;
      this.put('rzpx_payout', p, faId);
      this.emit(p, 'payout.queued');
      return { payout: p, outcome };
    }
    this.startProcessing(p, faId);
    return { payout: p, outcome };
  }

  private setStatus(p: Json, status: string, details: Json | null): void {
    p.status = status;
    p.status_details = details;
  }

  private emit(p: Json, event: string): void {
    this.ctx.webhooks.razorpay('razorpayx', event, { payout: p }, { entityType: 'rzpx_payout', entityId: String(p.id), suppress: p._outcome === 'no_webhook' });
  }

  private startProcessing(p: Json, faId?: string): void {
    const outcome = String(p._outcome) as PayoutOutcome;
    if (!p._debited) {
      this.ctx.settings.adjust('razorpayx', -(Number(p.amount) + Number(p._fees)));
      p._debited = true;
    }
    p.fees = p._fees;
    p.tax = p._tax;
    this.setStatus(p, 'processing', DETAILS.processing);
    this.put('rzpx_payout', p, faId ?? str(p.fund_account_id));
    this.emit(p, 'payout.initiated');
    const s = this.ctx.settings.get();
    const step = s.lifecycleStepMs;
    switch (outcome) {
      case 'pending':
        return;
      case 'pending_processed':
        this.ctx.jobs.schedule('rzpx.payout.step', s.pendingMs, { id: p.id, to: 'processed' });
        return;
      case 'pending_failed':
        this.ctx.jobs.schedule('rzpx.payout.step', s.pendingMs, { id: p.id, to: 'failed', reason: 'bank_failure' });
        return;
      case 'failed':
        this.ctx.jobs.schedule('rzpx.payout.step', step, { id: p.id, to: 'failed', reason: lastDigits(p) === 11 ? 'insufficient_funds' : this.failureReason(p) });
        return;
      case 'invalid_ifsc':
      case 'invalid_account':
        this.ctx.jobs.schedule('rzpx.payout.step', step, { id: p.id, to: 'failed', reason: outcome });
        return;
      case 'reversed':
        this.ctx.jobs.schedule('rzpx.payout.step', step, { id: p.id, to: 'processed', then: 'reversed' });
        return;
      default:
        this.ctx.jobs.schedule('rzpx.payout.step', step, { id: p.id, to: 'processed' });
    }
  }

  private failureReason(p: Json): string {
    const fa = this.ctx.store.get('rzpx_fund_account', String(p.fund_account_id));
    if (fa && fa.account_type === 'vpa') return 'vpa_failure';
    return 'bank_failure';
  }

  step(id: string, to: string, opts: { reason?: string; then?: string } = {}): Json {
    const p = this.ctx.store.get('rzpx_payout', id);
    if (!p) throw new RzpBad('The id provided does not exist');
    const s = this.ctx.settings.get();
    if (to === 'processed') {
      if (p.status !== 'processing') throw new RzpBad(`Payout in ${String(p.status)} state cannot be processed`);
      p.utr = `${p.mode === 'NEFT' ? 'HDFCN' : 'HDFCH'}${new Date(this.ctx.clock.now()).toISOString().slice(0, 10).replace(/-/g, '')}${digits(8)}`;
      this.setStatus(p, 'processed', DETAILS.processed);
      p._processed_at = this.nowS();
      this.put('rzpx_payout', p);
      this.emit(p, 'payout.processed');
      if (opts.then === 'reversed') this.ctx.jobs.schedule('rzpx.payout.step', s.reversalMs, { id, to: 'reversed' });
      return p;
    }
    if (to === 'reversed') {
      if (p.status !== 'processed') throw new RzpBad(`Payout in ${String(p.status)} state cannot be reversed`);
      this.setStatus(p, 'reversed', DETAILS.reversed);
      if (p._debited) this.ctx.settings.adjust('razorpayx', Number(p.amount) + Number(p._fees));
      this.put('rzpx_payout', p);
      this.emit(p, 'payout.reversed');
      return p;
    }
    if (to === 'failed') {
      if (p.status !== 'processing' && p.status !== 'queued') throw new RzpBad(`Payout in ${String(p.status)} state cannot be failed`);
      const d = DETAILS[opts.reason ?? 'bank_failure'] ?? DETAILS.bank_failure;
      this.setStatus(p, 'failed', d);
      p.utr = null;
      p.failure_reason = d.description;
      p.error = { description: d.description, source: d.source, reason: d.reason };
      if (p._debited) {
        this.ctx.settings.adjust('razorpayx', Number(p.amount) + Number(p._fees));
        p._debited = false;
      }
      this.put('rzpx_payout', p);
      this.emit(p, 'payout.failed');
      return p;
    }
    if (to === 'rejected') {
      if (p.status !== 'pending') throw new RzpBad(`Payout in ${String(p.status)} state cannot be rejected`);
      this.setStatus(p, 'rejected', DETAILS.rejected);
      this.put('rzpx_payout', p);
      this.emit(p, 'payout.rejected');
      return p;
    }
    if (to === 'approved') {
      if (p.status !== 'pending') throw new RzpBad(`Payout in ${String(p.status)} state cannot be approved`);
      p._outcome = 'processed';
      this.startProcessing(p);
      return p;
    }
    if (to === 'cancelled') {
      if (p.status !== 'queued' && p.status !== 'scheduled') throw new RzpBad('Only queued or scheduled payouts can be cancelled');
      this.setStatus(p, 'cancelled', DETAILS.cancelled);
      this.put('rzpx_payout', p);
      this.emit(p, 'payout.updated');
      return p;
    }
    if (to === 'processing') {
      if (p.status !== 'queued') throw new RzpBad(`Payout in ${String(p.status)} state cannot be dequeued`);
      if (p._outcome === 'queued') p._outcome = 'processed';
      this.startProcessing(p);
      return p;
    }
    throw new RzpBad(`Unknown transition ${to}`);
  }

  processQueued(): number {
    let n = 0;
    const queued = this.ctx.store.list('rzpx_payout', (p) => p.status === 'queued').sort((a, b) => Number(a.created_at) - Number(b.created_at));
    for (const p of queued) {
      const need = Number(p.amount) + Number(p._fees);
      if (need > this.ctx.settings.balance('razorpayx')) continue;
      this.step(String(p.id), 'processing');
      n++;
    }
    return n;
  }
}

function lastDigits(p: Json): number {
  return Math.abs(Number(p.amount)) % 100;
}

export function registerRazorpayx(app: FastifyInstance, ctx: Ctx): RazorpayxService {
  const svc = new RazorpayxService(ctx);

  ctx.jobs.register('rzpx.fav.complete', (d) => {
    svc.completeValidation(String(d.id), String(d.outcome ?? 'active'));
  });
  ctx.jobs.register('rzpx.payout.step', (d) => {
    const p = ctx.store.get('rzpx_payout', String(d.id));
    if (!p) return;
    try {
      svc.step(String(d.id), String(d.to), { reason: str(d.reason), then: str(d.then) });
    } catch (err) {
      if (!(err instanceof RzpBad)) throw err;
    }
  });

  ctx.transitions.register('rzpx_validation', 'complete_active', (id) => svc.completeValidation(id, 'active'));
  ctx.transitions.register('rzpx_validation', 'complete_invalid', (id) => svc.completeValidation(id, 'invalid'));
  ctx.transitions.register('rzpx_validation', 'complete_name_mismatch', (id) => svc.completeValidation(id, 'name_mismatch'));
  ctx.transitions.register('rzpx_validation', 'fail', (id) => svc.completeValidation(id, 'failed'));
  for (const to of ['processed', 'reversed', 'failed', 'rejected', 'approved', 'cancelled', 'processing']) {
    ctx.transitions.register('rzpx_payout', to === 'processing' ? 'dequeue' : to, (id, b) => svc.step(id, to, { reason: str(b.reason) }));
  }
  ctx.transitions.register('rzpx_fund_account', 'deactivate', (id) => {
    const fa = ctx.store.get('rzpx_fund_account', id);
    if (!fa) throw new RzpBad('The id provided does not exist');
    fa.active = false;
    return ctx.store.put('rzpx_fund_account', id, fa, { provider: PROVIDER });
  });

  type H = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown;
  const x = (fn: H): H => async (req, reply) => {
    if (!razorpayAuth(ctx, req, reply, 'x')) return reply;
    try {
      return await fn(req, reply);
    } catch (e) {
      if (e instanceof RzpBad) {
        if (e.status >= 500) return rzpError(reply, e.status, e.message, { code: 'SERVER_ERROR' });
        return rzpError(reply, e.status, e.message, { field: e.field });
      }
      throw e;
    }
  };

  app.post('/v1/contacts', x((req, reply) => {
    const r = svc.createContact(body(req));
    return sendRzp(reply, r.created ? 201 : 200, r.contact);
  }));

  app.get('/v1/contacts', x((req, reply) => {
    const q = query(req);
    const items = ctx.store.list('rzpx_contact', (c) => (!q.name || c.name === q.name) && (!q.email || c.email === q.email) && (!q.contact || c.contact === q.contact) && (!q.reference_id || c.reference_id === q.reference_id) && (!q.type || c.type === q.type));
    return sendRzp(reply, 200, collection(pageOf(items, q)));
  }));

  app.get('/v1/contacts/:id', x((req, reply) => {
    const c = ctx.store.get('rzpx_contact', params(req).id);
    return c ? sendRzp(reply, 200, c) : rzpNotFound(reply);
  }));

  app.patch('/v1/contacts/:id', x((req, reply) => {
    const c = ctx.store.get('rzpx_contact', params(req).id);
    if (!c) return rzpNotFound(reply);
    const b = body(req);
    for (const k of ['name', 'email', 'contact', 'type', 'reference_id']) if (str(b[k]) !== undefined) c[k] = str(b[k]);
    if (typeof b.active === 'boolean') c.active = b.active;
    if (b.notes !== undefined) c.notes = obj(b.notes);
    return sendRzp(reply, 200, ctx.store.put('rzpx_contact', String(c.id), c, { provider: PROVIDER }));
  }));

  app.post('/v1/fund_accounts', x((req, reply) => {
    const r = svc.createFundAccount(body(req));
    return sendRzp(reply, r.created ? 201 : 200, r.fa);
  }));

  app.get('/v1/fund_accounts', x((req, reply) => {
    const q = query(req);
    const items = ctx.store.list('rzpx_fund_account', (f) => (!q.contact_id || f.contact_id === q.contact_id) && (!q.account_type || f.account_type === q.account_type));
    return sendRzp(reply, 200, collection(pageOf(items, q)));
  }));

  app.post('/v1/fund_accounts/validations', x((req, reply) => sendRzp(reply, 200, svc.createValidation(body(req)))));

  app.get('/v1/fund_accounts/validations', x((req, reply) => {
    const q = query(req);
    return sendRzp(reply, 200, collection(pageOf(ctx.store.list('rzpx_validation'), q)));
  }));

  app.get('/v1/fund_accounts/validations/:id', x((req, reply) => {
    const v = ctx.store.get('rzpx_validation', params(req).id);
    return v ? sendRzp(reply, 200, v) : rzpNotFound(reply);
  }));

  app.get('/v1/fund_accounts/:id', x((req, reply) => {
    const f = ctx.store.get('rzpx_fund_account', params(req).id);
    return f ? sendRzp(reply, 200, f) : rzpNotFound(reply);
  }));

  app.patch('/v1/fund_accounts/:id', x((req, reply) => {
    const f = ctx.store.get('rzpx_fund_account', params(req).id);
    if (!f) return rzpNotFound(reply);
    const b = body(req);
    if (typeof b.active === 'boolean') f.active = b.active;
    else if (b.active === 'true' || b.active === 'false') f.active = b.active === 'true';
    else throw new RzpBad('The active field is required.', 'active');
    return sendRzp(reply, 200, ctx.store.put('rzpx_fund_account', String(f.id), f, { provider: PROVIDER }));
  }));

  app.post('/v1/payouts', x(async (req, reply) => {
    const key = header(req, 'x-payout-idempotency');
    if (!key) throw new RzpBad('X-Payout-Idempotency header is mandatory for creating a payout', 'X-Payout-Idempotency');
    if (key.length > 50 || /[^A-Za-z0-9_-]/.test(key)) throw new RzpBad('The X-Payout-Idempotency header format is invalid.', 'X-Payout-Idempotency');
    const b = body(req);
    const rec = idemLookup(ctx, 'rzpx.payout', key);
    if (rec) {
      if (!idemMatches(rec, b)) throw new RzpBad('Different request body sent for the same Idempotency Header', 'X-Payout-Idempotency');
      const cur = rec.entityId ? ctx.store.get('rzpx_payout', rec.entityId) : undefined;
      req.scenario = 'idempotent_replay';
      return sendRzp(reply, rec.status, cur ?? rec.response);
    }
    const amount = int(b.amount) ?? 0;
    const peek = amountPayoutOutcome(amount);
    if (peek === 'http500' && ctx.scenarios.failOnce(`rzpx.payout:${key}`)) {
      req.scenario = 'http500';
      return rzpError(reply, 500, 'We are facing some trouble completing your request at the moment. Please try again shortly.', { code: 'SERVER_ERROR' });
    }
    const { payout, outcome } = svc.createPayout(b);
    idemSave(ctx, 'rzpx.payout', key, b, { status: 200, response: payout, entityType: 'rzpx_payout', entityId: String(payout.id) });
    if (outcome === 'timeout_success') {
      req.scenario = 'timeout';
      await sleep(ctx.settings.get().payoutTimeoutSleepMs);
      return sendRzp(reply, 200, ctx.store.get('rzpx_payout', String(payout.id)) ?? payout);
    }
    req.scenario = outcome;
    return sendRzp(reply, 200, payout);
  }));

  app.get('/v1/payouts', x((req, reply) => {
    const q = query(req);
    if (!q.account_number) throw new RzpBad('The account number field is required.', 'account_number');
    if (ctx.settings.get().strictAuth && q.account_number !== ctx.cfg.credentials.razorpayx.accountNumber) throw new RzpBad('The account number is invalid', 'account_number');
    const items = ctx.store.list('rzpx_payout', (p) => {
      if (q.reference_id && p.reference_id !== q.reference_id) return false;
      if (q.fund_account_id && p.fund_account_id !== q.fund_account_id) return false;
      if (q.mode && p.mode !== q.mode) return false;
      if (q.status && p.status !== q.status) return false;
      if (q.contact_id) {
        const fa = ctx.store.get('rzpx_fund_account', String(p.fund_account_id));
        if (!fa || fa.contact_id !== q.contact_id) return false;
      }
      return true;
    });
    return sendRzp(reply, 200, collection(pageOf(items, q)));
  }));

  app.get('/v1/payouts/:id', x((req, reply) => {
    const p = ctx.store.get('rzpx_payout', params(req).id);
    return p ? sendRzp(reply, 200, p) : rzpNotFound(reply);
  }));

  app.post('/v1/payouts/:id/cancel', x((req, reply) => {
    if (!ctx.store.get('rzpx_payout', params(req).id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, svc.step(params(req).id, 'cancelled'));
  }));

  app.post('/v1/payouts/:id/approve', x((req, reply) => {
    if (!ctx.store.get('rzpx_payout', params(req).id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, svc.step(params(req).id, 'approved'));
  }));

  app.post('/v1/payouts/:id/reject', x((req, reply) => {
    if (!ctx.store.get('rzpx_payout', params(req).id)) return rzpNotFound(reply);
    return sendRzp(reply, 200, svc.step(params(req).id, 'rejected'));
  }));

  return svc;
}
