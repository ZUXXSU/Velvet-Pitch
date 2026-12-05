import assert from 'node:assert/strict';
import { X509Certificate, createPublicKey, verify } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { freePorts, http, spawnNode, waitFor, type Service } from './harness.ts';

describe('app store emulators', () => {
  let svc: Service;
  let api: string;

  before(async () => {
    const [p, a] = await freePorts(2);
    api = `http://127.0.0.1:${p}`;
    svc = spawnNode({ cwd: 'payments', args: ['dist/server.js'], env: { APP_ENV: 'local', PAYMENTS_PORT: String(p), PAYMENTS_ADMIN_PORT: String(a) } });
    await waitFor(`http://127.0.0.1:${a}/_admin/health`);
  });

  after(async () => {
    await svc?.stop();
  });

  it('signs Apple transactions with a verifiable chain', async () => {
    const created = (await http(`${api}/_apple/purchase`, { method: 'POST', json: { productId: 'com.velvetpitch.app.gems_100' } })).json as { transactionId: string; signedTransaction: string };
    assert.ok(created.transactionId);
    const unauth = await http(`${api}/inApps/v1/transactions/${created.transactionId}`);
    assert.equal(unauth.status, 401);
    const res = await http(`${api}/inApps/v1/transactions/${created.transactionId}`, { headers: { authorization: 'Bearer local' } });
    const jws = (res.json as { signedTransactionInfo: string }).signedTransactionInfo;
    const [h, b, s] = jws.split('.') as [string, string, string];
    const header = JSON.parse(Buffer.from(h, 'base64url').toString()) as { x5c: string[] };
    const [leaf, root] = header.x5c.map((c) => new X509Certificate(Buffer.from(c, 'base64'))) as [X509Certificate, X509Certificate];
    assert.ok(leaf.verify(root.publicKey));
    assert.ok(verify('sha256', Buffer.from(`${h}.${b}`), { key: createPublicKey(leaf.publicKey.export({ type: 'spki', format: 'pem' })), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
    assert.equal(JSON.parse(Buffer.from(b, 'base64url').toString()).productId, 'com.velvetpitch.app.gems_100');
    assert.equal((await http(`${api}/inApps/v1/transactions/nope`, { headers: { authorization: 'Bearer local' } })).status, 404);
  });

  it('serves Google Play purchases behind an OAuth token', async () => {
    const { purchaseToken } = (await http(`${api}/_google/purchase`, { method: 'POST', json: { productId: 'gems_100', kind: 'product' } })).json as { purchaseToken: string };
    const path = `${api}/androidpublisher/v3/applications/com.velvetpitch.app/purchases/products/gems_100/tokens/${purchaseToken}`;
    assert.equal((await http(path)).status, 401);
    const tok = await fetch(`${api}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: 'x.y.z' }) });
    const { access_token } = (await tok.json()) as { access_token: string };
    const auth = { authorization: `Bearer ${access_token}` };
    const p = (await http(path, { headers: auth })).json as { purchaseState: number; consumptionState: number };
    assert.equal(p.purchaseState, 0);
    assert.equal((await http(`${path}:consume`, { method: 'POST', headers: auth })).status, 204);
    assert.equal(((await http(path, { headers: auth })).json as { consumptionState: number }).consumptionState, 1);
    const sub = (await http(`${api}/_google/purchase`, { method: 'POST', json: { productId: 'creator_plus_monthly', kind: 'subscription' } })).json as { purchaseToken: string };
    const s = (await http(`${api}/androidpublisher/v3/applications/com.velvetpitch.app/purchases/subscriptionsv2/tokens/${sub.purchaseToken}`, { headers: auth })).json as { subscriptionState: string; lineItems: { productId: string }[] };
    assert.equal(s.subscriptionState, 'SUBSCRIPTION_STATE_ACTIVE');
    assert.equal(s.lineItems[0]?.productId, 'creator_plus_monthly');
  });
});
