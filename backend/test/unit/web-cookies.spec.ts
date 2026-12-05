import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { DEV_COOKIE, clearAuthCookies, isInsecureDevRequest, readAuthCookie, setAuthCookies } from '../../src/common/web/web-auth.js';

const req = (proto: string, cookies: Record<string, string> = {}) => ({ headers: { 'x-forwarded-proto': proto }, protocol: proto, cookies }) as unknown as FastifyRequest;

function reply(proto: string) {
  const set: { name: string; opts: Record<string, unknown> }[] = [];
  const cleared: string[] = [];
  const r = {
    request: req(proto),
    setCookie: (name: string, _v: string, opts: Record<string, unknown>) => set.push({ name, opts }),
    clearCookie: (name: string) => cleared.push(name),
  } as unknown as FastifyReply;
  return { r, set, cleared };
}

const tokens = { accessToken: 'a', accessTtlSec: 900, refreshToken: 'r', refreshTtlSec: 3600 };
const env = process.env.APP_ENV;

describe('web auth cookies', () => {
  afterEach(() => {
    process.env.APP_ENV = env;
  });

  it('uses __Host- secure cookies over https', () => {
    process.env.APP_ENV = 'dev';
    const { r, set } = reply('https');
    setAuthCookies(r, tokens);
    expect(set.map((s) => s.name)).toEqual(['__Host-velvet_at', '__Host-velvet_rt']);
    expect(set.every((s) => s.opts.secure === true)).toBe(true);
  });

  it('falls back to non-secure dev cookies over plain http outside prod', () => {
    process.env.APP_ENV = 'dev';
    const { r, set, cleared } = reply('http');
    setAuthCookies(r, tokens);
    expect(set.map((s) => s.name)).toEqual([DEV_COOKIE.access, DEV_COOKIE.refresh]);
    expect(set.every((s) => s.opts.secure === false)).toBe(true);
    clearAuthCookies(r);
    expect(cleared).toEqual(['__Host-velvet_at', '__Host-velvet_rt', DEV_COOKIE.access, DEV_COOKIE.refresh]);
    expect(readAuthCookie(req('http', { velvet_at: 'x' }), 'access')).toBe('x');
  });

  it('never uses insecure cookies in prod', () => {
    process.env.APP_ENV = 'prod';
    expect(isInsecureDevRequest(req('http'))).toBe(false);
    expect(readAuthCookie(req('http', { velvet_at: 'x' }), 'access')).toBeUndefined();
    const { r, set } = reply('http');
    setAuthCookies(r, tokens);
    expect(set[0]?.name).toBe('__Host-velvet_at');
  });
});
