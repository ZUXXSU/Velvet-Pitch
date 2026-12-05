import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.ts';
import { fbtraceId } from './ids.ts';

export type Params = Record<string, string>;

function flatten(src: unknown): Params {
  const out: Params = {};
  if (!src || typeof src !== 'object') return out;
  for (const [k, v] of Object.entries(src as Record<string, unknown>)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      if (v.length > 0) out[k] = String(v[0]);
    } else if (typeof v === 'object') {
      out[k] = JSON.stringify(v);
    } else {
      out[k] = String(v);
    }
  }
  return out;
}

export function qs(req: FastifyRequest): Params {
  return flatten(req.query);
}

export function form(req: FastifyRequest): Params {
  if (typeof req.body === 'string') return Object.fromEntries(new URLSearchParams(req.body));
  return flatten(req.body);
}

export function params(req: FastifyRequest): Params {
  return { ...qs(req), ...form(req) };
}

export function pathParams(req: FastifyRequest): Params {
  return flatten(req.params);
}

export function bearer(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (!h) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? (m[1] as string).trim() : null;
}

export function basicAuth(req: FastifyRequest): { user: string; pass: string } | null {
  const h = req.headers.authorization;
  if (!h) return null;
  const m = /^Basic\s+(.+)$/i.exec(h.trim());
  if (!m) return null;
  const decoded = Buffer.from(m[1] as string, 'base64').toString('utf8');
  const idx = decoded.indexOf(':');
  if (idx < 0) return null;
  return { user: decodeURIComponent(decoded.slice(0, idx)), pass: decodeURIComponent(decoded.slice(idx + 1)) };
}

export function originalPath(req: FastifyRequest): string {
  const raw = req.originalUrl || req.url;
  const q = raw.indexOf('?');
  return q >= 0 ? raw.slice(0, q) : raw;
}

export class GraphError extends Error {
  status: number;
  code: number;
  subcode: number | null;
  type: string;
  extra: Record<string, unknown>;

  constructor(status: number, code: number, message: string, subcode: number | null = null, type = 'OAuthException', extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.subcode = subcode;
    this.type = type;
    this.extra = extra;
  }

  toBody(): Record<string, unknown> {
    const error: Record<string, unknown> = { message: this.message, type: this.type, code: this.code };
    if (this.subcode !== null) error['error_subcode'] = this.subcode;
    Object.assign(error, this.extra);
    error['fbtrace_id'] = fbtraceId();
    return { error };
  }
}

export function sendGraph(reply: FastifyReply, e: GraphError): FastifyReply {
  if (e.code === 190) reply.header('www-authenticate', `OAuth "Facebook Platform" "invalid_token" "${e.message.replace(/"/g, "'")}"`);
  return reply.code(e.status).send(e.toBody());
}

export const GE = {
  missingToken: () => new GraphError(400, 2500, 'An active access token must be used to query information about the current user.'),
  badToken: () => new GraphError(400, 190, 'Invalid OAuth access token - Cannot parse access token'),
  expired: (expiredText: string, nowText: string) =>
    new GraphError(400, 190, `Error validating access token: Session has expired on ${expiredText}. The current time is ${nowText}.`, 463),
  revoked: () =>
    new GraphError(
      400,
      190,
      'Error validating access token: The session has been invalidated because the user changed their password or Facebook has changed the session for security reasons.',
      460,
    ),
  deauthorized: (app: string) => new GraphError(400, 190, `Error validating access token: The user has not authorized application ${app}.`, 458),
  permission: (msg = '(#10) Application does not have permission for this action') => new GraphError(403, 10, msg),
  unsupportedGet: (id: string) =>
    new GraphError(
      400,
      100,
      `Unsupported get request. Object with ID '${id}' does not exist, cannot be loaded due to missing permissions, or does not support this operation. Please read the Graph API documentation at https://developers.facebook.com/docs/graph-api`,
      33,
      'GraphMethodException',
    ),
  nonexistingField: (field: string, node: string) => new GraphError(400, 100, `(#100) Tried accessing nonexisting field (${field}) on node type (${node})`),
  param: (msg: string, subcode: number | null = null) => new GraphError(400, 100, msg, subcode),
  appLimit: () => new GraphError(403, 4, '(#4) Application request limit reached', null, 'OAuthException', { is_transient: true }),
  userLimit: () => new GraphError(403, 17, '(#17) User request limit reached', null, 'OAuthException', { is_transient: true }),
  pageLimit: () => new GraphError(403, 32, '(#32) Page request limit reached', null, 'OAuthException', { is_transient: true }),
  customLimit: () => new GraphError(403, 613, '(#613) Calls to this api have exceeded the rate limit.', null, 'OAuthException', { is_transient: true }),
  bucLimit: () =>
    new GraphError(403, 80002, 'There have been too many calls to this Instagram account. Wait a bit and try again. For more info, please refer to https://developers.facebook.com/docs/graph-api/overview/rate-limiting.', null, 'OAuthException', {
      is_transient: true,
    }),
  transient: (status: number) => new GraphError(status, 2, 'An unexpected error has occurred. Please retry your request later.', null, 'OAuthException', { is_transient: true }),
  unknownPath: (path: string) => new GraphError(400, 100, `Unknown path components: ${path}`),
};

export class GoogleError extends Error {
  status: number;
  reason: string;
  domain: string;
  statusText: string;
  extra: Record<string, unknown>;

  constructor(status: number, reason: string, message: string, domain = 'global', statusText = '', extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.reason = reason;
    this.domain = domain;
    this.statusText = statusText || googleStatusText(status);
    this.extra = extra;
  }

  toBody(): Record<string, unknown> {
    return {
      error: {
        code: this.status,
        message: this.message,
        errors: [{ message: this.message, domain: this.domain, reason: this.reason, ...this.extra }],
        status: this.statusText,
      },
    };
  }
}

function googleStatusText(status: number): string {
  switch (status) {
    case 400:
      return 'INVALID_ARGUMENT';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'PERMISSION_DENIED';
    case 404:
      return 'NOT_FOUND';
    case 429:
      return 'RESOURCE_EXHAUSTED';
    case 503:
      return 'UNAVAILABLE';
    default:
      return status >= 500 ? 'INTERNAL' : 'FAILED_PRECONDITION';
  }
}

export function sendGoogle(reply: FastifyReply, e: GoogleError): FastifyReply {
  return reply.code(e.status).header('content-type', 'application/json; charset=UTF-8').send(e.toBody());
}

export interface FieldNode {
  name: string;
  mods: Record<string, string>;
  children: FieldNode[] | null;
}

export function parseFields(input: string | undefined): FieldNode[] {
  if (!input) return [];
  let i = 0;
  const s = input;
  const ws = () => {
    while (i < s.length && /\s/.test(s[i] as string)) i++;
  };
  const ident = (): string => {
    ws();
    const start = i;
    while (i < s.length && /[A-Za-z0-9_]/.test(s[i] as string)) i++;
    return s.slice(start, i);
  };
  const parseList = (): FieldNode[] => {
    const out: FieldNode[] = [];
    for (;;) {
      ws();
      if (i >= s.length || s[i] === '}') break;
      const node = parseItem();
      if (node.name) out.push(node);
      ws();
      if (s[i] === ',') {
        i++;
        continue;
      }
      if (i < s.length && s[i] !== '}') throw new GraphError(400, 100, `(#100) Syntax error "Expected end of string instead of "${s[i]}"." at character ${i}: ${s}`);
    }
    return out;
  };
  const parseItem = (): FieldNode => {
    const name = ident();
    const mods: Record<string, string> = {};
    let children: FieldNode[] | null = null;
    ws();
    while (s[i] === '.') {
      i++;
      const mod = ident();
      ws();
      if (s[i] !== '(') throw new GraphError(400, 100, `(#100) Syntax error "Expected "(" instead of "${s[i] ?? 'end'}"." at character ${i}: ${s}`);
      i++;
      const start = i;
      let depth = 1;
      while (i < s.length && depth > 0) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') depth--;
        if (depth > 0) i++;
      }
      mods[mod] = s.slice(start, i).trim();
      i++;
      ws();
    }
    if (s[i] === '{') {
      i++;
      children = parseList();
      ws();
      if (s[i] !== '}') throw new GraphError(400, 100, `(#100) Syntax error "Expected "}" instead of end of string." at character ${i}: ${s}`);
      i++;
    }
    return { name, mods, children };
  };
  const list = parseList();
  ws();
  if (i < s.length) throw new GraphError(400, 100, `(#100) Syntax error "Expected end of string instead of "${s[i]}"." at character ${i}: ${s}`);
  return list;
}

export type Resolver = (node: FieldNode) => unknown;

export function pick(fields: FieldNode[], available: Record<string, Resolver>, nodeType: string, id: string, defaults: string[] = []): Record<string, unknown> {
  const requested = fields.length > 0 ? fields : defaults.map((name) => ({ name, mods: {}, children: null }));
  const out: Record<string, unknown> = {};
  for (const f of requested) {
    const r = available[f.name];
    if (!r) {
      if (config.strict) throw GE.nonexistingField(f.name, nodeType);
      continue;
    }
    const v = r(f);
    if (v !== undefined && v !== null) out[f.name] = v;
  }
  if (!('id' in out)) out['id'] = id;
  return out;
}

export function multi(req: FastifyRequest, key: string): string[] {
  const body = req.body;
  if (typeof body === 'string') return new URLSearchParams(body).getAll(key);
  if (!body || typeof body !== 'object') return [];
  const v = (body as Record<string, unknown>)[key];
  if (Array.isArray(v)) return v.map(String);
  if (v === undefined || v === null || v === '') return [];
  return String(v).split(/[,\s]+/).filter(Boolean);
}
