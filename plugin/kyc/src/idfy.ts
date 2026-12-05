import { asRecord, asString, envStr, firstHeader, sleep, uuid, type FastifyInstance, type FastifyReply, type FastifyRequest, type PluginContext } from '@velvet-plugin/shared';
import { callbackConfig, later, sendCallback } from './callbacks.js';
import { consentUrl, maybeAutoComplete } from './digilocker.js';
import type { IdfyTask, KycStore } from './store.js';
import { GSTIN_RE, PAN_RE, type BankOutcome, type PanOutcome, type VerdictEngine } from './verdicts.js';

interface Deps {
  ctx: PluginContext;
  store: KycStore;
  verdicts: VerdictEngine;
}

const credentials = (envStr('KYC_IDFY_CREDENTIALS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function err(reply: FastifyReply, status: number, error: string, message: string): FastifyReply {
  return reply.status(status).send({ error, message, status });
}

async function guard(ctx: PluginContext, req: FastifyRequest, reply: FastifyReply, target: string | undefined): Promise<boolean> {
  await ctx.scenarios.applyLatency(target, undefined);
  const account = firstHeader(req.headers['account-id']);
  const key = firstHeader(req.headers['api-key']);
  if (!account || !key || (ctx.strict && credentials.length > 0 && !credentials.includes(`${account}:${key}`)) || ctx.scenarios.take('auth_invalid', target, undefined)) {
    err(reply, 401, 'UNAUTHORIZED', 'Invalid account-id or api-key');
    return false;
  }
  if (ctx.scenarios.take('rate_limited', target, undefined)) {
    reply.header('retry-after', '10');
    err(reply, 429, 'RATE_LIMITED', 'Too many requests');
    return false;
  }
  if (ctx.scenarios.take('unavailable', target, undefined)) {
    err(reply, 503, 'SOURCE_DOWN', 'Source is down');
    return false;
  }
  if (target && ctx.scenarios.take('provider_error', target, undefined)) {
    err(reply, 500, 'INTERNAL_SERVER_ERROR', 'Internal server error');
    return false;
  }
  return true;
}

function envelope(ctx: PluginContext, body: Record<string, unknown>, type: string, action: string, status: IdfyTask['status'], result: Record<string, unknown>): IdfyTask {
  const now = new Date(ctx.clock.now()).toISOString();
  return {
    request_id: uuid(),
    task_id: asString(body.task_id) ?? uuid(),
    group_id: asString(body.group_id) ?? uuid(),
    type,
    action,
    status,
    created_at: now,
    ...(status === 'completed' ? { completed_at: now } : {}),
    result,
  };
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

export function registerIdfy(app: FastifyInstance, deps: Deps, prefix: string): void {
  const { ctx, store, verdicts } = deps;
  const p = (path: string) => `${prefix}${path}`;

  const dataOf = (req: FastifyRequest) => {
    const body = asRecord(req.body);
    return { body, data: asRecord(body.data) };
  };

  app.post(p('/tasks/sync/verify_with_source/ind_pan'), async (req, reply) => {
    const { body, data } = dataOf(req);
    const pan = String(data.id_number ?? '').toUpperCase().trim();
    if (!(await guard(ctx, req, reply, pan))) return reply;
    if (!pan) return err(reply, 400, 'BAD_REQUEST', 'data.id_number is required');
    const valid = PAN_RE.test(pan);
    const v = verdicts.pan(pan, asString(data.full_name), valid ? forcedPan(ctx, pan) : 'not_found');
    if (v.outcome === 'error') return err(reply, 500, 'SOURCE_ERROR', 'Source returned an error');
    if (v.outcome === 'slow') await sleep(4000);
    const source_output =
      v.outcome === 'not_found'
        ? { status: 'id_not_found', id_number: pan, pan_status: 'Not Found', source: 'NSDL' }
        : {
            status: 'id_found',
            id_number: pan,
            name_on_card: v.name,
            full_name: v.name,
            first_name: v.firstName,
            last_name: v.lastName ?? '',
            pan_status: v.panStatus === 'INOPERATIVE' ? 'Existing and Valid but event marked as Inoperative' : 'Existing and Valid',
            ...(v.seeding ? { aadhaar_seeding_status: v.seeding } : {}),
            category: v.category,
            source: 'NSDL',
          };
    const task = envelope(ctx, body, 'ind_pan', 'verify_with_source', 'completed', { source_output });
    store.putTask(task);
    store.record({ id: task.request_id, provider: 'idfy', kind: 'pan', key: pan, outcome: v.outcome, status: 'completed', request: body, response: task });
    ctx.hub.publish({ type: 'verification', upstream: 'idfy', summary: `PAN ${pan} → ${v.outcome}` });
    return reply.send(task);
  });

  app.post(p('/tasks/sync/verify_with_source/ind_pan_aadhaar_link'), async (req, reply) => {
    const { body, data } = dataOf(req);
    const pan = String(data.pan_number ?? data.id_number ?? '').toUpperCase().trim();
    if (!(await guard(ctx, req, reply, pan))) return reply;
    if (!PAN_RE.test(pan)) return err(reply, 422, 'UNPROCESSABLE_ENTITY', 'Invalid PAN');
    const v = verdicts.pan(pan, undefined, forcedPan(ctx, pan));
    const linkOutcome = v.outcome === 'not_found' ? 'id_not_found' : v.linked ? 'LINKED' : 'NOT_LINKED';
    const source_output: Record<string, unknown> = v.outcome === 'not_found' ? { status: 'id_not_found' } : { status: 'id_found', is_linked: linkOutcome, link_status: linkOutcome, pan_number: pan };
    const task = envelope(ctx, body, 'ind_pan_aadhaar_link', 'verify_with_source', 'completed', { source_output });
    store.putTask(task);
    store.record({ id: task.request_id, provider: 'idfy', kind: 'pan_aadhaar_link', key: pan, outcome: linkOutcome, status: 'completed', request: body, response: task });
    return reply.send(task);
  });

  app.post(p('/tasks/sync/verify_with_source/ind_gst_certificate'), async (req, reply) => {
    const { body, data } = dataOf(req);
    const gstin = String(data.gstin ?? '').toUpperCase().trim();
    if (!(await guard(ctx, req, reply, gstin))) return reply;
    const v = verdicts.gstin(gstin, GSTIN_RE.test(gstin) ? undefined : 'not_found');
    if (v.outcome === 'error') return err(reply, 500, 'SOURCE_ERROR', 'GST source unavailable');
    const source_output =
      v.outcome === 'not_found'
        ? { status: 'id_not_found', gstin }
        : {
            status: 'id_found',
            gstin,
            legal_name: v.legalName,
            trade_name: v.tradeName,
            gstin_status: v.status,
            constitution_of_business: v.constitution,
            date_of_registration: v.registrationDate,
            taxpayer_type: 'Regular',
            principal_place_of_business_fields: { principal_place_of_business_address: { address: v.address } },
          };
    const task = envelope(ctx, body, 'ind_gst_certificate', 'verify_with_source', 'completed', { source_output });
    store.putTask(task);
    store.record({ id: task.request_id, provider: 'idfy', kind: 'gstin', key: gstin, outcome: v.outcome, status: 'completed', request: body, response: task });
    ctx.hub.publish({ type: 'verification', upstream: 'idfy', summary: `GSTIN ${gstin} → ${v.outcome}` });
    return reply.send(task);
  });

  app.post(p('/tasks/sync/verify_with_source/validate_bank_account'), async (req, reply) => {
    const { body, data } = dataOf(req);
    const account = String(data.bank_account_no ?? '').replace(/\s/g, '');
    const ifsc = String(data.bank_ifsc_code ?? '').toUpperCase();
    if (!(await guard(ctx, req, reply, account))) return reply;
    if (!account || !ifsc) return err(reply, 400, 'BAD_REQUEST', 'data.bank_account_no and data.bank_ifsc_code are required');
    const v = verdicts.bank(account, ifsc, asString(data.name) ?? asString(data.full_name), forcedBank(ctx, account));
    if (v.outcome === 'error') return err(reply, 500, 'SOURCE_ERROR', 'Bank source unavailable');
    const ok = v.outcome === 'valid' || v.outcome === 'name_mismatch';
    const pending = v.outcome === 'pending';
    const result = ok
      ? { status: 'id_found', account_exists: 'YES', name_at_bank: v.beneName, bank_account_number: account, ifsc_code: ifsc, bank_name: v.bankName, message: 'Bank Account details verified successfully', utr: uuid().slice(0, 12).toUpperCase() }
      : pending
        ? { status: 'in_progress', account_exists: 'UNKNOWN', bank_account_number: account, ifsc_code: ifsc, message: 'Verification in progress' }
        : { status: 'id_not_found', account_exists: 'NO', bank_account_number: account, ifsc_code: ifsc, message: v.reason ?? 'Account does not exist' };
    const task = envelope(ctx, body, 'validate_bank_account', 'verify_with_source', pending ? 'in_progress' : 'completed', result);
    store.putTask(task);
    store.record({ id: task.request_id, provider: 'idfy', kind: 'bank', key: account, outcome: v.outcome, status: pending ? 'pending' : 'completed', request: body, response: task });
    ctx.hub.publish({ type: 'verification', upstream: 'idfy', summary: `Bank ${account}/${ifsc} → ${v.outcome}` });
    if (pending) {
      later(callbackConfig.asyncDelayMs, () => {
        task.status = 'completed';
        task.completed_at = new Date(ctx.clock.now()).toISOString();
        task.result = { status: 'id_found', account_exists: 'YES', name_at_bank: v.beneName, bank_account_number: account, ifsc_code: ifsc, bank_name: v.bankName, message: 'Bank Account details verified successfully' };
        store.update(task.request_id, { status: 'completed', outcome: 'valid', response: task });
        sendCallback(ctx, 'idfy', 'validate_bank_account.completed', { ...task });
      });
    }
    return reply.send(task);
  });

  app.post(p('/tasks/async/ind_digilocker_fetch_documents'), async (req, reply) => {
    const { body, data } = dataOf(req);
    if (!(await guard(ctx, req, reply, asString(data.reference_id)))) return reply;
    const redirectUrl = asString(data.redirect_url);
    if (!redirectUrl) return err(reply, 400, 'BAD_REQUEST', 'data.redirect_url is required');
    const task = envelope(ctx, body, 'ind_digilocker_fetch_documents', 'fetch_documents', 'in_progress', {});
    task.result = { redirect_url: consentUrl(ctx, task.request_id) };
    store.putTask(task);
    const s = store.putSession({
      requestId: task.request_id,
      provider: 'idfy',
      verificationId: asString(data.reference_id),
      redirectUrl,
      status: 'pending',
      taskId: task.task_id,
      groupId: task.group_id,
      createdAt: ctx.clock.now(),
    });
    store.record({ id: task.request_id, provider: 'idfy', kind: 'digilocker', key: s.verificationId ?? task.request_id, outcome: 'pending', status: 'pending', request: body, response: task });
    ctx.hub.publish({ type: 'verification', upstream: 'idfy', summary: `DigiLocker task ${task.request_id} created` });
    maybeAutoComplete(ctx, store, s);
    return reply.status(202).send({ request_id: task.request_id });
  });

  app.get(p('/tasks'), async (req, reply) => {
    const requestId = asString(asRecord(req.query).request_id);
    if (!(await guard(ctx, req, reply, requestId))) return reply;
    if (!requestId) return err(reply, 400, 'BAD_REQUEST', 'request_id is required');
    const task = store.task(requestId);
    if (!task) return err(reply, 404, 'NOT_FOUND', 'No task found for the given request_id');
    return reply.send([task]);
  });
}
