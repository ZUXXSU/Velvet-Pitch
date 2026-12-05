import http from 'node:http';

const PORT = Number(process.env.PORT || 4609);
const JWT_BEARER = 'urn:ietf:params:oauth:grant-type:jwt-bearer';
const PUSH = (process.env.TOKEN_ROUTER_JWT_UPSTREAM || 'http://push:4710').replace(/\/+$/, '');
const SOCIAL = (process.env.TOKEN_ROUTER_DEFAULT_UPSTREAM || 'http://social:4606').replace(/\/+$/, '');
const CONSOLE = (process.env.PLUGIN_CONSOLE_URL || '').replace(/\/+$/, '');

const env = String(process.env.APP_ENV || '').toLowerCase();
if (!['local', 'test'].includes(env)) {
  process.stderr.write(`[token-router] refusing to start: APP_ENV must be local|test (got "${env || 'unset'}")\n`);
  process.exit(78);
}

function grantOf(req, body) {
  const url = new URL(req.url, 'http://x');
  const fromQuery = url.searchParams.get('grant_type');
  if (fromQuery) return fromQuery;
  const ct = String(req.headers['content-type'] || '');
  const text = body.toString('utf8');
  if (ct.includes('json')) {
    try {
      return JSON.parse(text).grant_type;
    } catch {
      return undefined;
    }
  }
  return new URLSearchParams(text).get('grant_type') || undefined;
}

function publish(event) {
  if (!CONSOLE) return;
  fetch(`${CONSOLE}/ingest`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ service: 'token-router', ts: Date.now(), ...event }),
    signal: AbortSignal.timeout(1500),
  }).catch(() => undefined);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/healthz' || req.url === '/__admin/health')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'token-router', jwtUpstream: PUSH, defaultUpstream: SOCIAL }));
    return;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const grant = req.method === 'POST' ? grantOf(req, body) : undefined;
  const target = grant === JWT_BEARER ? PUSH : SOCIAL;
  const started = Date.now();
  const headers = { ...req.headers };
  delete headers.host;
  delete headers['content-length'];
  delete headers.connection;
  try {
    const upstream = await fetch(`${target}${req.url}`, {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method || 'GET') ? undefined : body,
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    const out = Buffer.from(await upstream.arrayBuffer());
    const resHeaders = {};
    upstream.headers.forEach((v, k) => {
      if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k)) resHeaders[k] = v;
    });
    resHeaders['x-velvet-token-router'] = target === PUSH ? 'push' : 'social';
    res.writeHead(upstream.status, resHeaders);
    res.end(out);
    publish({ type: 'route', method: req.method, path: req.url, status: upstream.status, ms: Date.now() - started, upstream: target === PUSH ? 'push' : 'social', summary: `${grant || 'no grant'} → ${target}` });
  } catch (err) {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'bad_gateway', error_description: `token-router could not reach ${target}: ${err.message}` }));
  }
});

server.listen(PORT, '0.0.0.0', () => process.stdout.write(`[token-router] listening on :${PORT}\n`));
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => server.close(() => process.exit(0)));
