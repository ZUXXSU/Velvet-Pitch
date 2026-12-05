import { Logger } from '@nestjs/common';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import ipaddr from 'ipaddr.js';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { ConfigService } from '../config/config.service.js';
import { CspBuilder, inlineScriptHashes } from './csp.js';

type App = 'brand' | 'admin';

const RESERVED = /^\/(v\d+|docs|health|\.well-known)(\/|$)/;
const LONG_CACHE = 'public, max-age=31536000, immutable';

interface Resolved {
  rel: string;
  abs: string;
  status: number;
}

export class StaticWeb {
  private readonly logger = new Logger('StaticWeb');
  private readonly roots: Record<App, string>;
  private readonly csp: CspBuilder;
  private readonly hashCache = new Map<string, { mtime: number; csp: string }>();
  private readonly adminHosts: string[];
  private readonly adminCidrs: [ipaddr.IPv4 | ipaddr.IPv6, number][];

  constructor(private readonly config: ConfigService) {
    const base = config.get('WEB_STATIC_DIR') ?? path.resolve(import.meta.dirname, '..', '..', 'build', 'web');
    this.roots = { brand: path.join(base, 'brand'), admin: path.join(base, 'admin') };
    this.csp = new CspBuilder(config);
    this.adminHosts = config.get('ADMIN_HOSTS').map((h) => h.toLowerCase());
    this.adminCidrs = config.get('ADMIN_ALLOWED_CIDRS').flatMap((c) => {
      try {
        return [ipaddr.parseCIDR(c)];
      } catch {
        this.logger.warn(`Ignoring invalid ADMIN_ALLOWED_CIDRS entry ${c}`);
        return [];
      }
    });
  }

  async register(fastify: FastifyInstance): Promise<void> {
    const available = (Object.keys(this.roots) as App[]).filter((a) => existsSync(path.join(this.roots[a], 'index.html')));
    if (!available.length) {
      this.logger.warn(`No static web builds found under ${path.dirname(this.roots.brand)}; run "pnpm build:web"`);
    }
    await fastify.register(fastifyStatic, { root: path.dirname(this.roots.brand), serve: false, decorateReply: true });
    const admin = (req: FastifyRequest, reply: FastifyReply) => this.handle('admin', req, reply);
    const brand = (req: FastifyRequest, reply: FastifyReply) => this.handle('brand', req, reply);
    fastify.get('/admin', admin);
    fastify.get('/admin/*', admin);
    fastify.get('/', brand);
    fastify.get('/*', brand);
  }

  private adminAllowed(req: FastifyRequest): boolean {
    if (this.adminHosts.length) {
      const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0]!.trim().toLowerCase().replace(/:\d+$/, '');
      if (!this.adminHosts.includes(host)) return false;
    }
    if (this.adminCidrs.length) {
      try {
        let ip = ipaddr.parse(req.ip);
        if (ip.kind() === 'ipv6' && (ip as ipaddr.IPv6).isIPv4MappedAddress()) ip = (ip as ipaddr.IPv6).toIPv4Address();
        if (!this.adminCidrs.some(([range, bits]) => ip.kind() === range.kind() && ip.match([range, bits] as never))) return false;
      } catch {
        return false;
      }
    }
    return true;
  }

  private isAdminHost(req: FastifyRequest): boolean {
    if (!this.adminHosts.length) return false;
    const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0]!.trim().toLowerCase().replace(/:\d+$/, '');
    return this.adminHosts.includes(host);
  }

  private notFound(reply: FastifyReply) {
    return reply
      .status(404)
      .header('Cache-Control', 'no-store')
      .header('Content-Security-Policy', CspBuilder.api())
      .send({ error: { code: 'NOT_FOUND', message: 'Not found' } });
  }

  private async handle(app: App, req: FastifyRequest, reply: FastifyReply) {
    const urlPath = decodeURIComponent((req.url.split('?')[0] ?? '/').replace(/\/{2,}/g, '/'));
    if (RESERVED.test(urlPath)) return this.notFound(reply);
    if (app === 'brand' && this.isAdminHost(req) && (urlPath === '/' || urlPath === '')) {
      return reply.redirect('/admin/', 302);
    }
    if (app === 'admin' && !this.adminAllowed(req)) return this.notFound(reply);
    const root = this.roots[app];
    if (!existsSync(path.join(root, 'index.html'))) return this.notFound(reply);
    const relUrl = app === 'admin' ? urlPath.replace(/^\/admin/, '') || '/' : urlPath;
    if (app === 'admin' && urlPath === '/admin') return reply.redirect('/admin/', 301);
    if (!urlPath.endsWith('/') && !/\.[a-z0-9]{1,8}$/i.test(path.posix.basename(urlPath))) {
      const dirRel = path.posix.normalize(relUrl).replace(/^\/+/, '');
      if (dirRel && !dirRel.startsWith('..') && existsSync(path.join(root, dirRel, 'index.html'))) {
        const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
        return reply.redirect(`${urlPath}/${query}`, 301);
      }
    }
    const resolved = this.resolve(root, relUrl, app);
    if (!resolved) return this.notFound(reply);
    const isHtml = resolved.rel.endsWith('.html');
    this.securityHeaders(reply);
    if (isHtml) {
      reply.header('Cache-Control', 'no-cache');
      reply.header('Content-Security-Policy', this.htmlCsp(resolved.abs));
    } else if (/\/_next\/static\//.test(relUrl)) {
      reply.header('Cache-Control', LONG_CACHE);
    } else {
      reply.header('Cache-Control', /^\/(admin\/)?(images|videos)\//.test(urlPath) ? 'public, max-age=31536000' : 'public, max-age=3600');
    }
    reply.status(resolved.status);
    return reply.sendFile(resolved.rel, root, { cacheControl: false, dotfiles: 'deny' });
  }

  private resolve(root: string, relUrl: string, app: App): Resolved | null {
    const clean = path.posix.normalize(relUrl).replace(/^(\.\.(\/|$))+/, '');
    if (clean.includes('..')) return null;
    const trimmed = clean.replace(/^\/+/, '');
    const candidates = trimmed === '' ? ['index.html'] : clean.endsWith('/') ? [path.posix.join(trimmed, 'index.html')] : [trimmed, `${trimmed}.html`, path.posix.join(trimmed, 'index.html')];
    for (const rel of candidates) {
      const abs = path.join(root, rel);
      if (!abs.startsWith(root)) return null;
      if (existsSync(abs) && statSync(abs).isFile()) return { rel, abs, status: 200 };
    }
    if (/\.[a-z0-9]{1,8}$/i.test(trimmed)) return null;
    if (existsSync(path.join(root, '404.html'))) {
      return { rel: '404.html', abs: path.join(root, '404.html'), status: 404 };
    }
    return { rel: 'index.html', abs: path.join(root, 'index.html'), status: 200 };
  }

  private htmlCsp(abs: string): string {
    const mtime = statSync(abs).mtimeMs;
    const cached = this.hashCache.get(abs);
    if (cached && cached.mtime === mtime) return cached.csp;
    const csp = this.csp.html(inlineScriptHashes(readFileSync(abs, 'utf8')));
    this.hashCache.set(abs, { mtime, csp });
    return csp;
  }

  private securityHeaders(reply: FastifyReply): void {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.razorpay.com" "https://sdk.cashfree.com")');
    if (this.config.isProd) reply.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  }
}
