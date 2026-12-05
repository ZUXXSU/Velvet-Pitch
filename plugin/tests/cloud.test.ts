import assert from 'node:assert/strict';
import { createServer as createHttp } from 'node:http';
import { createServer as createNet, type Socket } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { expectRefusal, freePort, spawnNode, type Service } from './harness.ts';

function smtpSink(): Promise<{ port: number; messages: string[]; close: () => Promise<void> }> {
  const messages: string[] = [];
  const sockets = new Set<Socket>();
  const server = createNet((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    let data = '';
    let inData = false;
    socket.write('220 sink ESMTP\r\n');
    socket.on('data', (chunk) => {
      data += String(chunk);
      for (;;) {
        if (inData) {
          const end = data.indexOf('\r\n.\r\n');
          if (end < 0) return;
          messages.push(data.slice(0, end));
          data = data.slice(end + 5);
          inData = false;
          socket.write('250 queued\r\n');
          continue;
        }
        const nl = data.indexOf('\r\n');
        if (nl < 0) return;
        const line = data.slice(0, nl);
        data = data.slice(nl + 2);
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === 'EHLO' || cmd === 'HELO') socket.write('250 sink\r\n');
        else if (cmd === 'DATA') {
          inData = true;
          socket.write('354 go\r\n');
        } else if (cmd === 'QUIT') {
          socket.write('221 bye\r\n');
          socket.end();
        } else socket.write('250 ok\r\n');
      }
    });
  });
  return new Promise((ok) =>
    server.listen(0, '127.0.0.1', () =>
      ok({ port: (server.address() as { port: number }).port, messages, close: () => new Promise<void>((done) => { for (const s of sockets) s.destroy(); server.close(() => done()); }) }),
    ),
  );
}

describe('cloud seed', () => {
  it('refuses to start unless APP_ENV is local or test', async () => {
    const r = await expectRefusal('cloud/seed', ['src/index.ts'], { APP_ENV: 'prod', SEED_TARGETS: '' });
    assert.equal(r.code, 78, r.logs);
  });
});

describe('az-mail-forwarder', () => {
  let smtp: Awaited<ReturnType<typeof smtpSink>>;
  let acs: ReturnType<typeof createHttp>;
  let acsPort: number;
  let svc: Service;
  const deleted: string[] = [];
  const pending = [
    { id: 'm1', message: { senderAddress: 'no-reply@velvet.local', recipients: { to: [{ address: 'creator@example.com', displayName: 'Asha' }] }, content: { subject: 'Welcome to Velvet Pitch', plainText: 'Your code is 424242', html: '<b>424242</b>' }, attachments: [{ name: 'a.txt', contentType: 'text/plain', contentInBase64: Buffer.from('hello').toString('base64') }] } },
    { id: 'm2', message: { senderAddress: 'no-reply@velvet.local', recipients: { to: [] }, content: { subject: 'No recipients' } } },
  ];

  before(async () => {
    smtp = await smtpSink();
    acsPort = await freePort();
    acs = createHttp((req, res) => {
      if (req.method === 'GET' && req.url === '/emailMessages') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ value: pending.filter((p) => !deleted.includes(p.id)) }));
      } else if (req.method === 'DELETE' && req.url?.startsWith('/emailMessages/')) {
        deleted.push(decodeURIComponent(req.url.slice('/emailMessages/'.length)));
        res.writeHead(204).end();
      } else res.writeHead(404).end();
    });
    await new Promise<void>((ok) => acs.listen(acsPort, '127.0.0.1', ok));
    svc = spawnNode({ cwd: 'cloud/forwarder', args: ['src/index.ts'], env: { APP_ENV: 'local', FLOCI_AZ_URL: `http://127.0.0.1:${acsPort}`, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.port), POLL_INTERVAL_MS: '200' } });
  });

  after(async () => {
    await svc.stop();
    await smtp.close();
    acs.closeAllConnections();
    await new Promise<void>((ok) => acs.close(() => ok()));
  });

  it('refuses to start unless APP_ENV is local or test', async () => {
    const r = await expectRefusal('cloud/forwarder', ['src/index.ts'], { APP_ENV: 'prod', FLOCI_AZ_URL: 'http://127.0.0.1:1' });
    assert.equal(r.code, 78, r.logs);
  });

  it('relays captured ACS emails to SMTP, skips empty recipients, and deletes forwarded items', async () => {
    const end = Date.now() + 10000;
    while (Date.now() < end && !(smtp.messages.length >= 1 && deleted.includes('m1') && deleted.includes('m2'))) await new Promise((r) => setTimeout(r, 100));
    assert.equal(smtp.messages.length, 1, svc.logs());
    const raw = smtp.messages[0] as string;
    assert.match(raw, /Subject: Welcome to Velvet Pitch/);
    assert.match(raw, /creator@example\.com/);
    assert.match(raw, /X-Velvet-Source: floci-az-acs/);
    assert.match(raw, /X-Floci-Message-Id: m1/i);
    assert.match(raw, /filename="?a\.txt/);
    assert.ok(deleted.includes('m1'));
    await new Promise((r) => setTimeout(r, 700));
    assert.equal(smtp.messages.length, 1);
  });
});
