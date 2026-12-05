import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { body, cashfreeHeaderAuth, cfError, origin, params, query, sendCf, type Ctx } from '../context.js';
import { INVALID_GSTINS, INVALID_PANS, VALID_GSTINS, VALID_PANS } from '../scenarios.js';
import { digits, istIso, obj, str, upperName, type Json } from '../util.js';
import { evaluateBank, nameMatchResult, nameScore, type BankCheck } from './bank.js';
import { CfBad } from './cashfree-pg.js';
import { bankName } from './common.js';

const PROVIDER = 'cashfree_verification';
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const DOCS = ['AADHAAR', 'PAN', 'DRIVING_LICENSE'];
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const PAN_TYPES: Record<string, string> = {
  P: 'Individual or Person',
  C: 'Company',
  H: 'Hindu Undivided Family (HUF)',
  F: 'Firm',
  A: 'Association of Persons (AOP)',
  T: 'Trust',
  B: 'Body of Individuals (BOI)',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
  G: 'Government',
};

const STATES: Record<string, string> = {
  '05': 'Uttarakhand',
  '07': 'Delhi',
  '09': 'Uttar Pradesh',
  '19': 'West Bengal',
  '24': 'Gujarat',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '36': 'Telangana',
};

function refId(): number {
  return Number(digits(7));
}

function ddmmyyyy(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

export interface DigilockerDecision {
  decision: 'allow' | 'deny' | 'expire';
  mobile?: string;
  name?: string;
  dob?: string;
  gender?: string;
  aadhaarLast4?: string;
}

export class VrsService {
  constructor(private readonly ctx: Ctx) {}

  private outcome(resource: string, value: string, extra: Json): string | undefined {
    return this.ctx.scenarios.consume(PROVIDER, resource, { [resource]: value, ...extra })?.outcome;
  }

  pan(b: Json): Json {
    const pan = str(b.pan)?.toUpperCase();
    if (!pan) throw new CfBad(400, 'pan : is missing in the request', 'pan_missing', 'validation_error');
    if (!PAN_RE.test(pan)) throw new CfBad(400, 'pan : invalid value provided', 'pan_invalid', 'validation_error');
    const name = str(b.name);
    const armed = this.outcome('pan', pan, { name });
    const lenient = this.ctx.settings.get().lenientVrs;
    const result = armed ?? (VALID_PANS.includes(pan) ? 'valid' : INVALID_PANS.includes(pan) ? 'invalid' : lenient ? 'valid' : 'invalid');
    const ref = refId();
    let res: Json;
    if (result === 'invalid' || result === 'failed') {
      res = { reference_id: ref, pan, name_provided: name ?? null, valid: false, message: 'Invalid PAN', pan_status: 'INVALID', registered_name: null, type: null };
    } else {
      const registered = result === 'name_mismatch' ? 'SOMEONE ELSE' : upperName(name, 'TEST PAN HOLDER');
      const score = name ? nameScore(registered, name) : 100;
      const inoperative = result === 'inoperative';
      res = {
        reference_id: ref,
        pan,
        type: PAN_TYPES[pan[3]] ?? 'Individual or Person',
        registered_name: registered,
        name_provided: name ?? null,
        valid: true,
        message: 'PAN verified successfully',
        name_match_score: score,
        name_match_result: nameMatchResult(score),
        aadhaar_seeding_status: inoperative ? 'N' : 'Y',
        aadhaar_seeding_status_desc: inoperative ? 'Aadhaar is not linked to PAN' : 'Aadhaar is linked to PAN',
        last_updated_at: ddmmyyyy(this.ctx.clock.now() - 86_400_000 * 90),
        name_pan_card: registered,
        pan_status: inoperative ? 'INOPERATIVE' : 'VALID',
      };
    }
    this.ctx.store.put('vrs_pan', String(ref), res, { provider: PROVIDER });
    return res;
  }

  gstin(b: Json): Json {
    const g = (str(b.GSTIN) ?? str(b.gstin))?.toUpperCase();
    if (!g) throw new CfBad(400, 'GSTIN : is missing in the request', 'GSTIN_missing', 'validation_error');
    if (!GSTIN_RE.test(g)) throw new CfBad(400, 'GSTIN : invalid value provided', 'GSTIN_invalid', 'validation_error');
    const armed = this.outcome('gstin', g, { business_name: b.business_name });
    const lenient = this.ctx.settings.get().lenientVrs;
    const result = armed ?? (VALID_GSTINS.includes(g) ? 'valid' : INVALID_GSTINS.includes(g) ? 'invalid' : lenient ? 'valid' : 'invalid');
    const ref = refId();
    let res: Json;
    if (result === 'invalid' || result === 'failed') {
      res = { reference_id: ref, GSTIN: g, valid: false, message: "GSTIN Doesn't Exist" };
    } else {
      const state = STATES[g.slice(0, 2)] ?? 'Karnataka';
      const legal = upperName(str(b.business_name), 'VELVET TEST TRADERS PRIVATE LIMITED');
      res = {
        reference_id: ref,
        GSTIN: g,
        legal_name_of_business: result === 'name_mismatch' ? 'SOMEONE ELSE PRIVATE LIMITED' : legal,
        trade_name_of_business: result === 'name_mismatch' ? 'SOMEONE ELSE' : legal,
        center_jurisdiction: `Commissionerate - ${state.toUpperCase()},Division - CENTRAL,Range - RANGE-I`,
        state_jurisdiction: `State - ${state},Zone - Zone 1,Circle - Circle 1`,
        date_of_registration: '2019-07-01',
        constitution_of_business: g[5] === 'P' ? 'Proprietorship' : 'Private Limited Company',
        taxpayer_type: 'Regular',
        gst_in_status: result === 'inactive' ? 'Cancelled' : 'Active',
        last_update_date: istIso(this.ctx.clock.now() - 86_400_000 * 30).slice(0, 10),
        nature_of_business_activities: ['Supplier of Services'],
        principal_place_address: `12, Test Business Park, MG Road, ${state}, 560001`,
        principal_place_split_address: {
          flat_number: '12',
          building_name: 'Test Business Park',
          building_number: '',
          street: 'MG Road',
          location: 'Central',
          district: 'Central',
          city: 'Test City',
          state,
          pincode: '560001',
          latitude: '',
          longitude: '',
        },
        additional_address_array: [],
        valid: true,
        message: 'GSTIN Exists',
      };
    }
    this.ctx.store.put('vrs_gstin', String(ref), res, { provider: PROVIDER });
    return res;
  }

  private bankView(ref: number, b: Json, r: BankCheck): Json {
    const ifsc = (str(b.ifsc) ?? '').toUpperCase();
    return {
      reference_id: ref,
      name_at_bank: r.nameAtBank,
      bank_name: r.bankName,
      city: 'MUMBAI',
      micr: Number(digits(9)),
      branch: 'MAIN BRANCH',
      account_status: r.status === 'PENDING' ? 'RECEIVED' : r.status,
      account_status_code: r.code,
      ifsc_details: {
        bank: bankName(ifsc),
        ifsc,
        micr: null,
        nbin: Number(digits(4)),
        address: 'Main Branch, Fort, Mumbai',
        city: 'MUMBAI',
        state: 'MAHARASHTRA',
        branch: 'MAIN BRANCH',
        ifsc_subcode: ifsc.slice(5),
        category: 'DIRECT_MEMBER',
        swift_code: null,
      },
      utr: r.status === 'VALID' ? digits(12) : null,
      name_match_score: r.nameMatchScore !== null ? r.nameMatchScore.toFixed(2) : null,
      name_match_result: r.nameMatchResult,
      bank_account: str(b.bank_account) ?? null,
    };
  }

  bankSync(b: Json): Json {
    const acc = str(b.bank_account);
    if (!acc) throw new CfBad(400, 'bank_account : is missing in the request', 'bank_account_missing', 'validation_error');
    const ifsc = str(b.ifsc);
    if (!ifsc) throw new CfBad(400, 'ifsc : is missing in the request', 'ifsc_missing', 'validation_error');
    const r = evaluateBank(this.ctx, { account: acc, ifsc, name: str(b.name), provider: PROVIDER });
    const ref = refId();
    const view = this.bankView(ref, b, r);
    this.ctx.store.put('vrs_bank', String(ref), view, { provider: PROVIDER });
    return view;
  }

  bankAsync(b: Json): Json {
    const acc = str(b.bank_account);
    if (!acc) throw new CfBad(400, 'bank_account : is missing in the request', 'bank_account_missing', 'validation_error');
    const ifsc = str(b.ifsc);
    if (!ifsc) throw new CfBad(400, 'ifsc : is missing in the request', 'ifsc_missing', 'validation_error');
    const r = evaluateBank(this.ctx, { account: acc, ifsc, name: str(b.name), provider: PROVIDER });
    const ref = refId();
    const view: Json = { reference_id: ref, account_status: 'RECEIVED', account_status_code: 'RECEIVED', bank_account: acc, user_id: str(b.user_id) ?? null, _final: r as unknown as Json, _input: b };
    this.ctx.store.put('vrs_bank', String(ref), view, { provider: PROVIDER });
    if (r.status !== 'PENDING') this.ctx.jobs.schedule('vrs.bank.complete', this.ctx.settings.get().validationDelayMs, { ref });
    return view;
  }

  completeBank(ref: string, force?: 'VALID' | 'INVALID'): Json {
    const v = this.ctx.store.get('vrs_bank', ref);
    if (!v) throw new CfBad(404, 'reference_id not found', 'reference_id_not_found', 'validation_error');
    if (v.account_status !== 'RECEIVED') return v;
    const input = obj(v._input);
    let r = obj(v._final) as unknown as BankCheck;
    if (force === 'VALID') {
      const holder = upperName(str(input.name));
      r = { ...r, status: 'VALID', code: 'ACCOUNT_IS_VALID', nameAtBank: holder, nameMatchScore: 100, nameMatchResult: 'DIRECT_MATCH' };
    } else if (force === 'INVALID') {
      r = { ...r, status: 'INVALID', code: 'INVALID_ACCOUNT_FAIL', nameAtBank: null, nameMatchScore: null, nameMatchResult: null };
    }
    const view = { ...this.bankView(Number(ref), input, r), user_id: v.user_id ?? null };
    this.ctx.store.put('vrs_bank', ref, view, { provider: PROVIDER });
    this.ctx.webhooks.cashfree('kyc_cashfree', 'BANK_ACCOUNT_VERIFICATION_STATUS_UPDATE', view, { entityType: 'vrs_bank', entityId: ref }, { event_type: 'BANK_ACCOUNT_VERIFICATION_STATUS_UPDATE', version: 'v1' });
    return view;
  }

  digilockerCreate(b: Json, base: string): Json {
    const vid = str(b.verification_id);
    if (!vid) throw new CfBad(400, 'verification_id : is missing in the request', 'verification_id_missing', 'validation_error');
    if (!/^[A-Za-z0-9_.-]{1,50}$/.test(vid)) throw new CfBad(400, 'verification_id : invalid value provided', 'verification_id_invalid', 'validation_error');
    if (this.ctx.store.get('vrs_digilocker', vid)) throw new CfBad(409, 'verification_id already exists', 'verification_id_already_exists', 'validation_error');
    const redirect = str(b.redirect_url);
    if (!redirect) throw new CfBad(400, 'redirect_url : is missing in the request', 'redirect_url_missing', 'validation_error');
    try {
      new URL(redirect);
    } catch {
      throw new CfBad(400, 'redirect_url : invalid value provided', 'redirect_url_invalid', 'validation_error');
    }
    const docs = Array.isArray(b.document_requested) ? b.document_requested.map((d) => String(d).toUpperCase()) : ['AADHAAR'];
    const bad = docs.find((d) => !DOCS.includes(d));
    if (bad) throw new CfBad(400, `document_requested : ${bad} is not supported`, 'document_requested_invalid', 'validation_error');
    const flow = str(b.user_flow) ?? 'signup';
    if (flow !== 'signup' && flow !== 'signin') throw new CfBad(400, 'user_flow : invalid value provided', 'user_flow_invalid', 'validation_error');
    const ref = refId();
    const session: Json = {
      verification_id: vid,
      reference_id: ref,
      url: `${base}/_checkout/digilocker/${ref}`,
      status: 'PENDING',
      document_requested: docs,
      redirect_url: redirect,
      user_flow: flow,
      user_details: null,
      document_consent: null,
      document_consent_validity: null,
      _created: this.ctx.clock.now(),
    };
    this.ctx.store.put('vrs_digilocker', vid, session, { provider: PROVIDER });
    this.ctx.jobs.schedule('vrs.digilocker.expire', 10 * 60_000, { vid });
    return session;
  }

  findSession(q: Record<string, string>): Json | undefined {
    if (q.verification_id) return this.ctx.store.get('vrs_digilocker', q.verification_id);
    if (q.reference_id) return this.ctx.store.find('vrs_digilocker', (s) => String(s.reference_id) === String(q.reference_id));
    return undefined;
  }

  byReference(ref: string): Json | undefined {
    return this.ctx.store.find('vrs_digilocker', (s) => String(s.reference_id) === String(ref));
  }

  decide(vid: string, d: DigilockerDecision): { session: Json; redirect?: string; error?: string } {
    const s = this.ctx.store.get('vrs_digilocker', vid);
    if (!s) throw new CfBad(404, 'verification_id not found', 'verification_id_not_found', 'validation_error');
    if (s.status !== 'PENDING') return { session: s, redirect: str(s.redirect_url), error: `This request is already ${String(s.status)}` };
    if (d.decision === 'allow') {
      const mobile = (d.mobile ?? '').replace(/\D/g, '').slice(-10);
      if (!/^9988\d{6}$/.test(mobile) && !this.ctx.settings.get().lenientVrs) {
        return { session: s, error: 'No DigiLocker account is linked to this mobile number. Use a number starting with 9988.' };
      }
      const last4 = (d.aadhaarLast4 ?? '').replace(/\D/g, '').slice(-4);
      s.status = 'AUTHENTICATED';
      s.user_details = {
        name: upperName(d.name, 'TEST CREATOR'),
        dob: d.dob && /^\d{4}-\d{2}-\d{2}$/.test(d.dob) ? d.dob.split('-').reverse().join('-') : '01-01-1995',
        gender: d.gender === 'F' || d.gender === 'O' ? d.gender : 'M',
        eaadhaar: 'Y',
        mobile,
      };
      s._aadhaar_last4 = last4.length === 4 ? last4 : mobile.slice(-4);
      s.document_consent = s.document_requested;
      s.document_consent_validity = istIso(this.ctx.clock.now() + 30 * 86_400_000);
    } else if (d.decision === 'deny') {
      s.status = 'CONSENT_DENIED';
    } else {
      s.status = 'EXPIRED';
    }
    this.ctx.store.put('vrs_digilocker', vid, s, { provider: PROVIDER });
    this.emitDigilocker(s);
    return { session: s, redirect: str(s.redirect_url) };
  }

  private emitDigilocker(s: Json): void {
    const type = s.status === 'AUTHENTICATED' ? 'DIGILOCKER_VERIFICATION_SUCCESS' : s.status === 'EXPIRED' ? 'DIGILOCKER_VERIFICATION_LINK_EXPIRED' : 'DIGILOCKER_VERIFICATION_FAILURE';
    const data = {
      verification_id: s.verification_id,
      reference_id: s.reference_id,
      status: s.status,
      document_requested: s.document_requested,
      document_consent: s.document_consent,
      user_details: s.user_details,
    };
    this.ctx.webhooks.cashfree('kyc_cashfree', type, data, { entityType: 'vrs_digilocker', entityId: String(s.verification_id) }, { event_type: type, version: 'v1' });
  }

  document(s: Json, docType: string, base: string): Json {
    const type = docType.toUpperCase();
    if (!DOCS.includes(type)) throw new CfBad(400, 'document_type : invalid value provided', 'document_type_invalid', 'validation_error');
    if (s.status !== 'AUTHENTICATED') throw new CfBad(400, `verification is ${String(s.status)}`, 'verification_not_authenticated', 'validation_error');
    const consent = Array.isArray(s.document_consent) ? (s.document_consent as string[]) : [];
    if (!consent.includes(type)) throw new CfBad(400, `${type} was not consented by the user`, 'document_not_consented', 'validation_error');
    const u = obj(s.user_details);
    const name = String(u.name ?? 'TEST CREATOR');
    if (type === 'AADHAAR') {
      const dob = String(u.dob ?? '01-01-1995');
      return {
        status: 'SUCCESS',
        message: 'Aadhaar Card Exists',
        reference_id: s.reference_id,
        verification_id: s.verification_id,
        uid: `xxxxxxxx${String(s._aadhaar_last4 ?? '1234')}`,
        care_of: 'S/O: TEST GUARDIAN',
        dob,
        gender: u.gender ?? 'M',
        name,
        photo_link: PHOTO,
        split_address: {
          country: 'India',
          dist: 'Mumbai Suburban',
          house: '12',
          landmark: 'Near Test Park',
          pincode: '400050',
          po: 'Bandra West',
          state: 'Maharashtra',
          street: 'Hill Road',
          subdist: 'Andheri',
          vtc: 'Mumbai',
          locality: 'Bandra West',
        },
        xml_file: `${base}/_checkout/digilocker/${String(s.reference_id)}/aadhaar.xml`,
        year_of_birth: dob.slice(-4),
      };
    }
    if (type === 'PAN') {
      return { status: 'SUCCESS', reference_id: s.reference_id, verification_id: s.verification_id, pan: 'ABCPV1234D', name_pan_card: name, father_name: 'TEST GUARDIAN', dob: u.dob ?? '01-01-1995', gender: u.gender ?? 'M' };
    }
    return {
      status: 'SUCCESS',
      reference_id: s.reference_id,
      verification_id: s.verification_id,
      dl_number: 'MH0120190012345',
      name,
      dob: u.dob ?? '01-01-1995',
      validity: { non_transport: '2019-01-01 to 2039-01-01', transport: null },
      address: 'Hill Road, Bandra West, Mumbai, Maharashtra 400050',
    };
  }
}

export function registerVrs(app: FastifyInstance, ctx: Ctx): VrsService {
  const svc = new VrsService(ctx);
  const c = ctx.cfg.credentials;
  const pairs = [
    { id: c.cashfreeVerification.clientId, secret: c.cashfreeVerification.clientSecret },
    { id: c.cashfreePayout.clientId, secret: c.cashfreePayout.clientSecret },
  ];

  ctx.jobs.register('vrs.digilocker.expire', (d) => {
    const s = ctx.store.get('vrs_digilocker', String(d.vid));
    if (s && s.status === 'PENDING') svc.decide(String(d.vid), { decision: 'expire' });
  });
  ctx.jobs.register('vrs.bank.complete', (d) => {
    svc.completeBank(String(d.ref));
  });

  ctx.transitions.register('vrs_digilocker', 'authenticate', (id, b) =>
    svc.decide(id, { decision: 'allow', mobile: str(b.mobile) ?? '9988001234', name: str(b.name), dob: str(b.dob), gender: str(b.gender), aadhaarLast4: str(b.aadhaarLast4) }),
  );
  ctx.transitions.register('vrs_digilocker', 'deny', (id) => svc.decide(id, { decision: 'deny' }));
  ctx.transitions.register('vrs_digilocker', 'expire', (id) => svc.decide(id, { decision: 'expire' }));
  ctx.transitions.register('vrs_bank', 'complete_valid', (id) => svc.completeBank(id, 'VALID'));
  ctx.transitions.register('vrs_bank', 'complete_invalid', (id) => svc.completeBank(id, 'INVALID'));

  type H = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown;
  const vrs = (fn: H): H => async (req, reply) => {
    if (!cashfreeHeaderAuth(ctx, req, reply, pairs, { status: 401, message: 'Invalid clientId and clientSecret combination', code: 'authentication_failed', type: 'authentication_error' })) {
      return reply;
    }
    try {
      return await fn(req, reply);
    } catch (e) {
      if (e instanceof CfBad) return cfError(reply, e.status, e.message, e.code, e.type);
      throw e;
    }
  };

  app.post('/verification/pan', vrs((req, reply) => sendCf(reply, 200, svc.pan(body(req)))));
  app.get('/verification/pan/:reference_id', vrs((req, reply) => {
    const r = ctx.store.get('vrs_pan', params(req).reference_id);
    return r ? sendCf(reply, 200, r) : cfError(reply, 404, 'reference_id not found', 'reference_id_not_found', 'validation_error');
  }));
  app.post('/verification/gstin', vrs((req, reply) => sendCf(reply, 200, svc.gstin(body(req)))));
  app.post('/verification/bank-account/sync', vrs((req, reply) => sendCf(reply, 200, svc.bankSync(body(req)))));
  app.post('/verification/bank-account/async', vrs((req, reply) => sendCf(reply, 200, svc.bankAsync(body(req)))));
  app.get('/verification/bank-account', vrs((req, reply) => {
    const q = query(req);
    const ref = q.reference_id;
    if (!ref) throw new CfBad(400, 'reference_id : is missing in the request', 'reference_id_missing', 'validation_error');
    const r = ctx.store.get('vrs_bank', ref);
    return r ? sendCf(reply, 200, r) : cfError(reply, 404, 'reference_id not found', 'reference_id_not_found', 'validation_error');
  }));

  app.post('/verification/digilocker', vrs((req, reply) => sendCf(reply, 200, svc.digilockerCreate(body(req), origin(ctx, req)))));
  app.post('/verification/digilocker/verify-account', vrs((req, reply) => {
    const b = body(req);
    const vid = str(b.verification_id);
    if (!vid) throw new CfBad(400, 'verification_id : is missing in the request', 'verification_id_missing', 'validation_error');
    const mobile = (str(b.mobile_number) ?? '').replace(/\D/g, '').slice(-10);
    if (mobile.length !== 10) throw new CfBad(400, 'mobile_number : invalid value provided', 'mobile_number_invalid', 'validation_error');
    const exists = /^9988\d{6}$/.test(mobile) || ctx.settings.get().lenientVrs;
    return sendCf(reply, 200, {
      verification_id: vid,
      reference_id: refId(),
      status: exists ? 'ACCOUNT_EXIST' : 'ACCOUNT_NOT_EXIST',
      digilocker_id: exists ? `dl-${digits(8)}` : null,
      user_flow: exists ? 'signin' : 'signup',
    });
  }));
  app.get('/verification/digilocker', vrs((req, reply) => {
    const q = query(req);
    if (!q.verification_id && !q.reference_id) throw new CfBad(400, 'verification_id or reference_id is required', 'verification_id_missing', 'validation_error');
    const s = svc.findSession(q);
    return s ? sendCf(reply, 200, s) : cfError(reply, 404, 'verification_id not found', 'verification_id_not_found', 'validation_error');
  }));
  app.get('/verification/digilocker/document/:document_type', vrs((req, reply) => {
    const q = query(req);
    if (!q.verification_id && !q.reference_id) throw new CfBad(400, 'verification_id or reference_id is required', 'verification_id_missing', 'validation_error');
    const s = svc.findSession(q);
    if (!s) return cfError(reply, 404, 'verification_id not found', 'verification_id_not_found', 'validation_error');
    return sendCf(reply, 200, svc.document(s, params(req).document_type, origin(ctx, req)));
  }));
  app.post('/verification/api/v1/credentials/verify', vrs((_req, reply) => sendCf(reply, 200, { status: 'SUCCESS', message: 'Credentials are valid' })));

  return svc;
}
