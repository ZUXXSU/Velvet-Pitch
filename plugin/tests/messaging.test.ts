import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { expectRefusal, freePort, http, spawnNode, startSink, waitFor, type Service, type Sink } from './harness.ts';

const AUTHKEY = 'local-msg91-authkey';
const GS_KEY = 'local-gupshup-apikey';
const META_SECRET = 'meta-test-secret';

describe('messaging emulator', () => {
  let svc: Service;
  let sink: Sink;
  let mailpit: Sink;
  let base: string;

  before(async () => {
    sink = await startSink();
    mailpit = await startSink();
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    svc = spawnNode({
      cwd: 'messaging',
      args: ['dist/server.js'],
      env: {
        APP_ENV: 'test',
        PORT: String(port),
        HOST: '127.0.0.1',
        MESSAGING_DLR_TARGET: `${sink.base}/v1/webhooks`,
        MAILPIT_URL: mailpit.base,
        META_APP_SECRET: META_SECRET,
        DELIVERY_DELAY_MS: '50',
      },
    });
    await waitFor(`${base}/__admin/health`);
  });

  after(async () => {
    await svc.stop();
    await sink.close();
    await mailpit.close();
  });

  it('refuses to start unless APP_ENV is local or test', async () => {
    const port = await freePort();
    for (const appEnv of ['prod', 'staging', '']) {
      const r = await expectRefusal('messaging', ['dist/server.js'], { APP_ENV: appEnv, PORT: String(port) });
      assert.equal(r.code, 78, r.logs.slice(0, 300));
    }
  });

  it('MSG91 WhatsApp bulk OTP shows up in the OTP inbox endpoint', async () => {
    const r = await http(`${base}/msg91/api/v5/whatsapp/whatsapp-outbound-message/bulk/`, {
      headers: { authkey: AUTHKEY },
      json: { integrated_number: '919999999999', content_type: 'template', payload: { messaging_product: 'whatsapp', type: 'template', template: { name: 'velvet_otp', language: { code: 'en', policy: 'deterministic' }, namespace: null, to_and_components: [{ to: ['919876543210'], components: { body_1: { type: 'text', value: '482913' }, button_1: { subtype: 'url', type: 'text', value: '482913' } } }] } } },
    });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.status, 'success');
    assert.ok(r.json.request_id);
    const otp = await http(`${base}/__admin/otp/latest?to=919876543210&wait=2s`);
    assert.equal(otp.status, 200, otp.text);
    assert.equal(otp.json.otp, '482913');
    assert.equal(otp.json.channel, 'whatsapp');
    assert.equal(otp.json.provider, 'msg91');
    const plus = await http(`${base}/__admin/otp/latest?to=%2B919876543210`);
    assert.equal(plus.json.otp, '482913');
  });

  it('MSG91 flow SMS OTP and DLT magic number 0418', async () => {
    const ok = await http(`${base}/msg91/api/v5/flow`, { headers: { authkey: AUTHKEY }, json: { template_id: 'local-dlt-template', short_url: '0', recipients: [{ mobiles: '919876543211', otp: '123456', minutes: '5' }] } });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.json.type, 'success');
    const otp = await http(`${base}/__admin/otp/latest?to=919876543211`);
    assert.equal(otp.json.otp, '123456');
    assert.equal(otp.json.channel, 'sms');
    const dlt = await http(`${base}/msg91/api/v5/flow`, { headers: { authkey: AUTHKEY }, json: { template_id: 'x', recipients: [{ mobiles: '919876540418', otp: '111111', minutes: '5' }] } });
    assert.equal(dlt.status, 400);
    assert.equal(dlt.json.type, 'error');
  });

  it('Gupshup WhatsApp template and SMS (format=json) match the backend adapter expectations', async () => {
    const wa = await http(`${base}/gupshup/wa/api/v1/template/msg`, {
      headers: { apikey: GS_KEY },
      form: { channel: 'whatsapp', source: '917834811114', destination: '919876543212', 'src.name': '917834811114', template: JSON.stringify({ id: 'velvet_otp', params: ['777888'] }) },
    });
    assert.equal(wa.status, 202, wa.text);
    assert.equal(wa.json.status, 'submitted');
    assert.ok(wa.json.messageId);
    assert.equal((await http(`${base}/__admin/otp/latest?to=919876543212`)).json.otp, '777888');
    const sms = await http(`${base}/gupshup-sms/GatewayAPI/rest`, {
      form: { method: 'SendMessage', send_to: '919876543213', msg: '654321 is your Velvet Pitch verification code. It expires in 5 minutes. Do not share it.', msg_type: 'TEXT', userid: '2000000000', password: 'local-password', auth_scheme: 'plain', v: '1.1', format: 'json', mask: 'VELVETC' },
    });
    assert.equal(sms.status, 200, sms.text);
    assert.equal(sms.json.response.status, 'success');
    assert.ok(sms.json.response.id);
    assert.equal((await http(`${base}/__admin/otp/latest?to=919876543213`)).json.otp, '654321');
    const textMode = await http(`${base}/gupshup-sms/GatewayAPI/rest`, { form: { method: 'SendMessage', send_to: '919876543214', msg: '1 code', userid: '2000000000', password: 'local-password' } });
    assert.match(textMode.text, /^success \| 919876543214 \| /);
  });

  it('Meta WhatsApp Cloud API send and 131026 for numbers ending 1002', async () => {
    const ok = await http(`${base}/v23.0/1234567890/messages`, { headers: { authorization: 'Bearer meta-token' }, json: { messaging_product: 'whatsapp', to: '919876543215', type: 'template', template: { name: 'velvet_otp', language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: '135790' }] }] } } });
    assert.equal(ok.status, 200, ok.text);
    assert.match(ok.json.messages[0].id, /^wamid\./);
    const bad = await http(`${base}/v23.0/1234567890/messages`, { headers: { authorization: 'Bearer meta-token' }, json: { messaging_product: 'whatsapp', to: '919876541002', type: 'text', text: { body: 'hi' } } });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, 131026);
  });

  it('WhatsApp not-on-WhatsApp produces provider-specific failures so the backend falls back to SMS', async () => {
    const gs = await http(`${base}/gupshup/wa/api/v1/template/msg`, { headers: { apikey: GS_KEY }, form: { channel: 'whatsapp', source: '1', destination: '919876541002', template: JSON.stringify({ id: 't', params: ['1'] }) } });
    assert.equal(gs.status, 400);
    assert.equal(gs.json.code, 1002);
    const m91 = await http(`${base}/msg91/api/v5/whatsapp/whatsapp-outbound-message/bulk/`, { headers: { authkey: AUTHKEY }, json: { integrated_number: '1', content_type: 'template', payload: { template: { name: 'x', to_and_components: [{ to: ['919876541002'], components: {} }] } } } });
    assert.equal(m91.status, 400);
  });

  it('Resend shim accepts the backend payload, returns an id and forwards to Mailpit', async () => {
    const r = await http(`${base}/resend/emails`, { headers: { authorization: 'Bearer re_local_key' }, json: { from: 'Velvet Pitch <no-reply@velvet.local>', to: ['creator@example.com'], subject: 'Welcome', html: '<p>Hi</p>', text: 'Hi' } });
    assert.equal(r.status, 200, r.text);
    assert.ok(r.json.id);
    const hit = await mailpit.waitFor((c) => c.url === '/api/v1/send');
    const body = JSON.parse(hit.body);
    assert.equal(body.Subject, 'Welcome');
    assert.equal(body.To[0].Email, 'creator@example.com');
    const fetched = await http(`${base}/resend/emails/${r.json.id}`, { headers: { authorization: 'Bearer re_local_key' } });
    assert.equal(fetched.status, 200);
  });

  it('delivers signed DLR webhooks to MESSAGING_DLR_TARGET and honours X-Hub-Signature-256 for Meta', async () => {
    const hit = await sink.waitFor((c) => c.url.startsWith('/v1/webhooks/meta'));
    const sig = String(hit.headers['x-hub-signature-256']);
    assert.equal(sig, `sha256=${createHmac('sha256', META_SECRET).update(hit.body).digest('hex')}`);
    await sink.waitFor((c) => c.url.startsWith('/v1/webhooks/msg91'));
    await sink.waitFor((c) => c.url.startsWith('/v1/webhooks/gupshup'));
  });

  it('scenarios: auth_invalid, rate_limited, unavailable and per-target scoping', async () => {
    for (const [id, status] of [['auth_invalid', 401], ['rate_limited', 429], ['unavailable', 503]] as const) {
      const set = await http(`${base}/__admin/scenario`, { json: { id } });
      assert.equal(set.status, 200, set.text);
      const r = await http(`${base}/msg91/api/v5/flow`, { headers: { authkey: AUTHKEY }, json: { template_id: 'local-dlt-template', recipients: [{ mobiles: '919876543299', otp: '1' }] } });
      assert.equal(r.status, status, `${id} ${r.text}`);
      await http(`${base}/__admin/scenario`, { method: 'DELETE' });
    }
    await http(`${base}/__admin/scenario`, { json: { id: 'rate_limited', target: '+919800000000' } });
    const other = await http(`${base}/msg91/api/v5/flow`, { headers: { authkey: AUTHKEY }, json: { template_id: 'local-dlt-template', recipients: [{ mobiles: '919876543298', otp: '1' }] } });
    assert.equal(other.status, 200);
    const targeted = await http(`${base}/msg91/api/v5/flow`, { headers: { authkey: AUTHKEY }, json: { template_id: 'local-dlt-template', recipients: [{ mobiles: '919800000000', otp: '1' }] } });
    assert.equal(targeted.status, 429);
    await http(`${base}/__admin/scenario`, { method: 'DELETE' });
  });

  it('snapshot, restore and reset', async () => {
    const snap = await http(`${base}/__admin/snapshot`);
    assert.equal(snap.status, 200);
    const count = (await http(`${base}/__admin/messages`)).json.items.length;
    assert.ok(count > 0);
    await http(`${base}/__admin/reset`, { method: 'POST' });
    assert.equal((await http(`${base}/__admin/messages`)).json.items.length, 0);
    const restore = await http(`${base}/__admin/restore`, { json: snap.json });
    assert.equal(restore.status, 200, restore.text);
    assert.equal((await http(`${base}/__admin/messages`)).json.items.length, count);
    const miss = await http(`${base}/__admin/otp/latest?to=910000000000`);
    assert.equal(miss.status, 404);
  });
});

describe('messaging emulator in strict mode', () => {
  let svc: Service;
  let base: string;
  before(async () => {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    svc = spawnNode({ cwd: 'messaging', args: ['dist/server.js'], env: { APP_ENV: 'local', PORT: String(port), HOST: '127.0.0.1', PLUGIN_STRICT: '1', MSG91_AUTHKEYS: AUTHKEY, GUPSHUP_API_KEYS: GS_KEY, RESEND_API_KEYS: 're_local_key' } });
    await waitFor(`${base}/__admin/health`);
  });
  after(async () => svc.stop());

  it('rejects unknown credentials with provider-shaped 401s', async () => {
    const m91 = await http(`${base}/msg91/api/v5/flow`, { headers: { authkey: 'nope' }, json: { template_id: 'x', recipients: [{ mobiles: '919876543210', otp: '1' }] } });
    assert.equal(m91.status, 401);
    const gs = await http(`${base}/gupshup/wa/api/v1/template/msg`, { headers: { apikey: 'nope' }, form: { channel: 'whatsapp', destination: '919876543210', template: '{}' } });
    assert.equal(gs.status, 401);
    const rs = await http(`${base}/resend/emails`, { headers: { authorization: 'Bearer nope' }, json: { from: 'a@b.c', to: ['x@y.z'], subject: 's', text: 't' } });
    assert.ok(rs.status === 401 || rs.status === 403);
    const good = await http(`${base}/msg91/api/v5/flow`, { headers: { authkey: AUTHKEY }, json: { template_id: 'x', recipients: [{ mobiles: '919876543210', otp: '1' }] } });
    assert.equal(good.status, 200);
  });
});
