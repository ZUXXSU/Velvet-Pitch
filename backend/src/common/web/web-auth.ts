import { WEB_AUTH } from '@velvet/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../errors.js';

export const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isWebClient(req: FastifyRequest): boolean {
  const v = req.headers[WEB_AUTH.clientHeader];
  return (Array.isArray(v) ? v[0] : v)?.toLowerCase() === WEB_AUTH.clientHeaderValue;
}

export function readCookie(req: FastifyRequest, name: string): string | undefined {
  const cookies = (req as FastifyRequest & { cookies?: Record<string, string | undefined> }).cookies;
  return cookies?.[name] || undefined;
}

function requestOrigin(req: FastifyRequest): string | undefined {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin !== 'null') return origin.replace(/\/$/, '');
  const referer = req.headers.referer;
  if (typeof referer === 'string') {
    try {
      return new URL(referer).origin;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function selfOrigin(req: FastifyRequest): string | undefined {
  const host = req.headers['x-forwarded-host'] ?? req.headers.host;
  if (!host) return undefined;
  const proto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https').split(',')[0]!.trim();
  return `${proto}://${String(host).split(',')[0]!.trim()}`;
}

export function assertCsrf(req: FastifyRequest, allowedOrigins: readonly string[]): void {
  if (SAFE_METHODS.has(req.method)) return;
  const csrf = req.headers[WEB_AUTH.csrfHeader];
  if ((Array.isArray(csrf) ? csrf[0] : csrf) !== WEB_AUTH.csrfHeaderValue) {
    throw new AppError('CSRF_FAILED', 'Missing CSRF header', 403);
  }
  const origin = requestOrigin(req);
  const self = selfOrigin(req);
  if (!origin || (origin !== self && !allowedOrigins.includes(origin))) {
    throw new AppError('CSRF_FAILED', 'Cross-origin request rejected', 403);
  }
}

export interface WebTokenCookies {
  accessToken: string;
  accessTtlSec: number;
  refreshToken: string;
  refreshTtlSec: number;
}

type CookieReply = FastifyReply & {
  setCookie: (name: string, value: string, opts: Record<string, unknown>) => FastifyReply;
  clearCookie: (name: string, opts: Record<string, unknown>) => FastifyReply;
};

export const DEV_COOKIE = { access: 'velvet_at', refresh: 'velvet_rt' } as const;

export function isInsecureDevRequest(req: FastifyRequest): boolean {
  if (process.env.APP_ENV === 'prod') return false;
  const proto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https').split(',')[0]!.trim();
  return proto === 'http';
}

export function readAuthCookie(req: FastifyRequest, which: 'access' | 'refresh'): string | undefined {
  const secure = readCookie(req, which === 'access' ? WEB_AUTH.accessCookie : WEB_AUTH.refreshCookie);
  if (secure || process.env.APP_ENV === 'prod') return secure;
  return readCookie(req, DEV_COOKIE[which]);
}

function cookieSetup(reply: FastifyReply) {
  const insecure = isInsecureDevRequest(reply.request);
  return {
    insecure,
    access: insecure ? DEV_COOKIE.access : WEB_AUTH.accessCookie,
    refresh: insecure ? DEV_COOKIE.refresh : WEB_AUTH.refreshCookie,
    base: { httpOnly: true, secure: !insecure, sameSite: 'lax', path: '/' },
  };
}

export function setAuthCookies(reply: FastifyReply, tokens: WebTokenCookies): void {
  const r = reply as CookieReply;
  const { access, refresh, base } = cookieSetup(reply);
  r.setCookie(access, tokens.accessToken, { ...base, maxAge: tokens.accessTtlSec });
  r.setCookie(refresh, tokens.refreshToken, { ...base, path: WEB_AUTH.refreshCookiePath, maxAge: tokens.refreshTtlSec });
}

export function clearAuthCookies(reply: FastifyReply): void {
  const r = reply as CookieReply;
  const { insecure, base } = cookieSetup(reply);
  const secureBase = { ...base, secure: true };
  r.clearCookie(WEB_AUTH.accessCookie, secureBase);
  r.clearCookie(WEB_AUTH.refreshCookie, { ...secureBase, path: WEB_AUTH.refreshCookiePath });
  if (insecure) {
    r.clearCookie(DEV_COOKIE.access, base);
    r.clearCookie(DEV_COOKIE.refresh, { ...base, path: WEB_AUTH.refreshCookiePath });
  }
}
