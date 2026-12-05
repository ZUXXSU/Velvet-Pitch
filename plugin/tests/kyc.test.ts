import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { expectRefusal, freePort, http, spawnNode, startSink, waitFor, type Service, type Sink } from './harness.ts';

const SECRET = 'local-kyc-webhook-secret';

describe('kyc emulator', () => {
  let svc: Service;
  let sink: Sink;
  let base: string;
  const sz = { authorization: 'local-signzy-key' };
  const idfy = { 'account-id': 'local-idfy-account', 'api-key': 'local-idfy-key' };
  const task = (data: Record<string, unknown>) => ({ task_id: 't1', group_id: 'g1', data });

  before(async () => {
    sink = await startSink();
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    svc = spawnNode({
      cwd: 'kyc',
      args: ['dist/server.js'],
      env: { APP_ENV: 'local', PORT: String(port), HOST: '127.0.0.1', KYC_CALLBACK_BASE: sink.base, KYC_WEBHOOK_SECRET: SECRET, KYC_ASYNC_DELAY_MS: '100' },
    });
    await waitFor(`${base}/__admin/health`);
  });

  after(async () => {
    await svc.stop();
    await sink.close();
  });

  it('refuses to start unless APP_ENV is local or test', async () => {
    const port = await freePort();
    for (const appEnv of ['prod', 'development', '']) {
      const r = await expectRefusal('kyc', ['dist/server.js'], { APP_ENV: appEnv, PORT: String(port) });
      assert.equal(r.code, 78, r.logs.slice(0, 300));
    }
  });

  it('signzy PAN magic values and the PAN-Aadhaar link lookup', async () => {
    const ok = await http(`${base}/signzy/pan/fetchV2`, { headers: sz, json: { number: 'ABCPV1234D', returnIndividualTaxComplianceInfo: 'true' } });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.json.result.isValid, true);
    assert.ok(ok.json.result.name);
    assert.equal(ok.json.result.panStatus, 'VALID');
    const missing = await http(`${base}/signzy/pan/fetchV2`, { headers: sz, json: { number: 'ABCPV0000K' } });
    assert.equal(missing.json.result.isValid, false);
    const inop = await http(`${base}/signzy/pan/fetchV2`, { headers: sz, json: { number: 'ABCPV1111K' } });
    assert.equal(inop.json.result.panStatus, 'INOPERATIVE');
    assert.equal(inop.json.result.aadhaarSeedingStatus, 'N');
    const link = await http(`${base}/signzy/pan-aadhaar-link/status`, { headers: sz, json: { panNumber: 'ABCPV3333K' } });
    assert.equal(link.json.result.linkStatus, 'NOT_LINKED');
    const linked = await http(`${base}/signzy/pan-aadhaar-link/status`, { headers: sz, json: { panNumber: 'ABCPV4444K' } });
    assert.equal(linked.json.result.linkStatus, 'LINKED');
    const err = await http(`${base}/signzy/pan/fetchV2`, { headers: sz, json: { number: 'ABCPV5555K' } });
    assert.equal(err.status, 500);
  });

  it('signzy GSTIN and bank account verification', async () => {
    const gst = await http(`${base}/signzy/gst/gstn-detailed-search`, { headers: sz, json: { gstin: '29AAICP2912R1ZR' } });
    assert.equal(gst.status, 200, gst.text);
    assert.equal(gst.json.result.gstnDetailed.gstnStatus, 'Active');
    assert.ok(gst.json.result.gstnDetailed.legalNameOfBusiness);
    const cancelled = await http(`${base}/signzy/gst/gstn-detailed-search`, { headers: sz, json: { gstin: '29AAICP1111R1ZR' } });
    assert.notEqual(cancelled.json.result?.gstnDetailed?.gstnStatus, 'Active');
    const bank = (acct: string, ifsc = 'HDFC0000001') => http(`${base}/signzy/bankaccountverification/bankaccountverifications`, { headers: sz, json: { beneficiaryAccount: acct, beneficiaryIFSC: ifsc, beneficiaryName: 'Asha Test', nameFuzzy: 'true' } });
    const ok = await bank('50100012345678');
    assert.equal(ok.json.result.active, 'yes');
    assert.equal(ok.json.result.bankTransfer.beneName, 'ASHA TEST');
    const gone = await bank('50100012340000');
    assert.notEqual(gone.json.result?.active, 'yes');
    const badIfsc = await bank('50100012345678', 'INVL0000000');
    assert.notEqual(badIfsc.json.result?.active, 'yes');
  });

  it('signzy DigiLocker: createUrl -> 409 while pending -> consent -> signed callback -> e-Aadhaar', async () => {
    const created = await http(`${base}/signzy/digilocker/createUrl`, { headers: sz, json: { signup: true, redirectUrl: `${sink.base}/back`, redirectTime: '1', docType: ['ADHAR'], purpose: 'kyc', getScope: true, consentValidTill: Math.floor(Date.now() / 1000) + 3600 } });
    assert.equal(created.status, 200, created.text);
    const requestId = created.json.result.requestId;
    assert.ok(created.json.result.url.includes(requestId));
    const pending = await http(`${base}/signzy/digilocker/getEaadhaar`, { headers: sz, json: { requestId } });
    assert.equal(pending.status, 409);
    const page = await http(`${base}/digilocker/consent/${requestId}`);
    assert.equal(page.status, 200);
    const done = await http(`${base}/digilocker/consent/${requestId}`, { form: { decision: 'approve' }, redirect: 'manual' });
    assert.ok(done.status === 302 || done.status === 303 || done.status === 200, `${done.status} ${done.text.slice(0, 200)}`);
    if (done.status === 302 || done.status === 303) {
      const loc = new URL(done.headers.get('location') as string);
      assert.equal(loc.searchParams.get('requestId'), requestId);
    }
    const hit = await sink.waitFor((c) => c.url.startsWith('/v1/webhooks/kyc/signzy') && c.body.includes(requestId));
    assert.equal(hit.headers['x-kyc-signature'], createHmac('sha256', SECRET).update(hit.body).digest('hex'));
    assert.equal(hit.headers['x-kyc-signature-v2'], createHmac('sha256', SECRET).update(`${hit.headers['x-kyc-timestamp']}.${hit.body}`).digest('hex'));
    const aadhaar = await http(`${base}/signzy/digilocker/getEaadhaar`, { headers: sz, json: { requestId } });
    assert.equal(aadhaar.status, 200, aadhaar.text);
    assert.match(String(aadhaar.json.result.maskedUid ?? aadhaar.json.result.uid), /\d{4}$/);
    assert.ok(aadhaar.json.result.name);
  });

  it('idfy sync tasks: PAN, GSTIN, bank account', async () => {
    const pan = await http(`${base}/idfy/tasks/sync/verify_with_source/ind_pan`, { headers: idfy, json: task({ id_number: 'ABCPV1234D', full_name: 'Test Person' }) });
    assert.equal(pan.status, 200, pan.text);
    assert.equal(pan.json.status, 'completed');
    assert.equal(pan.json.result.source_output.status, 'id_found');
    assert.match(pan.json.result.source_output.pan_status, /valid/i);
    assert.equal(pan.json.result.source_output.name_on_card, 'TEST PERSON');
    const gst = await http(`${base}/idfy/tasks/sync/verify_with_source/ind_gst_certificate`, { headers: idfy, json: task({ gstin: '29AAICP2912R1ZR' }) });
    assert.equal(gst.json.result.source_output.status, 'id_found');
    assert.ok(gst.json.result.source_output.legal_name);
    const bank = await http(`${base}/idfy/tasks/sync/verify_with_source/validate_bank_account`, { headers: idfy, json: task({ bank_account_no: '50100012345678', bank_ifsc_code: 'HDFC0000001', nf_verification: false }) });
    assert.equal(bank.json.result.status, 'id_found');
    assert.ok(bank.json.result.name_at_bank);
    const link = await http(`${base}/idfy/tasks/sync/verify_with_source/ind_pan_aadhaar_link`, { headers: idfy, json: task({ pan_number: 'ABCPV1234D' }) });
    assert.equal(link.json.result.source_output.status, 'id_found');
  });

  it('idfy async DigiLocker returns 202 then completes via task lookup', async () => {
    const created = await http(`${base}/idfy/tasks/async/ind_digilocker_fetch_documents`, { headers: idfy, json: task({ reference_id: 'v1', redirect_url: `${sink.base}/back`, doc_type: ['ADHAR'], aadhaar_xml: false }) });
    assert.equal(created.status, 202, created.text);
    const requestId = created.json.request_id;
    assert.ok(requestId);
    const early = await http(`${base}/idfy/tasks?request_id=${requestId}`, { headers: idfy });
    assert.equal(early.status, 200);
    const first = Array.isArray(early.json) ? early.json[0] : early.json;
    assert.ok(['in_progress', 'pending'].includes(first.status), first.status);
    assert.ok(first.result.redirect_url);
    const approve = await http(`${base}/__admin/digilocker/${requestId}`, { json: { decision: 'approve' } });
    assert.equal(approve.status, 200, approve.text);
    const late = await http(`${base}/idfy/tasks?request_id=${requestId}`, { headers: idfy });
    const done = Array.isArray(late.json) ? late.json[0] : late.json;
    assert.equal(done.status, 'completed');
    await sink.waitFor((c) => c.url.startsWith('/v1/webhooks/kyc/idfy'));
  });

  it('overrides and scenarios change verdicts', async () => {
    const set = await http(`${base}/__admin/verdicts`, { json: { kind: 'pan', key: 'ZZZPZ9999Z', outcome: 'verified', name: 'OTHER PERSON' } });
    assert.equal(set.status, 200, set.text);
    const pan = await http(`${base}/signzy/pan/fetchV2`, { headers: sz, json: { number: 'ZZZPZ9999Z' } });
    assert.equal(pan.json.result.name, 'OTHER PERSON');
    await http(`${base}/__admin/scenario`, { json: { id: 'pan_not_found' } });
    const nf = await http(`${base}/signzy/pan/fetchV2`, { headers: sz, json: { number: 'ABCPV1234D' } });
    assert.equal(nf.json.result.isValid, false);
    await http(`${base}/__admin/scenario`, { method: 'DELETE' });
    for (const [id, status] of [['rate_limited', 429], ['unavailable', 503], ['auth_invalid', 401]] as const) {
      await http(`${base}/__admin/scenario`, { json: { id } });
      const r = await http(`${base}/signzy/pan/fetchV2`, { headers: sz, json: { number: 'ABCPV1234D' } });
      assert.equal(r.status, status, id);
      await http(`${base}/__admin/scenario`, { method: 'DELETE' });
    }
  });

  it('snapshot, restore and reset', async () => {
    const snap = await http(`${base}/__admin/snapshot`);
    assert.equal(snap.status, 200);
    const n = (await http(`${base}/__admin/verifications`)).json.items.length;
    assert.ok(n > 0);
    await http(`${base}/__admin/reset`, { method: 'POST' });
    assert.equal((await http(`${base}/__admin/verifications`)).json.items.length, 0);
    assert.equal((await http(`${base}/__admin/restore`, { json: snap.json })).status, 200);
    assert.equal((await http(`${base}/__admin/verifications`)).json.items.length, n);
  });
});

describe('kyc emulator in strict mode', () => {
  let svc: Service;
  let base: string;
  before(async () => {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    svc = spawnNode({ cwd: 'kyc', args: ['dist/server.js'], env: { APP_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', PLUGIN_STRICT: '1', KYC_SIGNZY_KEYS: 'local-signzy-key', KYC_IDFY_CREDENTIALS: 'local-idfy-account:local-idfy-key' } });
    await waitFor(`${base}/__admin/health`);
  });
  after(async () => svc.stop());

  it('rejects wrong keys', async () => {
    const sz = await http(`${base}/signzy/pan/fetchV2`, { headers: { authorization: 'nope' }, json: { number: 'ABCPV1234D' } });
    assert.equal(sz.status, 401);
    const id = await http(`${base}/idfy/tasks/sync/verify_with_source/ind_pan`, { headers: { 'account-id': 'x', 'api-key': 'y' }, json: { data: { id_number: 'ABCPV1234D' } } });
    assert.ok(id.status === 401 || id.status === 403);
    const ok = await http(`${base}/signzy/pan/fetchV2`, { headers: { authorization: 'local-signzy-key' }, json: { number: 'ABCPV1234D' } });
    assert.equal(ok.status, 200);
  });
});
