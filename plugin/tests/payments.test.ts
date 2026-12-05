import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { basic, expectRefusal, freePorts, http, spawnNode, startSink, waitFor, type Service, type Sink } from './harness.ts';

const KEY = 'rzp_test_VelvetLocal0001';
const SECRET = 'velvet_local_razorpay_secret';
const WH = 'velvet_local_razorpay_webhook_secret';
const CF_ID = 'TEST_VELVET_LOCAL_APP_ID';
const CF_SECRET = 'cfsk_ma_test_velvet_local_secret';
const PO_ID = 'CF_VELVET_LOCAL_PAYOUT_ID';
const PO_SECRET = 'cfsk_velvet_local_payout_secret';
const ACCT = '2323230041626905';

const hmacHex = (secret: string, payload: string) => createHmac('sha256', secret).update(payload).digest('hex');
const hmacB64 = (secret: string, payload: string) => createHmac('sha256', secret).update(payload).digest('base64');

describe('payments emulator', () => {
  let svc: Service;
  let sink: Sink;
  let api: string;
  let admin: string;
  const rz = { authorization: basic(KEY, SECRET) };
  const cf = { 'x-client-id': CF_ID, 'x-client-secret': CF_SECRET, 'x-api-version': '2025-01-01' };
  const po = { 'x-client-id': PO_ID, 'x-client-secret': PO_SECRET, 'x-api-version': '2024-01-01' };
  const vr = { 'x-client-id': PO_ID, 'x-client-secret': PO_SECRET };

  before(async () => {
    sink = await startSink();
    const [p, a] = await freePorts(2);
    api = `http://127.0.0.1:${p}`;
    admin = `http://127.0.0.1:${a}`;
    svc = spawnNode({
      cwd: 'payments',
      args: ['dist/server.js'],
      env: {
        APP_ENV: 'local',
        PAYMENTS_PORT: String(p),
        PAYMENTS_ADMIN_PORT: String(a),
        PAYMENTS_HOST: '127.0.0.1',
        PAYMENTS_BACKEND_WEBHOOK_BASE: `${sink.base}/v1/webhooks`,
        PAYMENTS_WEBHOOK_DELAY_MS: '50',
        PAYMENTS_LIFECYCLE_STEP_MS: '100',
        PAYMENTS_VALIDATION_DELAY_MS: '100',
        PAYMENTS_SEED: 'test',
      },
    });
    await waitFor(`${admin}/_admin/health`);
  });

  after(async () => {
    await svc.stop();
    await sink.close();
  });

  it('refuses to start unless APP_ENV is local or test', async () => {
    const [p, a] = await freePorts(2);
    for (const appEnv of ['prod', 'production', '']) {
      const r = await expectRefusal('payments', ['dist/server.js'], { APP_ENV: appEnv, PAYMENTS_PORT: String(p), PAYMENTS_ADMIN_PORT: String(a) });
      assert.equal(r.code, 78, `APP_ENV="${appEnv}" -> ${r.logs.slice(0, 200)}`);
      assert.match(r.logs, /refusing to start/);
    }
  });

  it('rejects wrong Razorpay credentials with the real error envelope', async () => {
    const r = await http(`${api}/v1/orders?count=1`, { headers: { authorization: basic('bad', 'bad') } });
    assert.equal(r.status, 401);
    assert.equal(r.json.error.code, 'BAD_REQUEST_ERROR');
  });

  it('razorpay order -> checkout pay -> signed handler -> signed webhook', async () => {
    const order = await http(`${api}/v1/orders`, { headers: rz, json: { amount: 50000, currency: 'INR', receipt: 'rc1', notes: { orderRef: 'o1' }, payment_capture: 1 } });
    assert.equal(order.status, 200);
    assert.match(order.json.id, /^order_/);
    const pay = await http(`${api}/_checkout/razorpay/pay`, { json: { key: KEY, order_id: order.json.id, method: 'card', card: { number: '4100280000001007' } } });
    assert.equal(pay.json.ok, true, pay.text);
    const h = pay.json.handler;
    assert.equal(h.razorpay_order_id, order.json.id);
    assert.equal(h.razorpay_signature, hmacHex(SECRET, `${order.json.id}|${h.razorpay_payment_id}`));
    const payment = await http(`${api}/v1/payments/${h.razorpay_payment_id}`, { headers: rz });
    assert.equal(payment.json.status, 'captured');
    assert.equal(payment.json.order_id, order.json.id);
    const fetched = await http(`${api}/v1/orders/${order.json.id}`, { headers: rz });
    assert.equal(fetched.json.status, 'paid');
    const list = await http(`${api}/v1/orders/${order.json.id}/payments`, { headers: rz });
    assert.equal(list.json.items[0].status, 'captured');
    const hit = await sink.waitFor((c) => c.url === '/v1/webhooks/razorpay' && c.body.includes(h.razorpay_payment_id) && c.body.includes('payment.captured'));
    const sig = String(hit.headers['x-razorpay-signature']);
    assert.equal(sig, hmacHex(WH, hit.body));
    assert.ok(hit.headers['x-razorpay-event-id']);
    const parsed = JSON.parse(hit.body);
    assert.equal(parsed.entity, 'event');
    assert.equal(parsed.payload.payment.entity.order_id, order.json.id);
  });

  it('razorpay failure amount suffix 11 fails and refund honours X-Refund-Idempotency', async () => {
    const bad = await http(`${api}/v1/orders`, { headers: rz, json: { amount: 50011, currency: 'INR', receipt: 'rc2' } });
    const fail = await http(`${api}/_checkout/razorpay/pay`, { json: { key: KEY, order_id: bad.json.id, method: 'card' } });
    assert.equal(fail.json.ok, false);
    const ok = await http(`${api}/v1/orders`, { headers: rz, json: { amount: 70000, currency: 'INR', receipt: 'rc3' } });
    const pay = await http(`${api}/_checkout/razorpay/pay`, { json: { key: KEY, order_id: ok.json.id, method: 'card' } });
    const pid = pay.json.handler.razorpay_payment_id;
    const r1 = await http(`${api}/v1/payments/${pid}/refund`, { headers: { ...rz, 'X-Refund-Idempotency': 'ref-1' }, json: { amount: 20000, receipt: 'ref-1' } });
    assert.equal(r1.status, 200, r1.text);
    const r2 = await http(`${api}/v1/payments/${pid}/refund`, { headers: { ...rz, 'X-Refund-Idempotency': 'ref-1' }, json: { amount: 20000, receipt: 'ref-1' } });
    assert.equal(r2.json.id, r1.json.id);
    const refunds = await http(`${api}/v1/payments/${pid}/refunds`, { headers: rz });
    assert.equal(refunds.json.items.length, 1);
  });

  it('razorpay hosted checkout script defines window.Razorpay', async () => {
    const r = await http(`${api}/v1/checkout.js`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type') ?? '', /javascript/);
    assert.match(r.text, /window\.Razorpay/);
    const sdk = await http(`${api}/js/v3/cashfree.js`);
    assert.match(sdk.text, /window\.Cashfree/);
  });

  it('razorpayx contact -> fund account -> validation -> payout with idempotency header', async () => {
    const contact = await http(`${api}/v1/contacts`, { headers: rz, json: { name: 'Asha Creator', email: 'a@example.com', contact: '9876543210', type: 'vendor', reference_id: 'cr1' } });
    assert.equal(contact.status, 201, contact.text);
    const fa = await http(`${api}/v1/fund_accounts`, { headers: rz, json: { contact_id: contact.json.id, account_type: 'bank_account', bank_account: { name: 'Asha Creator', ifsc: 'HDFC0000001', account_number: '50100012345678' } } });
    assert.equal(fa.status, 201, fa.text);
    const val = await http(`${api}/v1/fund_accounts/validations`, { headers: rz, json: { account_number: ACCT, fund_account: { id: fa.json.id }, amount: 100, currency: 'INR' } });
    assert.equal(val.status, 200, val.text);
    let v = val.json;
    for (let i = 0; i < 30 && v.status !== 'completed'; i++) {
      await sleep(100);
      v = (await http(`${api}/v1/fund_accounts/validations/${val.json.id}`, { headers: rz })).json;
    }
    assert.equal(v.status, 'completed');
    assert.equal(v.results.account_status, 'active');
    assert.ok(v.results.registered_name);

    const body = { account_number: ACCT, fund_account_id: fa.json.id, amount: 150000, currency: 'INR', mode: 'IMPS', purpose: 'payout', queue_if_low_balance: true, reference_id: 'p1' };
    const noKey = await http(`${api}/v1/payouts`, { headers: rz, json: body });
    assert.equal(noKey.status, 400);
    const first = await http(`${api}/v1/payouts`, { headers: { ...rz, 'X-Payout-Idempotency': 'idem-1' }, json: body });
    assert.equal(first.status, 200, first.text);
    const replay = await http(`${api}/v1/payouts`, { headers: { ...rz, 'X-Payout-Idempotency': 'idem-1' }, json: body });
    assert.equal(replay.json.id, first.json.id);
    const changed = await http(`${api}/v1/payouts`, { headers: { ...rz, 'X-Payout-Idempotency': 'idem-1' }, json: { ...body, amount: 150100 } });
    assert.equal(changed.status, 400);
    const hit = await sink.waitFor((c) => c.url === '/v1/webhooks/razorpayx' && c.body.includes(first.json.id) && c.body.includes('payout.processed'));
    assert.equal(hit.headers['x-razorpay-signature'], hmacHex(WH, hit.body));
    const final = await http(`${api}/v1/payouts/${first.json.id}`, { headers: rz });
    assert.equal(final.json.status, 'processed');
    assert.ok(final.json.utr);
  });

  it('cashfree pg order -> session pay -> signed webhook -> refund', async () => {
    const created = await http(`${api}/pg/orders`, {
      headers: { ...cf, 'x-idempotency-key': 'ord_cf_1' },
      json: { order_id: 'ord_cf_1', order_amount: 250.5, order_currency: 'INR', customer_details: { customer_id: 'c1', customer_name: 'N', customer_email: 'n@example.com', customer_phone: '9999999999' }, order_meta: { notify_url: `${sink.base}/cf-notify` } },
    });
    assert.equal(created.status, 200, created.text);
    assert.ok(created.json.payment_session_id);
    const orderBody = { order_id: 'ord_cf_1', order_amount: 250.5, order_currency: 'INR', customer_details: { customer_id: 'c1', customer_name: 'N', customer_email: 'n@example.com', customer_phone: '9999999999' }, order_meta: { notify_url: `${sink.base}/cf-notify` } };
    const again = await http(`${api}/pg/orders`, { headers: { ...cf, 'x-idempotency-key': 'ord_cf_1' }, json: orderBody });
    assert.equal(again.json.cf_order_id, created.json.cf_order_id);
    const conflict = await http(`${api}/pg/orders`, { headers: { ...cf, 'x-idempotency-key': 'ord_cf_1' }, json: { ...orderBody, order_amount: 999 } });
    assert.equal(conflict.status, 422);
    const wrong = await http(`${api}/pg/orders/ord_cf_1`, { headers: { ...cf, 'x-client-secret': 'nope' } });
    assert.equal(wrong.status, 401);
    const pay = await http(`${api}/_checkout/cashfree/pay`, { json: { payment_session_id: created.json.payment_session_id, method: 'card', card: { number: '4706131211212123' } } });
    assert.equal(pay.status, 200, pay.text);
    let order = (await http(`${api}/pg/orders/ord_cf_1`, { headers: cf })).json;
    for (let i = 0; i < 40 && order.order_status !== 'PAID'; i++) {
      await sleep(100);
      order = (await http(`${api}/pg/orders/ord_cf_1`, { headers: cf })).json;
    }
    assert.equal(order.order_status, 'PAID');
    const payments = await http(`${api}/pg/orders/ord_cf_1/payments`, { headers: cf });
    assert.ok(Array.isArray(payments.json));
    assert.equal(payments.json[0].payment_status, 'SUCCESS');
    const hit = await sink.waitFor((c) => c.url === '/v1/webhooks/cashfree' && c.body.includes('ord_cf_1'));
    const ts = String(hit.headers['x-webhook-timestamp']);
    assert.equal(hit.headers['x-webhook-signature'], hmacB64(CF_SECRET, ts + hit.body));
    assert.ok(hit.headers['x-webhook-version']);
    const refund = await http(`${api}/pg/orders/ord_cf_1/refunds`, { headers: { ...cf, 'x-idempotency-key': 'rf1' }, json: { refund_amount: 50, refund_id: 'rf1', refund_note: 'x' } });
    assert.equal(refund.status, 200, refund.text);
    assert.equal(refund.json.refund_id, 'rf1');
    const refund2 = await http(`${api}/pg/orders/ord_cf_1/refunds`, { headers: { ...cf, 'x-idempotency-key': 'rf1' }, json: { refund_amount: 50, refund_id: 'rf1', refund_note: 'x' } });
    assert.equal(refund2.json.cf_refund_id, refund.json.cf_refund_id);
  });

  it('razorpay payment link paid through hosted page, and virtual account credit webhooks', async () => {
    const link = await http(`${api}/v1/payment_links`, { headers: rz, json: { amount: 50000, currency: 'INR', accept_partial: false, reference_id: 'ref1', description: 'Campaign', customer: { name: 'A B', email: 'a@b.co', contact: '9999999999' }, notify: { email: true, sms: true }, reminder_enable: true, notes: { k: 'v' }, callback_url: 'http://localhost:8080/cb', callback_method: 'get' } });
    assert.equal(link.status, 200, link.text);
    assert.match(link.json.short_url, /\/_checkout\/razorpay\/link\/plink_/);
    const paid = await http(`${api}/_checkout/razorpay/link/${link.json.id}/pay`, { json: { method: 'card' } });
    assert.equal(paid.json.ok, true, paid.text);
    const hit = await sink.waitFor((c) => c.url === '/v1/webhooks/razorpay' && c.body.includes('payment_link.paid') && c.body.includes(link.json.id));
    assert.equal(hit.headers['x-razorpay-signature'], hmacHex(WH, hit.body));
    const after = await http(`${api}/v1/payment_links/${link.json.id}`, { headers: rz });
    assert.equal(after.json.status, 'paid');
    const va = await http(`${api}/v1/virtual_accounts`, { headers: rz, json: { receivers: { types: ['bank_account'] }, description: 'd', notes: { ref: 'r' } } });
    assert.equal(va.status, 200, va.text);
    assert.equal(va.json.receivers[0].entity, 'bank_account');
    const credit = await http(`${admin}/_admin/razorpay/virtual_accounts/${va.json.id}/credit`, { json: { amount: 250000, mode: 'NEFT' } });
    assert.equal(credit.status, 200, credit.text);
    const credited = await sink.waitFor((c) => c.url === '/v1/webhooks/razorpay' && c.body.includes('virtual_account.credited') && c.body.includes(va.json.id));
    assert.equal(credited.headers['x-razorpay-signature'], hmacHex(WH, credited.body));
  });

  it('cashfree payment link create is idempotent and payable', async () => {
    const body = { link_id: 'lnk_1', link_amount: 500, link_currency: 'INR', link_purpose: 'p', customer_details: { customer_name: 'N', customer_email: 'n@e.co', customer_phone: '9999999999' }, link_partial_payments: false, link_notify: { send_email: true, send_sms: true } };
    const link = await http(`${api}/pg/links`, { headers: { ...cf, 'x-idempotency-key': 'lnk_1' }, json: body });
    assert.equal(link.status, 200, link.text);
    assert.equal(link.json.link_id, 'lnk_1');
    const again = await http(`${api}/pg/links`, { headers: { ...cf, 'x-idempotency-key': 'lnk_1' }, json: body });
    assert.equal(again.json.cf_link_id, link.json.cf_link_id);
    const pay = await http(`${api}/_checkout/cashfree/link/lnk_1/pay`, { json: { method: 'card' } });
    assert.equal(pay.json.ok, true, pay.text);
    const fetched = await http(`${api}/pg/links/lnk_1`, { headers: cf });
    assert.equal(fetched.json.link_status, 'PAID');
  });

  it('cashfree payouts v2 beneficiary -> transfer, 409 on duplicate transfer id', async () => {
    const ben = await http(`${api}/payout/beneficiary`, {
      headers: po,
      json: { beneficiary_id: 'ben_1', beneficiary_name: 'Asha Creator', beneficiary_instrument_details: { bank_account_number: '026291800001191', bank_ifsc: 'YESB0000262' }, beneficiary_contact_details: { beneficiary_phone: '9876543210', beneficiary_country_code: '+91' } },
    });
    assert.equal(ben.status, 201, ben.text);
    const get = await http(`${api}/payout/beneficiary?beneficiary_id=ben_1`, { headers: po });
    assert.equal(get.json.beneficiary_id, 'ben_1');
    const missing = await http(`${api}/payout/beneficiary?beneficiary_id=nope`, { headers: po });
    assert.equal(missing.status, 404);
    const tr = await http(`${api}/payout/transfers`, { headers: po, json: { transfer_id: 'tr_1', transfer_amount: 1500, transfer_currency: 'INR', transfer_mode: 'imps', beneficiary_details: { beneficiary_id: 'ben_1' }, transfer_remarks: 'payout' } });
    assert.equal(tr.status, 200, tr.text);
    const dup = await http(`${api}/payout/transfers`, { headers: po, json: { transfer_id: 'tr_1', transfer_amount: 1500, transfer_currency: 'INR', transfer_mode: 'imps', beneficiary_details: { beneficiary_id: 'ben_1' } } });
    assert.equal(dup.status, 409);
    let st = (await http(`${api}/payout/transfers?transfer_id=tr_1`, { headers: po })).json;
    for (let i = 0; i < 40 && st.status !== 'SUCCESS'; i++) {
      await sleep(100);
      st = (await http(`${api}/payout/transfers?transfer_id=tr_1`, { headers: po })).json;
    }
    assert.equal(st.status, 'SUCCESS');
    assert.ok(st.transfer_utr);
    const hit = await sink.waitFor((c) => c.url === '/v1/webhooks/cashfree-payouts' && c.body.includes('tr_1'));
    assert.equal(hit.headers['x-webhook-signature'], hmacB64(PO_SECRET, String(hit.headers['x-webhook-timestamp']) + hit.body));
  });

  it('cashfree secure id PAN, GSTIN, bank account, DigiLocker magic values', async () => {
    const pan = await http(`${api}/verification/pan`, { headers: vr, json: { pan: 'ABCPV1234D', name: 'Test Name' } });
    assert.equal(pan.status, 200, pan.text);
    assert.equal(pan.json.valid, true);
    const badPan = await http(`${api}/verification/pan`, { headers: vr, json: { pan: 'DEFPV0126D', name: 'Test Name' } });
    assert.equal(badPan.json.valid, false);
    const gst = await http(`${api}/verification/gstin`, { headers: vr, json: { GSTIN: '29AAICP2912R1ZR' } });
    assert.equal(gst.json.valid, true, gst.text);
    assert.ok(gst.json.legal_name_of_business);
    const bank = await http(`${api}/verification/bank-account/sync`, { headers: vr, json: { bank_account: '026291800001191', ifsc: 'YESB0000262', name: 'Asha' } });
    assert.equal(bank.json.account_status, 'VALID', bank.text);
    assert.ok(bank.json.name_at_bank);
    const badBank = await http(`${api}/verification/bank-account/sync`, { headers: vr, json: { bank_account: '026291800001190', ifsc: 'YESB0000262', name: 'Asha' } });
    assert.equal(badBank.json.account_status, 'INVALID');
    const dl = await http(`${api}/verification/digilocker`, { headers: vr, json: { verification_id: 'dl_1', document_requested: ['AADHAAR'], redirect_url: `${sink.base}/back`, user_flow: 'signup' } });
    assert.equal(dl.status, 200, dl.text);
    assert.ok(dl.json.url);
    const pending = await http(`${api}/verification/digilocker?verification_id=dl_1`, { headers: vr });
    assert.equal(pending.json.status, 'PENDING');
    const consent = await http(`${api}/_checkout/digilocker/${dl.json.reference_id}`, { form: { decision: 'allow', mobile: '9988776655', name: 'Asha Creator' }, redirect: 'manual' });
    assert.ok(consent.status === 303 || consent.status === 200, consent.text.slice(0, 200));
    const done = await http(`${api}/verification/digilocker?verification_id=dl_1`, { headers: vr });
    assert.equal(done.json.status, 'AUTHENTICATED', done.text);
    const doc = await http(`${api}/verification/digilocker/document/AADHAAR?verification_id=dl_1`, { headers: vr });
    assert.equal(doc.status, 200, doc.text);
    assert.match(String(doc.json.uid), /^x+\d{4}$|\d{4}$/i);
  });

  it('scenario endpoints: armed payout reversal and virtual clock', async () => {
    const arm = await http(`${admin}/_admin/scenarios`, { json: { provider: 'razorpayx', resource: 'payout', outcome: 'failed', times: 1, reason: 'insufficient_funds' } });
    assert.equal(arm.status, 200, arm.text);
    const contact = await http(`${api}/v1/contacts`, { headers: rz, json: { name: 'Bela Creator', type: 'vendor' } });
    const fa = await http(`${api}/v1/fund_accounts`, { headers: rz, json: { contact_id: contact.json.id, account_type: 'bank_account', bank_account: { name: 'Bela Creator', ifsc: 'HDFC0000001', account_number: '60100012345678' } } });
    assert.equal(fa.status, 201, fa.text);
    const p = await http(`${api}/v1/payouts`, { headers: { ...rz, 'X-Payout-Idempotency': 'sc-1' }, json: { account_number: ACCT, fund_account_id: fa.json.id, amount: 90000, currency: 'INR', mode: 'IMPS', purpose: 'payout' } });
    assert.equal(p.status, 200, p.text);
    await sink.waitFor((c) => c.url === '/v1/webhooks/razorpayx' && c.body.includes(p.json.id) && c.body.includes('payout.failed'));
    const clock = await http(`${admin}/_admin/clock`);
    assert.equal(clock.status, 200);
    const adv = await http(`${admin}/_admin/clock/advance`, { json: { duration: '2m' } });
    assert.equal(adv.status, 200, adv.text);
  });

  it('global scenarios: auth_invalid, rate_limited, unavailable', async () => {
    for (const [id, code] of [['unavailable', 503], ['rate_limited', 429], ['auth_invalid', 401]] as const) {
      const set = await http(`${admin}/_admin/scenario`, { json: { id } });
      assert.equal(set.status, 200, set.text);
      const r = await http(`${api}/v1/orders?count=1`, { headers: rz });
      assert.equal(r.status, code, `${id}: ${r.text}`);
      const clear = await http(`${admin}/_admin/scenario`, { method: 'DELETE' });
      assert.equal(clear.status, 200);
    }
    const ok = await http(`${api}/v1/orders?count=1`, { headers: rz });
    assert.equal(ok.status, 200);
  });

  it('webhook outbox supports redelivery with bad signature variant', async () => {
    const list = await http(`${admin}/_admin/webhooks`);
    const items = list.json.data as Array<{ id: string; channel: string }>;
    const rzp = items.find((w) => w.channel === 'razorpay');
    assert.ok(rzp);
    const before = sink.hits.length;
    const r = await http(`${admin}/_admin/webhooks/${rzp.id}/redeliver`, { json: { variant: 'bad_signature' } });
    assert.equal(r.status, 200, r.text);
    await sleep(300);
    const hit = sink.hits.slice(before).find((c) => c.url === '/v1/webhooks/razorpay');
    assert.ok(hit);
    assert.notEqual(hit.headers['x-razorpay-signature'], hmacHex(WH, hit.body));
  });

  it('snapshot and restore round-trip entities', async () => {
    const snap = await http(`${admin}/_admin/snapshot`);
    assert.equal(snap.status, 200);
    const before = (await http(`${api}/v1/orders`, { headers: rz })).json.count;
    assert.ok(before >= 3);
    const mark = await http(`${api}/v1/orders`, { headers: rz, json: { amount: 100, currency: 'INR' } });
    assert.equal(mark.status, 200);
    const restore = await http(`${admin}/_admin/restore`, { json: snap.json });
    assert.equal(restore.status, 200, restore.text);
    const after = (await http(`${api}/v1/orders`, { headers: rz })).json.count;
    assert.equal(after, before);
    const gone = await http(`${api}/v1/orders/${mark.json.id}`, { headers: rz });
    assert.equal(gone.status, 400);
  });

  it('reset wipes entities', async () => {
    const r = await http(`${admin}/_admin/reset`, { method: 'POST' });
    assert.equal(r.status, 200, r.text);
    const orders = await http(`${api}/v1/orders`, { headers: rz });
    assert.equal(orders.json.count, 0);
  });
});
