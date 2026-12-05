import type { IncomingMessage } from 'node:http';

export interface HostRoute {
  upstream: string;
  prefix: string;
  hosts?: string[];
}

export interface HostRouterOptions {
  header?: string;
  passthrough?: string[];
}

export interface HostRouter {
  rewriteUrl: (req: IncomingMessage) => string;
  upstreamOf: (url: string) => string | undefined;
}

export function createHostRouter(routes: HostRoute[], opts: HostRouterOptions = {}): HostRouter {
  const header = (opts.header ?? 'x-plugin-upstream').toLowerCase();
  const passthrough = ['/__admin', ...(opts.passthrough ?? [])];
  const byUpstream = new Map(routes.map((r) => [r.upstream.toLowerCase(), r]));
  const byHost = new Map<string, HostRoute>();
  for (const r of routes) for (const h of r.hosts ?? []) byHost.set(h.toLowerCase(), r);
  const sorted = [...routes].sort((a, b) => b.prefix.length - a.prefix.length);

  const startsWithPrefix = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);

  const rewriteUrl = (req: IncomingMessage): string => {
    const url = req.url ?? '/';
    if (passthrough.some((p) => startsWithPrefix(url, p))) return url;
    if (sorted.some((r) => startsWithPrefix(url, r.prefix))) return url;
    const hv = req.headers[header];
    const upstreamHeader = (Array.isArray(hv) ? hv[0] : hv)?.trim().toLowerCase();
    let route = upstreamHeader ? byUpstream.get(upstreamHeader) : undefined;
    if (!route) {
      const forwarded = req.headers['x-forwarded-host'];
      const rawHost = (Array.isArray(forwarded) ? forwarded[0] : forwarded) ?? req.headers.host ?? '';
      const host = rawHost.split(',')[0]!.trim().toLowerCase().replace(/:\d+$/, '');
      route = byHost.get(host);
    }
    if (!route) return url;
    return `${route.prefix}${url.startsWith('/') ? url : `/${url}`}`;
  };

  const upstreamOf = (url: string): string | undefined => sorted.find((r) => startsWithPrefix(url, r.prefix))?.upstream;

  return { rewriteUrl, upstreamOf };
}
