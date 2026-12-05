import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { basic, expectRefusal, freePort, freePortRange, freePorts, http, spawnNode, waitFor, type Service } from './harness.ts';

interface ConsoleEvent {
  seq: number;
  service?: string;
  source?: string;
  type?: string;
  [k: string]: unknown;
}

async function readSse(url: string, until: (events: Array<{ event: string; data: any }>) => boolean, ms = 8000): Promise<Array<{ event: string; data: any }>> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  const out: Array<{ event: string; data: any }> = [];
  try {
    const res = await fetch(url, { signal: ctl.signal });
    const reader = (res.body as ReadableStream<Uint8Array>).getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const ev = /^event: (.*)$/m.exec(block)?.[1];
        const data = /^data: (.*)$/m.exec(block)?.[1];
        if (ev && data) out.push({ event: ev, data: JSON.parse(data) });
      }
      if (until(out)) break;
    }
  } catch {
    out.push({ event: 'aborted', data: null });
  } finally {
    clearTimeout(timer);
    ctl.abort();
  }
  return out;
}

describe('console with the full emulator stack', () => {
  const procs: Service[] = [];
  let dataDir: string;
  let con: string;
  let pay: { api: string; admin: string };
  let msg: string;
  let social: number;
  let kyc: string;
  let push: string;

  before(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'velvet-console-'));
    const [conPort, payPort, payAdmin, msgPort, pushPort, kycPort] = await freePorts(6);
    social = await freePortRange(9);
    con = `http://127.0.0.1:${conPort}`;
    pay = { api: `http://127.0.0.1:${payPort}`, admin: `http://127.0.0.1:${payAdmin}` };
    msg = `http://127.0.0.1:${msgPort}`;
    kyc = `http://127.0.0.1:${kycPort}`;
    push = `http://127.0.0.1:${pushPort}`;
    const common = { APP_ENV: 'local', HOST: '127.0.0.1', PLUGIN_CONSOLE_URL: con };
    procs.push(
      spawnNode({ cwd: 'console', args: ['src/server.ts'], env: { APP_ENV: 'local', PORT: String(conPort), HOST: '127.0.0.1', CONSOLE_DATA_DIR: dataDir, CONSOLE_DISABLE: 'token-router,mailpit,floci-aws,floci-az,floci-gcp,glitchtip', CONSOLE_PAYMENTS_URL: pay.api, CONSOLE_PAYMENTS_ADMIN_URL: pay.admin, CONSOLE_SOCIAL_URL: `http://127.0.0.1:${social}`, CONSOLE_MESSAGING_URL: msg, CONSOLE_PUSH_URL: `http://127.0.0.1:${pushPort}`, CONSOLE_KYC_URL: `http://127.0.0.1:${kycPort}` } }),
      spawnNode({ cwd: 'payments', args: ['dist/server.js'], env: { ...common, PAYMENTS_PORT: String(payPort), PAYMENTS_ADMIN_PORT: String(payAdmin), PAYMENTS_HOST: '127.0.0.1', PAYMENTS_CONSOLE_URL: con, PAYMENTS_BACKEND_WEBHOOK_BASE: 'http://127.0.0.1:9/none' } }),
      spawnNode({ cwd: 'social', args: ['src/index.ts'], env: { ...common, SOCIAL_PORT_BASE: String(social), SOCIAL_BIND: '127.0.0.1', SOCIAL_STATE: 'memory', SOCIAL_CONSOLE_URL: con, SOCIAL_GOOGLE_UPSTREAM_JWKS: '' } }),
      spawnNode({ cwd: 'messaging', args: ['dist/server.js'], env: { ...common, PORT: String(msgPort) } }),
      spawnNode({ cwd: 'push', args: ['dist/server.js'], env: { ...common, PORT: String(pushPort) } }),
      spawnNode({ cwd: 'kyc', args: ['dist/server.js'], env: { ...common, PORT: String(kycPort) } }),
    );
    await Promise.all([waitFor(`${con}/healthz`), waitFor(`${pay.admin}/_admin/health`), waitFor(`http://127.0.0.1:${social}/healthz`, 30000), waitFor(`${msg}/__admin/health`), waitFor(`http://127.0.0.1:${pushPort}/__admin/health`), waitFor(`http://127.0.0.1:${kycPort}/__admin/health`)]);
  });

  after(async () => {
    await Promise.all(procs.map((p) => p.stop()));
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('refuses to start unless APP_ENV is local or test', async () => {
    const port = await freePort();
    for (const appEnv of ['prod', '']) {
      const r = await expectRefusal('console', ['src/server.ts'], { APP_ENV: appEnv, PORT: String(port) });
      assert.equal(r.code, 78, r.logs.slice(0, 300));
    }
  });

  it('health board reports every emulator up', async () => {
    const h = await http(`${con}/api/health`);
    assert.equal(h.status, 200);
    assert.equal(h.json.up, 5, JSON.stringify(h.json.items.map((i: any) => [i.id, i.ok])));
    assert.equal(h.json.total, 5);
  });

  it('ingest accepts events on every alias and SSE streams them live', async () => {
    const live = readSse(`${con}/events`, (evs) => evs.some((e) => e.event === 'event' && e.data.summary === 'sse-probe'));
    await sleep(300);
    const r = await http(`${con}/ingest`, { json: { source: 'probe', events: [{ type: 'probe', summary: 'sse-probe' }] } });
    assert.equal(r.status, 202, r.text);
    const evs = await live;
    assert.ok(evs.some((e) => e.event === 'hello'));
    const hit = evs.find((e) => e.event === 'event' && e.data.summary === 'sse-probe');
    assert.ok(hit, JSON.stringify(evs).slice(0, 500));
    for (const path of ['/', '/events', '/api/events']) {
      const x = await http(`${con}${path}`, { json: { source: 'probe', type: 'alias', summary: `alias ${path}` } });
      assert.equal(x.status, 202, `${path} ${x.text}`);
    }
    const list = await http(`${con}/api/events?limit=50`);
    assert.ok(list.json.items.some((e: ConsoleEvent) => String(e.summary).startsWith('alias ')));
  });

  it('events arrive from payments, messaging, social, push and kyc', async () => {
    await http(`${pay.api}/v1/orders`, { headers: { authorization: basic('rzp_test_VelvetLocal0001', 'velvet_local_razorpay_secret') }, json: { amount: 10000, currency: 'INR' } });
    await http(`${msg}/msg91/api/v5/flow`, { headers: { authkey: 'local-msg91-authkey' }, json: { template_id: 'local-dlt-template', recipients: [{ mobiles: '919812345678', otp: '246810', minutes: '5' }] } });
    await http(`${kyc}/signzy/pan/fetchV2`, { headers: { authorization: 'local-signzy-key' }, json: { number: 'ABCPV1234D' } });
    await http(`${push}/token`, { form: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: 'a.b.c' } });
    await http(`http://127.0.0.1:${social + 5}/.well-known/openid-configuration`);
    await sleep(500);
    const seen = new Set<string>();
    for (let i = 0; i < 20 && seen.size < 5; i++) {
      const list = await http(`${con}/api/events?limit=500`);
      for (const e of list.json.items as ConsoleEvent[]) seen.add(String(e.service ?? e.source));
      await sleep(200);
    }
    for (const s of ['payments', 'messaging', 'social', 'kyc', 'push']) assert.ok(seen.has(s), `${s} missing in ${[...seen].join(',')}`);
  });

  it('latest OTP is derived from messaging events and long-polls', async () => {
    const found = await http(`${con}/api/otp/latest?to=919812345678&wait=3s`);
    assert.equal(found.status, 200, found.text);
    assert.equal(found.json.otp, '246810');
    const none = await http(`${con}/api/otp/latest?to=910000000001`);
    assert.equal(none.status, 404);
    const waiter = http(`${con}/api/otp/latest?to=919812345600&wait=5s`);
    await sleep(200);
    await http(`${msg}/msg91/api/v5/flow`, { headers: { authkey: 'local-msg91-authkey' }, json: { template_id: 'local-dlt-template', recipients: [{ mobiles: '919812345600', otp: '135246', minutes: '5' }] } });
    const late = await waiter;
    assert.equal(late.json.otp, '135246');
  });

  it('every preset applies cleanly to the live emulators and clears again', async () => {
    const presets = await http(`${con}/api/presets`);
    assert.ok(presets.json.items.length >= 10);
    for (const p of presets.json.items as Array<{ id: string }>) {
      const r = await http(`${con}/api/presets/${p.id}/apply`, { method: 'POST' });
      assert.equal(r.status, 200, `${p.id}: ${r.text.slice(0, 300)}`);
      const failed = [...(r.json.cleared ?? []), ...(r.json.applied ?? [])].filter((s: any) => !s.ok);
      assert.deepEqual(failed.map((f: any) => [f.id, f.status, JSON.stringify(f.body).slice(0, 120)]), [], `${p.id}`);
    }
    const clear = await http(`${con}/api/scenarios/clear`, { method: 'POST' });
    assert.equal(clear.status, 200);
    assert.ok((clear.json.results as any[]).every((x) => x.ok));
    const order = await http(`${pay.api}/v1/orders?count=1`, { headers: { authorization: basic('rzp_test_VelvetLocal0001', 'velvet_local_razorpay_secret') } });
    assert.equal(order.status, 200);
  });

  it('scenario proxy: set, list and clear a scenario on one emulator', async () => {
    const set = await http(`${con}/api/emulators/messaging/scenarios`, { json: { id: 'latency_ms', params: { ms: 10 } } });
    assert.equal(set.status, 200, set.text);
    const list = await http(`${con}/api/emulators/messaging/scenarios`);
    assert.ok(JSON.stringify(list.json).includes('latency_ms'));
    const del = await http(`${con}/api/emulators/messaging/scenarios`, { method: 'DELETE' });
    assert.equal(del.status, 200);
  });

  it('snapshot every emulator, mutate, restore', async () => {
    const created = await http(`${con}/api/snapshots`, { json: { name: 'unit' } });
    assert.equal(created.status, 200, created.text);
    const listed = await http(`${con}/api/snapshots`);
    assert.ok(JSON.stringify(listed.json).includes('unit'));
    const key = { authorization: basic('rzp_test_VelvetLocal0001', 'velvet_local_razorpay_secret') };
    const before = (await http(`${pay.api}/v1/orders`, { headers: key })).json.count;
    await http(`${pay.api}/v1/orders`, { headers: key, json: { amount: 12300, currency: 'INR' } });
    assert.equal((await http(`${pay.api}/v1/orders`, { headers: key })).json.count, before + 1);
    const restored = await http(`${con}/api/snapshots/unit/restore`, { method: 'POST' });
    assert.equal(restored.status, 200, restored.text.slice(0, 400));
    const failed = ((restored.json.results ?? restored.json.items ?? []) as any[]).filter((x) => x.ok === false);
    assert.deepEqual(failed.map((f) => [f.id, f.status, JSON.stringify(f.body).slice(0, 200)]), []);
    assert.equal((await http(`${pay.api}/v1/orders`, { headers: key })).json.count, before);
    const del = await http(`${con}/api/snapshots/unit`, { method: 'DELETE' });
    assert.equal(del.json.ok, true);
  });

  it('global reset wipes emulator state', async () => {
    const key = { authorization: basic('rzp_test_VelvetLocal0001', 'velvet_local_razorpay_secret') };
    await http(`${pay.api}/v1/orders`, { headers: key, json: { amount: 500, currency: 'INR' } });
    const r = await http(`${con}/api/reset`, { method: 'POST', json: {} });
    assert.equal(r.status, 200, r.text.slice(0, 300));
    assert.equal((await http(`${pay.api}/v1/orders`, { headers: key })).json.count, 0);
    assert.equal((await http(`${msg}/__admin/messages`)).json.items.length, 0);
  });

  it('serves the UI shell', async () => {
    const page = await http(`${con}/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type') ?? '', /html/);
    const css = await http(`${con}/assets/app.css`);
    assert.equal(css.status, 200);
    const traversal = await http(`${con}/assets/..%2f..%2fpackage.json`);
    assert.equal(traversal.status, 404);
  });
});
