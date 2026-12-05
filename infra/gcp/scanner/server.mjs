import http from 'node:http';
import net from 'node:net';
import { Storage } from '@google-cloud/storage';

const PORT = Number(process.env.PORT ?? 8080);
const CLAMD_HOST = process.env.CLAMD_HOST ?? '127.0.0.1';
const CLAMD_PORT = Number(process.env.CLAMD_PORT ?? 3310);
const QUARANTINE_BUCKET = process.env.QUARANTINE_BUCKET ?? '';
const ALLOWED_BUCKETS = new Set(
  (process.env.ALLOWED_BUCKETS ?? '').split(',').map((b) => b.trim()).filter(Boolean),
);
const FINALIZED = 'google.cloud.storage.object.v1.finalized';
const MAX_EVENT_BYTES = 1024 * 1024;
const CLAMD_CHUNK = 64 * 1024;
const CLAMD_TIMEOUT_MS = 120_000;

if (!QUARANTINE_BUCKET) {
  console.error(JSON.stringify({ severity: 'ERROR', event: 'scanner.config', msg: 'QUARANTINE_BUCKET is required' }));
  process.exit(1);
}

const storage = new Storage();

function log(severity, event, fields = {}) {
  console.log(JSON.stringify({ severity, event, time: new Date().toISOString(), ...fields }));
}

function clamdRequest(command) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: CLAMD_HOST, port: CLAMD_PORT });
    const chunks = [];
    socket.setTimeout(10_000);
    socket.on('connect', () => socket.end(`z${command}\0`));
    socket.on('data', (d) => chunks.push(d));
    socket.on('end', () => resolve(Buffer.concat(chunks).toString('utf8').replace(/\0+$/, '').trim()));
    socket.on('timeout', () => socket.destroy(new Error(`clamd ${command} timeout`)));
    socket.on('error', reject);
  });
}

let engineVersion = 'unknown';
async function refreshVersion() {
  try {
    engineVersion = await clamdRequest('VERSION');
  } catch (err) {
    log('WARNING', 'scanner.version_failed', { error: String(err) });
  }
}

function scanStream(readable) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: CLAMD_HOST, port: CLAMD_PORT });
    const response = [];
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      readable.destroy();
      socket.destroy();
      reject(err);
    };

    socket.setTimeout(CLAMD_TIMEOUT_MS);
    socket.on('timeout', () => fail(new Error('clamd scan timeout')));
    socket.on('error', fail);
    readable.on('error', fail);
    socket.on('data', (d) => response.push(d));
    socket.on('end', () => {
      if (settled) return;
      settled = true;
      const text = Buffer.concat(response).toString('utf8').replace(/\0+$/, '').trim();
      if (/^stream: OK$/.test(text)) {
        resolve({ clean: true, signature: null });
        return;
      }
      const found = /^stream: (.+) FOUND$/.exec(text);
      if (found) {
        resolve({ clean: false, signature: found[1] });
        return;
      }
      reject(new Error(`clamd error: ${text || 'empty response'}`));
    });

    const write = (buf) =>
      new Promise((res, rej) => {
        if (socket.destroyed) {
          rej(new Error('clamd socket closed'));
          return;
        }
        if (socket.write(buf)) res();
        else socket.once('drain', res);
      });

    socket.on('connect', async () => {
      try {
        await write(Buffer.from('zINSTREAM\0', 'utf8'));
        for await (const data of readable) {
          const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
          for (let offset = 0; offset < buf.length; offset += CLAMD_CHUNK) {
            const part = buf.subarray(offset, offset + CLAMD_CHUNK);
            const header = Buffer.alloc(4);
            header.writeUInt32BE(part.length, 0);
            await write(header);
            await write(part);
          }
        }
        await write(Buffer.alloc(4));
        socket.end();
      } catch (err) {
        fail(err);
      }
    });
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (d) => {
      size += d.length;
      if (size > MAX_EVENT_BYTES) {
        reject(new Error('event too large'));
        req.destroy();
        return;
      }
      chunks.push(d);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseEvent(req, raw) {
  const body = raw ? JSON.parse(raw) : {};
  const contentType = String(req.headers['content-type'] ?? '');
  if (contentType.startsWith('application/cloudevents+json')) {
    return { id: body.id, type: body.type, data: body.data ?? {} };
  }
  return { id: req.headers['ce-id'], type: req.headers['ce-type'], data: body };
}

async function handleObject(event) {
  const { bucket, name, generation } = event.data;
  if (!bucket || !name) return { status: 400, outcome: 'bad_event' };
  if (!ALLOWED_BUCKETS.has(bucket)) {
    log('WARNING', 'kyc.scan.ignored_bucket', { bucket, eventId: event.id });
    return { status: 204, outcome: 'ignored_bucket' };
  }

  const file = storage.bucket(bucket).file(name, generation ? { generation: Number(generation) } : {});

  let metadata;
  try {
    [metadata] = await file.getMetadata();
  } catch (err) {
    if (err?.code === 404) {
      log('INFO', 'kyc.scan.gone', { bucket, object: name, generation, eventId: event.id });
      return { status: 204, outcome: 'gone' };
    }
    throw err;
  }

  if (metadata?.metadata?.['scan-status']) {
    return { status: 204, outcome: 'already_scanned' };
  }

  const started = Date.now();
  const result = await scanStream(file.createReadStream());
  const scannedAt = new Date().toISOString();

  if (result.clean) {
    await file.setMetadata({
      metadata: { 'scan-status': 'clean', 'scanned-at': scannedAt, 'scan-engine': engineVersion },
    });
    log('INFO', 'kyc.scan.clean', {
      bucket, object: name, generation, sizeBytes: Number(metadata.size ?? 0), durationMs: Date.now() - started,
    });
    return { status: 200, outcome: 'clean' };
  }

  const dest = storage.bucket(QUARANTINE_BUCKET).file(`${bucket}/${name}`);
  await file.copy(dest);
  await dest.setMetadata({
    metadata: {
      'scan-status': 'infected',
      'scan-signature': result.signature,
      'scanned-at': scannedAt,
      'scan-engine': engineVersion,
      'source-bucket': bucket,
      'source-generation': String(generation ?? ''),
    },
  });
  await file.delete();
  log('WARNING', 'kyc.scan.infected', {
    bucket, object: name, generation, signature: result.signature, quarantineBucket: QUARANTINE_BUCKET,
  });
  return { status: 200, outcome: 'infected' };
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/healthz') {
      const pong = await clamdRequest('PING');
      res.writeHead(pong === 'PONG' ? 200 : 503, { 'content-type': 'text/plain' }).end(pong);
      return;
    }
    if (req.method !== 'POST') {
      res.writeHead(405).end();
      return;
    }
    const event = parseEvent(req, await readBody(req));
    if (event.type !== FINALIZED) {
      res.writeHead(204).end();
      return;
    }
    const { status, outcome } = await handleObject(event);
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ outcome }));
  } catch (err) {
    log('ERROR', 'kyc.scan.error', { error: String(err?.message ?? err), stack: err?.stack });
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ outcome: 'error' }));
  }
});

server.requestTimeout = 300_000;
server.headersTimeout = 60_000;

await refreshVersion();
setInterval(refreshVersion, 3_600_000).unref();

server.listen(PORT, () => log('INFO', 'scanner.listening', { port: PORT, engine: engineVersion }));

const shutdown = (signal) => {
  log('INFO', 'scanner.shutdown', { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
