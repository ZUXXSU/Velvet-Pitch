import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { expectRefusal, freePort, http, spawnNode, waitFor, type Service } from './harness.ts';

const JWT = 'urn:ietf:params:oauth:grant-type:jwt-bearer';

function upstream(name: string): Promise<{ port: number; close: () => Promise<void> }> {
  return new Promise((ok) => {
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ upstream: name, path: req.url, body: Buffer.concat(chunks).toString('utf8') }));
      });
    });
    server.listen(0, '127.0.0.1', () => ok({ port: (server.address() as { port: number }).port, close: () => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()); }) }));
  });
}

describe('google token router', () => {
  let svc: Service;
  let push: Awaited<ReturnType<typeof upstream>>;
  let social: Awaited<ReturnType<typeof upstream>>;
  let base: string;

  before(async () => {
    push = await upstream('push');
    social = await upstream('social');
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    svc = spawnNode({ cwd: 'gateway/token-router', args: ['server.mjs'], env: { APP_ENV: 'local', PORT: String(port), TOKEN_ROUTER_JWT_UPSTREAM: `http://127.0.0.1:${push.port}`, TOKEN_ROUTER_DEFAULT_UPSTREAM: `http://127.0.0.1:${social.port}` } });
    await waitFor(`${base}/healthz`);
  });

  after(async () => {
    await svc.stop();
    await push.close();
    await social.close();
  });

  it('refuses to start unless APP_ENV is local or test', async () => {
    const port = await freePort();
    const r = await expectRefusal('gateway/token-router', ['server.mjs'], { APP_ENV: 'prod', PORT: String(port) });
    assert.equal(r.code, 78, r.logs);
  });

  it('routes jwt-bearer grants to push (form and json) and everything else to social', async () => {
    const form = await http(`${base}/token`, { form: { grant_type: JWT, assertion: 'a.b.c' } });
    assert.equal(form.json.upstream, 'push');
    assert.equal(form.headers.get('x-velvet-token-router'), 'push');
    assert.match(form.json.body, /assertion=a\.b\.c/);
    const json = await http(`${base}/token`, { json: { grant_type: JWT, assertion: 'a.b.c' } });
    assert.equal(json.json.upstream, 'push');
    const code = await http(`${base}/token`, { form: { grant_type: 'authorization_code', code: 'x' } });
    assert.equal(code.json.upstream, 'social');
    const refresh = await http(`${base}/token`, { form: { grant_type: 'refresh_token', refresh_token: 'x' } });
    assert.equal(refresh.json.upstream, 'social');
    const revoke = await http(`${base}/revoke`, { form: { token: 'x' } });
    assert.equal(revoke.json.upstream, 'social');
  });

  it('answers 502 in the OAuth error shape when the upstream is down', async () => {
    const port = await freePort();
    const dead = spawnNode({ cwd: 'gateway/token-router', args: ['server.mjs'], env: { APP_ENV: 'test', PORT: String(port), TOKEN_ROUTER_JWT_UPSTREAM: 'http://127.0.0.1:1', TOKEN_ROUTER_DEFAULT_UPSTREAM: 'http://127.0.0.1:1' } });
    try {
      await waitFor(`http://127.0.0.1:${port}/healthz`);
      const r = await http(`http://127.0.0.1:${port}/token`, { form: { grant_type: JWT, assertion: 'x' } });
      assert.equal(r.status, 502);
      assert.equal(r.json.error, 'bad_gateway');
    } finally {
      await dead.stop();
    }
  });
});
