import { asRecord, asString, envStr, firstHeader, randomHex, sleep, type FastifyInstance, type FastifyReply, type FastifyRequest, type PluginContext } from '@velvet-plugin/shared';
import { callbackConfig, later, sendCallback } from './callbacks.js';
import { consentUrl, maybeAutoComplete, signzyEaadhaar } from './digilocker.js';
import type { KycStore } from './store.js';
import { GSTIN_RE, PAN_RE, type BankOutcome, type PanOutcome, type VerdictEngine } from './verdicts.js';

interface Deps {
  ctx: PluginContext;
  store: KycStore;
  verdicts: VerdictEngine;
}

const keys = (envStr('KYC_SIGNZY_KEYS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function err(reply: FastifyReply, status: number, name: string, message: string, reason?: string): FastifyReply {
  return reply.status(status).send({ error: { name, message, reason: reason ?? message, statusCode: status, status } });
}

async function guard(ctx: PluginContext, req: FastifyRequest, reply: FastifyReply, target: string | undefined): Promise<boolean> {
  await ctx.scenarios.applyLatency(target, undefined);
  const key = firstHeader(req.headers.authorization) ?? firstHeader(req.headers['x-api-key']);
  if (!key || (ctx.strict && keys.length > 0 && !keys.includes(key)) || ctx.scenarios.take('auth_invalid', target, undefined)) {
    err(reply, 401, 'Unauthorized', 'Authorization failed. Invalid or missing access token.');
    return false;
  }
  if (ctx.scenarios.take('rate_limited', target, undefined)) {
    reply.header('retry-after', '10');
    err(reply, 429, 'TooManyRequests', 'Rate limit exceeded');
    return false;
  }
  if (ctx.scenarios.take('unavailable', target, undefined)) {
    err(reply, 503, 'ServiceUnavailable', 'Source is temporarily unavailable');
    return false;
  }
  if (target && ctx.scenarios.take('provider_error', target, undefined)) {
    err(reply, 500, 'InternalServerError', 'Something went wrong while fetching from source');
    return false;
  }
  return true;
}

function forcedPan(ctx: PluginContext, pan: string): PanOutcome | undefined {
  if (ctx.scenarios.take('pan_not_found', pan, undefined)) return 'not_found';
  if (ctx.scenarios.take('pan_inoperative', pan, undefined)) return 'inoperative';
  if (ctx.scenarios.take('name_mismatch', pan)) return 'name_mismatch';
  return undefined;
}

function forcedBank(ctx: PluginContext, account: string): BankOutcome | undefined {
  if (ctx.scenarios.take('bank_invalid', account, undefined)) return 'not_found';
  if (ctx.scenarios.take('bank_pending', account, undefined)) return 'pending';
  if (ctx.scenarios.take('name_mismatch', account)) return 'name_mismatch';
  return undefined;
}

export function registerSignzy(app: FastifyInstance, deps: Deps, prefix: string): void {
  const { ctx, store, verdicts } = deps;
  const p = (path: string) => `${prefix}${path}`;

  app.post(p('/pan/fetchV2'), async (req, reply) => {
    const b = asRecord(req.body);
    const pan = String(b.number ?? b.panNumber ?? '').toUpperCase().trim();
    if (!(await guard(ctx, req, reply, pan))) return reply;
    if (!PAN_RE.test(pan)) return err(reply, 422, 'ValidationError', 'Invalid PAN number format', 'number must match [A-Z]{5}[0-9]{4}[A-Z]');
    const v = verdicts.pan(pan, asString(b.name), forcedPan(ctx, pan));
    if (v.outcome === 'error') return err(reply, 500, 'InternalServerError', 'Source unavailable, please retry');
    if (v.outcome === 'slow') await sleep(4000);
    const id = randomHex(12);
    const result =
      v.outcome === 'not_found'
        ? { number: pan, isValid: false, panStatus: 'INVALID', message: 'No record found for the given PAN', id }
        : {
            id,
            number: pan,
            name: v.name,
            firstName: v.firstName,
            middleName: '',
            lastName: v.lastName ?? '',
            typeOfHolder: v.category,
            isIndividual: v.category === 'Individual',
            isValid: true,
            panStatus: v.panStatus,
            panStatusCode: v.panStatus === 'VALID' ? 'E' : 'I',
            ...(v.seeding ? { aadhaarSeedingStatus: v.seeding, aadhaarSeedingStatusCode: v.seeding } : {}),
            lastUpdatedOn: '15/04/2025',
            ...(b.returnIndividualTaxComplianceInfo === 'true' || b.returnIndividualTaxComplianceInfo === true
              ? { individualTaxComplianceStatus: v.panStatus === 'VALID' ? 'Operative PAN' : 'Inoperative PAN', isSpecifiedPerson: 'No' }
              : {}),
          };
    store.record({ id, provider: 'signzy', kind: 'pan', key: pan, outcome: v.outcome, status: 'completed', request: b, response: result });
    ctx.hub.publish({ type: 'verification', upstream: 'signzy', summary: `PAN ${pan} → ${v.outcome}` });
    return reply.send({ result });
  });

  app.post(p('/pan-aadhaar-link/status'), async (req, reply) => {
    const b = asRecord(req.body);
    const pan = String(b.panNumber ?? b.pan ?? b.number ?? '').toUpperCase().trim();
    if (!(await guard(ctx, req, reply, pan))) return reply;
    if (!PAN_RE.test(pan)) return err(reply, 422, 'ValidationError', 'Invalid PAN number format');
    const v = verdicts.pan(pan, undefined, forcedPan(ctx, pan));
    if (v.outcome === 'not_found') return err(reply, 404, 'NotFound', 'PAN not found');
    const id = randomHex(12);
    const result = { id, panNumber: pan, linkStatus: v.linked ? 'LINKED' : 'NOT_LINKED', status: v.linked ? 'LINKED' : 'NOT_LINKED', message: v.linked ? 'Your PAN is linked to Aadhaar Number' : 'PAN not linked with Aadhaar' };
    store.record({ id, provider: 'signzy', kind: 'pan_aadhaar_link', key: pan, outcome: result.linkStatus, status: 'completed', request: b, response: result });
    return reply.send({ result });
  });

  app.post(p('/gst/gstn-detailed-search'), async (req, reply) => {
    const b = asRecord(req.body);
    const gstin = String(b.gstin ?? '').toUpperCase().trim();
    if (!(await guard(ctx, req, reply, gstin))) return reply;
    if (!GSTIN_RE.test(gstin)) return err(reply, 422, 'ValidationError', 'Invalid GSTIN format');
    const v = verdicts.gstin(gstin, ctx.scenarios.take('provider_error', gstin) ? 'error' : undefined);
    if (v.outcome === 'error') return err(reply, 500, 'InternalServerError', 'GST portal unavailable');
    const id = randomHex(12);
    const result =
      v.outcome === 'not_found'
        ? { id, gstin, message: 'GSTIN not found', gstnDetailed: {} }
        : {
            id,
            gstin,
            gstnDetailed: {
              gstin,
              legalNameOfBusiness: v.legalName,
              tradeNameOfBusiness: v.tradeName,
              gstnStatus: v.status,
              gstinStatus: v.status,
              constitutionOfBusiness: v.constitution,
              taxPayerType: 'Regular',
              registrationDate: v.registrationDate,
              cancellationDate: v.status === 'Cancelled' ? '31/03/2025' : '',
              stateJurisdiction: 'Mumbai',
              centreJurisdiction: 'Range-I',
              principalPlaceAddress: { address: v.address, natureOfPrincipalPlaceOfBusiness: 'Supplier of Services' },
              natureOfBusinessActivities: ['Supplier of Services'],
            },
          };
    store.record({ id, provider: 'signzy', kind: 'gstin', key: gstin, outcome: v.outcome, status: 'completed', request: b, response: result });
    ctx.hub.publish({ type: 'verification', upstream: 'signzy', summary: `GSTIN ${gstin} → ${v.outcome}` });
    return reply.send({ result });
  });

  app.post(p('/digilocker/createUrl'), async (req, reply) => {
    const b = asRecord(req.body);
    if (!(await guard(ctx, req, reply, undefined))) return reply;
    const redirectUrl = asString(b.redirectUrl);
    if (!redirectUrl) return err(reply, 422, 'ValidationError', 'redirectUrl is required');
    const requestId = `dl-${randomHex(10)}`;
    const s = store.putSession({ requestId, provider: 'signzy', redirectUrl, status: 'pending', createdAt: ctx.clock.now() });
    const result = { url: consentUrl(ctx, requestId), requestId, expiresAt: new Date(ctx.clock.now() + 3600_000).toISOString() };
    store.record({ id: requestId, provider: 'signzy', kind: 'digilocker', key: requestId, outcome: 'pending', status: 'pending', request: b, response: result });
    ctx.hub.publish({ type: 'verification', upstream: 'signzy', summary: `DigiLocker session ${requestId} created` });
    maybeAutoComplete(ctx, store, s);
    return reply.send({ result });
  });

  app.post(p('/digilocker/getEaadhaar'), async (req, reply) => {
    const b = asRecord(req.body);
    const requestId = String(b.requestId ?? '');
    if (!(await guard(ctx, req, reply, requestId))) return reply;
    const s = store.session(requestId);
    if (!s) return err(reply, 404, 'NotFound', 'Invalid requestId');
    if (s.status === 'pending') return err(reply, 409, 'Conflict', 'User has not completed the DigiLocker consent yet');
    if (s.status !== 'completed') return reply.send({ result: { requestId, status: s.status, message: 'User denied consent' } });
    return reply.send({ result: signzyEaadhaar(s) });
  });

  app.post(p('/bankaccountverification/bankaccountverifications'), async (req, reply) => {
    const b = asRecord(req.body);
    const account = String(b.beneficiaryAccount ?? '').replace(/\s/g, '');
    const ifsc = String(b.beneficiaryIFSC ?? '').toUpperCase();
    if (!(await guard(ctx, req, reply, account))) return reply;
    if (!account || !ifsc) return err(reply, 422, 'ValidationError', 'beneficiaryAccount and beneficiaryIFSC are required');
    const v = verdicts.bank(account, ifsc, asString(b.beneficiaryName), forcedBank(ctx, account));
    if (v.outcome === 'error') return err(reply, 500, 'InternalServerError', 'Bank is not responding, please retry');
    const id = randomHex(12);
    const rrn = randomHex(6).toUpperCase();
    const audit = { nature: 'Bank Account Verification', value: account, timestamp: new Date(ctx.clock.now()).toISOString() };
    const ok = v.outcome === 'valid' || v.outcome === 'name_mismatch';
    const pending = v.outcome === 'pending';
    const result = {
      id,
      active: ok ? 'yes' : 'no',
      reason: ok || pending ? '' : v.reason,
      nameMatch: ok ? (v.outcome === 'name_mismatch' ? 'no' : 'yes') : 'no',
      mobileMatch: 'na',
      signzyReferenceId: id,
      auditTrail: audit,
      bankTransfer: ok
        ? { response: 'Transaction Successful', bankRRN: rrn, beneName: v.beneName, beneMMID: '', beneMobile: '', beneIFSC: ifsc }
        : { response: pending ? 'Transaction Pending' : 'Transaction Failed', bankRRN: '', beneName: '', beneMMID: '', beneMobile: '', beneIFSC: ifsc },
    };
    store.record({ id, provider: 'signzy', kind: 'bank', key: account, outcome: v.outcome, status: pending ? 'pending' : 'completed', request: b, response: result });
    ctx.hub.publish({ type: 'verification', upstream: 'signzy', summary: `Bank ${account}/${ifsc} → ${v.outcome}` });
    if (pending) {
      later(callbackConfig.asyncDelayMs, () => {
        const done = { ...result, active: 'yes', reason: '', nameMatch: 'yes', bankTransfer: { response: 'Transaction Successful', bankRRN: rrn, beneName: v.beneName, beneMMID: '', beneMobile: '', beneIFSC: ifsc } };
        store.update(id, { status: 'completed', outcome: 'valid', response: done });
        sendCallback(ctx, 'signzy', 'bank_account_verification.completed', { event: 'bank_account_verification.completed', id, status: 'completed', result: done });
      });
    }
    return reply.send({ result });
  });
}
