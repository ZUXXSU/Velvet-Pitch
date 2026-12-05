import assert from 'node:assert/strict';
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { expectRefusal, freePort, http, pluginRoot, spawnNode, waitFor, type Service } from './harness.ts';

function localEnv(key: string): string {
  const line = readFileSync(resolve(pluginRoot, 'env/local.env'), 'utf8').split('\n').find((l) => l.startsWith(`${key}=`));
  assert.ok(line, `${key} in env/local.env`);
  return (line as string).slice(key.length + 1);
}

function serviceAccount(): { client_email: string; private_key: string; private_key_id: string } {
  const raw = localEnv('FCM_CREDENTIALS');
  const parsed = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  return { ...parsed, private_key: String(parsed.private_key).replace(/\\n/g, '\n') };
}

function signAssertion(aud: string, expOffsetSec = 3600): string {
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: sa.private_key_id })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ scope: 'https://www.googleapis.com/auth/firebase.messaging', iss: sa.client_email, sub: sa.client_email, aud, iat: now, exp: now + expOffsetSec })).toString('base64url');
  const sig = createSign('RSA-SHA256').update(`${header}.${payload}`).sign(sa.private_key).toString('base64url');
  return `${header}.${payload}.${sig}`;
}

const message = (token: string, extra: Record<string, unknown> = {}) => ({
  message: {
    token,
    notification: { title: 'Payout processed', body: 'Rs 1,500 is on its way' },
    data: { deepLink: 'velvet://payouts/p1', kind: 'payout' },
    android: { priority: 'HIGH', notification: { channel_id: 'velvet_default', click_action: 'FLUTTER_NOTIFICATION_CLICK' } },
    apns: { headers: { 'apns-priority': '10', 'apns-push-type': 'alert' }, payload: { aps: { sound: 'default', 'mutable-content': 1 } } },
    ...extra,
  },
});

describe('push emulator', () => {
  let svc: Service;
  let base: string;
  let bearer = '';

  before(async () => {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    svc = spawnNode({ cwd: 'push', args: ['dist/server.js'], env: { APP_ENV: 'local', PORT: String(port), HOST: '127.0.0.1' } });
    await waitFor(`${base}/__admin/health`);
  });

  after(async () => svc.stop());

  it('refuses to start unless APP_ENV is local or test', async () => {
    const port = await freePort();
    const r = await expectRefusal('push', ['dist/server.js'], { APP_ENV: 'prod', PORT: String(port) });
    assert.equal(r.code, 78, r.logs.slice(0, 300));
  });

  it('JWT-bearer grant signed with the FCM_CREDENTIALS key returns an access token', async () => {
    const r = await http(`${base}/token`, { form: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signAssertion(`${base}/token`) } });
    assert.equal(r.status, 200, r.text);
    assert.match(r.json.access_token, /^ya29\./);
    assert.equal(r.json.token_type, 'Bearer');
    assert.ok(r.json.expires_in > 0);
    bearer = r.json.access_token;
    const bad = await http(`${base}/token`, { form: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: 'a.b.c' } });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error, 'invalid_grant');
    const wrongGrant = await http(`${base}/token`, { form: { grant_type: 'client_credentials' } });
    assert.equal(wrongGrant.status, 400);
  });

  it('messages:send accepts the exact body the backend builds and stores the notification', async () => {
    const r = await http(`${base}/v1/projects/velvet-local/messages:send`, { headers: { authorization: `Bearer ${bearer}` }, json: message('local-device-1') });
    assert.equal(r.status, 200, r.text);
    assert.match(r.json.name, /^projects\/velvet-local\/messages\//);
    const inbox = await http(`${base}/__admin/messages?token=local-device-1`);
    assert.equal(inbox.status, 200);
    assert.equal(inbox.json.items.length, 1);
    assert.equal(inbox.json.items[0].title ?? inbox.json.items[0].notification?.title, 'Payout processed');
  });

  it('requires a bearer token', async () => {
    const r = await http(`${base}/v1/projects/velvet-local/messages:send`, { json: message('local-device-1') });
    assert.equal(r.status, 401);
    assert.equal(r.json.error.status, 'UNAUTHENTICATED');
  });

  it('token routing: dead- is UNREGISTERED 404, invalid- is 400, quota- is 429, unavailable- is 503, mismatch- is 403', async () => {
    const send = (token: string) => http(`${base}/v1/projects/velvet-local/messages:send`, { headers: { authorization: `Bearer ${bearer}` }, json: message(token) });
    const dead = await send('dead-token-1');
    assert.equal(dead.status, 404);
    assert.equal(dead.json.error.status, 'NOT_FOUND');
    assert.ok(dead.json.error.details.some((d: any) => d.errorCode === 'UNREGISTERED'));
    const invalid = await send('invalid-token-1');
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.error.status, 'INVALID_ARGUMENT');
    assert.match(JSON.stringify(invalid.json), /registration token/i);
    const quota = await send('quota-token-1');
    assert.equal(quota.status, 429);
    assert.equal(quota.json.error.status, 'RESOURCE_EXHAUSTED');
    assert.equal((await send('unavailable-token-1')).status, 503);
    const mismatch = await send('mismatch-token-1');
    assert.equal(mismatch.status, 403);
    assert.ok(mismatch.json.error.details.some((d: any) => d.errorCode === 'SENDER_ID_MISMATCH'));
  });

  it('validates the v1 schema', async () => {
    const send = (body: unknown) => http(`${base}/v1/projects/velvet-local/messages:send`, { headers: { authorization: `Bearer ${bearer}` }, json: body });
    assert.equal((await send({ message: { notification: { title: 'x' } } })).status, 400);
    assert.equal((await send({ message: { token: 'local-device-1', topic: 'x' } })).status, 400);
    assert.equal((await send({ message: { token: 'local-device-1', data: { n: 5 } } })).status, 400);
    const dry = await send({ validate_only: true, message: { token: 'local-device-2', notification: { title: 'a', body: 'b' } } });
    assert.equal(dry.status, 200, dry.text);
  });

  it('scenario unregistered applies once to a target and tokens can be killed', async () => {
    await http(`${base}/__admin/scenario`, { json: { id: 'unregistered', target: 'local-device-3', times: 1 } });
    const send = () => http(`${base}/v1/projects/velvet-local/messages:send`, { headers: { authorization: `Bearer ${bearer}` }, json: message('local-device-3') });
    assert.equal((await send()).status, 404);
    assert.equal((await send()).status, 200);
    await http(`${base}/__admin/tokens/local-device-3/kill`, { json: {} });
    assert.equal((await send()).status, 404);
    await http(`${base}/__admin/scenario`, { method: 'DELETE' });
  });

  it('snapshot, restore and reset', async () => {
    const snap = await http(`${base}/__admin/snapshot`);
    const before = (await http(`${base}/__admin/messages`)).json.items.length;
    assert.ok(before > 0);
    await http(`${base}/__admin/reset`, { method: 'POST' });
    assert.equal((await http(`${base}/__admin/messages`)).json.items.length, 0);
    assert.equal((await http(`${base}/__admin/restore`, { json: snap.json })).status, 200);
    assert.equal((await http(`${base}/__admin/messages`)).json.items.length, before);
  });
});

describe('push emulator in strict mode', () => {
  let svc: Service;
  let base: string;
  before(async () => {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    svc = spawnNode({ cwd: 'push', args: ['dist/server.js'], env: { APP_ENV: 'local', PORT: String(port), HOST: '127.0.0.1', PLUGIN_STRICT: '1' } });
    await waitFor(`${base}/__admin/health`);
  });
  after(async () => svc.stop());

  it('rejects unsigned assertions and unissued bearer tokens', async () => {
    const bad = await http(`${base}/token`, { form: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${signAssertion(`${base}/token`).split('.').slice(0, 2).join('.')}.AAAA` } });
    assert.equal(bad.status, 400);
    const good = await http(`${base}/token`, { form: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signAssertion(`${base}/token`) } });
    assert.equal(good.status, 200, good.text);
    const forged = await http(`${base}/v1/projects/velvet-local/messages:send`, { headers: { authorization: 'Bearer ya29.forged' }, json: message('local-device-1') });
    assert.equal(forged.status, 401);
    const ok = await http(`${base}/v1/projects/velvet-local/messages:send`, { headers: { authorization: `Bearer ${good.json.access_token}` }, json: message('local-device-1') });
    assert.equal(ok.status, 200, ok.text);
  });
});
