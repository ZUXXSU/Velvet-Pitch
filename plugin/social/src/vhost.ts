import type { IncomingMessage } from 'node:http';
import { config } from './config.ts';

export type Vhost = 'admin' | 'ig-web' | 'ig-api' | 'ig-graph' | 'fb-graph' | 'g-accounts' | 'g-oauth2' | 'g-apis' | 'g-yta';

export interface VhostDef {
  id: Vhost;
  host: string;
  port: number;
  label: string;
}

export const VHOSTS: VhostDef[] = [
  { id: 'admin', host: 'social.plugin.localhost', port: config.portBase, label: 'Admin / inspector' },
  { id: 'ig-web', host: 'www.instagram.com', port: config.portBase + 1, label: 'Instagram consent + public pages' },
  { id: 'ig-api', host: 'api.instagram.com', port: config.portBase + 2, label: 'Instagram code exchange' },
  { id: 'ig-graph', host: 'graph.instagram.com', port: config.portBase + 3, label: 'Instagram Graph (IG Login)' },
  { id: 'fb-graph', host: 'graph.facebook.com', port: config.portBase + 4, label: 'Facebook Graph (hashtags, Business Discovery)' },
  { id: 'g-accounts', host: 'accounts.google.com', port: config.portBase + 5, label: 'Google consent + discovery' },
  { id: 'g-oauth2', host: 'oauth2.googleapis.com', port: config.portBase + 6, label: 'Google token / revoke / tokeninfo' },
  { id: 'g-apis', host: 'www.googleapis.com', port: config.portBase + 7, label: 'YouTube Data v3 + JWKS + userinfo' },
  { id: 'g-yta', host: 'youtubeanalytics.googleapis.com', port: config.portBase + 8, label: 'YouTube Analytics v2' },
];

const byHost = new Map<string, VhostDef>();
for (const v of VHOSTS) {
  byHost.set(v.host, v);
  byHost.set(`${v.host}.social.plugin`, v);
}
byHost.set('social.plugin', VHOSTS[0] as VhostDef);
const byPort = new Map<number, VhostDef>(VHOSTS.map((v) => [v.port, v]));

export function vhostDef(id: Vhost): VhostDef {
  return VHOSTS.find((v) => v.id === id) as VhostDef;
}

export interface Resolution {
  def: VhostDef;
  via: 'forwarded' | 'host' | 'port';
  requestHost: string;
  proto: string;
}

function header(raw: IncomingMessage, name: string): string | undefined {
  const v = raw.headers[name];
  if (Array.isArray(v)) return v[0];
  return v;
}

function stripPort(h: string): string {
  const s = h.trim().toLowerCase();
  if (s.startsWith('[')) return s.slice(0, s.indexOf(']') + 1);
  const idx = s.lastIndexOf(':');
  return idx > 0 ? s.slice(0, idx) : s;
}

const cache = new WeakMap<IncomingMessage, Resolution | null>();

export function resolveVhost(raw: IncomingMessage): Resolution | null {
  if (cache.has(raw)) return cache.get(raw) ?? null;
  const fwdHost = header(raw, 'x-forwarded-host')?.split(',')[0]?.trim();
  const host = header(raw, 'host') ?? '';
  const fwdProto = header(raw, 'x-forwarded-proto')?.split(',')[0]?.trim();
  let res: Resolution | null = null;
  if (fwdHost) {
    const def = byHost.get(stripPort(fwdHost));
    if (def) res = { def, via: 'forwarded', requestHost: fwdHost, proto: fwdProto ?? 'https' };
  }
  if (!res && host) {
    const def = byHost.get(stripPort(host));
    if (def) res = { def, via: 'host', requestHost: host, proto: fwdProto ?? (stripPort(host) === def.host ? 'https' : 'http') };
  }
  if (!res) {
    const port = raw.socket?.localPort;
    const def = port !== undefined ? byPort.get(port) : undefined;
    if (def) res = { def, via: 'port', requestHost: host || `localhost:${def.port}`, proto: fwdProto ?? 'http' };
  }
  cache.set(raw, res);
  return res;
}

export function originFor(res: Resolution | null, target: Vhost): string {
  const def = vhostDef(target);
  if (!res) return `http://localhost:${def.port}`;
  if (res.via === 'forwarded') return `${res.proto}://${def.host}`;
  if (res.via === 'host') {
    const h = stripPort(res.requestHost);
    if (h.endsWith('.social.plugin') || h === 'social.plugin' || h === 'social.plugin.localhost') {
      return def.id === 'admin' ? `http://social.plugin.localhost:${def.port}` : `http://${def.host}.social.plugin:${def.port}`;
    }
    return `${res.proto}://${def.host}`;
  }
  const h = stripPort(res.requestHost) || 'localhost';
  return `${res.proto}://${h}:${def.port}`;
}

export function stripGraphVersion(path: string): { path: string; version: string | null } {
  const m = /^\/(v\d+\.\d+)(?=\/|$|\?)/.exec(path);
  if (!m) return { path, version: null };
  const rest = path.slice(m[0].length);
  return { path: rest === '' || rest.startsWith('?') ? `/${rest}` : rest, version: m[1] ?? null };
}

export function rewriteUrl(raw: IncomingMessage): string {
  const url = raw.url ?? '/';
  const res = resolveVhost(raw);
  if (!res) return `/__vh/unknown${url.startsWith('/') ? url : `/${url}`}`;
  let path = url.startsWith('/') ? url : `/${url}`;
  if (res.def.id === 'ig-graph' || res.def.id === 'fb-graph') path = stripGraphVersion(path).path;
  return `/__vh/${res.def.id}${path}`;
}

export function knownHostsList(): string[] {
  return VHOSTS.map((v) => `${v.host} (port ${v.port})`);
}
