import http from 'node:http';
import net from 'node:net';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';

const HTTP_PORT = Number(process.env.EMU_PORT ?? 4566);
const SMTP_PORT = Number(process.env.EMU_SMTP_PORT ?? 2525);
const DATA_DIR = process.env.EMU_DATA_DIR ?? path.resolve(import.meta.dirname, '..', '..', '..', '.local', 'emulator');
const MASTER = createHash('sha256').update(process.env.EMU_MASTER ?? 'velvet-local-emulator-master').digest();
mkdirSync(path.join(DATA_DIR, 's3'), { recursive: true });

const mails = [];

function wrap(plain) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', MASTER, iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}

function unwrap(blob) {
  const d = createDecipheriv('aes-256-gcm', MASTER, blob.subarray(0, 12));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

function kms(target, body) {
  if (target === 'TrentService.GenerateDataKey') {
    const key = randomBytes(32);
    return { CiphertextBlob: wrap(key).toString('base64'), Plaintext: key.toString('base64'), KeyId: body.KeyId ?? 'alias/emulated' };
  }
  if (target === 'TrentService.Decrypt') {
    return { Plaintext: unwrap(Buffer.from(body.CiphertextBlob, 'base64')).toString('base64'), KeyId: body.KeyId ?? 'alias/emulated' };
  }
  return null;
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const body = await readBody(req);
    if (url.pathname === '/__mail') {
      res.setHeader('content-type', 'application/json');
      if (req.method === 'DELETE') mails.length = 0;
      res.end(JSON.stringify(mails));
      return;
    }
    const target = req.headers['x-amz-target'];
    if (typeof target === 'string' && target.startsWith('TrentService.')) {
      try {
        const out = kms(target, JSON.parse(body.toString('utf8') || '{}'));
        res.setHeader('content-type', 'application/x-amz-json-1.1');
        if (!out) {
          res.statusCode = 400;
          res.end(JSON.stringify({ __type: 'UnsupportedOperationException' }));
          return;
        }
        res.end(JSON.stringify(out));
      } catch (e) {
        res.statusCode = 400;
        res.end(JSON.stringify({ __type: 'InvalidCiphertextException', message: String(e) }));
      }
      return;
    }
    const p = path.join(DATA_DIR, 's3', decodeURIComponent(url.pathname).replace(/\.\.+/g, ''));
    if (req.method === 'PUT') {
      mkdirSync(path.dirname(p), { recursive: true });
      writeFileSync(p, body);
      res.setHeader('etag', '"emu"');
      res.end();
      return;
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && existsSync(p) && statSync(p).isFile()) {
      const data = readFileSync(p);
      res.setHeader('content-length', data.length);
      res.setHeader('content-type', 'application/octet-stream');
      res.end(req.method === 'HEAD' ? undefined : data);
      return;
    }
    if (req.method === 'DELETE') {
      rmSync(p, { force: true });
      res.statusCode = 204;
      res.end();
      return;
    }
    res.statusCode = 404;
    res.end('<Error><Code>NoSuchKey</Code></Error>');
  })
  .listen(HTTP_PORT, '127.0.0.1', () => console.log(`emulator http :${HTTP_PORT} (kms, s3, /__mail)`));

net
  .createServer((sock) => {
    let data = false;
    let buf = '';
    let msg = '';
    sock.write('220 emulator ESMTP\r\n');
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (data) {
          if (line === '.') {
            data = false;
            mails.push({ at: new Date().toISOString(), raw: msg });
            msg = '';
            sock.write('250 queued\r\n');
          } else msg += (line.startsWith('..') ? line.slice(1) : line) + '\n';
        } else if (/^DATA/i.test(line)) {
          data = true;
          sock.write('354 go\r\n');
        } else if (/^QUIT/i.test(line)) {
          sock.write('221 bye\r\n');
          sock.end();
        } else if (/^EHLO/i.test(line)) sock.write('250 emulator\r\n');
        else sock.write('250 ok\r\n');
      }
    });
    sock.on('error', () => {});
  })
  .listen(SMTP_PORT, '127.0.0.1', () => console.log(`emulator smtp :${SMTP_PORT}`));
