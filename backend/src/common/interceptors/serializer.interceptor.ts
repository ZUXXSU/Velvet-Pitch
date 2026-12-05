import { Injectable, Logger, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { z } from 'zod';
import { map, type Observable } from 'rxjs';
import { SERIALIZE_KEY } from '../decorators/serialize.decorator.js';
import type { VelvetRequest } from '../types/request.js';

const BRAND_FORBIDDEN_WORDS = new Set(['email', 'emails', 'phone', 'phones', 'mobile', 'whatsapp', 'contact', 'contacts', 'pan', 'aadhaar', 'ifsc', 'upi', 'dob', 'birth', 'password', 'token', 'tokens', 'secret', 'otp', 'gstin']);
const BRAND_ACCOUNT_QUALIFIERS = new Set(['number', 'no', 'num', 'bank']);

export function isBrandForbiddenKey(key: string): boolean {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return words.some((w, i) => BRAND_FORBIDDEN_WORDS.has(w) || (w === 'account' && (BRAND_ACCOUNT_QUALIFIERS.has(words[i - 1] ?? '') || BRAND_ACCOUNT_QUALIFIERS.has(words[i + 1] ?? ''))));
}
const BRAND_CONTACT_ALLOWED_PREFIXES = ['/v1/brand/team', '/v1/brand/invites', '/v1/brand/agency', '/v1/brand/profile', '/v1/brand/settings', '/v1/brand/billing', '/v1/privacy/notice', '/v1/auth', '/v1/store/catalog'];

export function toJsonSafe(value: unknown, depth = 0): unknown {
  if (depth > 40) return value;
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') {
    const n = Number(value);
    return Number.isSafeInteger(n) ? n : value.toString();
  }
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return undefined;
  if (Array.isArray(value)) return value.map((v) => toJsonSafe(v, depth + 1));
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null && typeof (value as { toJSON?: unknown }).toJSON === 'function') {
      return toJsonSafe((value as { toJSON: () => unknown }).toJSON(), depth + 1);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const safe = toJsonSafe(v, depth + 1);
      if (safe !== undefined) out[k] = safe;
    }
    return out;
  }
  return value;
}

export function stripBrandForbidden(value: unknown, found: string[], path = '$'): unknown {
  if (Array.isArray(value)) return value.map((v, i) => stripBrandForbidden(v, found, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isBrandForbiddenKey(k)) {
        found.push(`${path}.${k}`);
        continue;
      }
      out[k] = stripBrandForbidden(v, found, `${path}.${k}`);
    }
    return out;
  }
  return value;
}

@Injectable()
export class ResponseSerializerInterceptor implements NestInterceptor {
  private readonly logger = new Logger('ContactGuard');

  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const schema = this.reflector.getAllAndOverride<z.ZodType | undefined>(SERIALIZE_KEY, [context.getHandler(), context.getClass()]);
    const req = context.switchToHttp().getRequest<VelvetRequest>();
    const path = (req.url ?? '').split('?')[0] ?? '';
    const brandSurface = /^\/v\d+\/brand(\/|$)/.test(path) || req.user?.kind === 'brand_member';
    const contactAllowed = BRAND_CONTACT_ALLOWED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
    return next.handle().pipe(
      map((body: unknown) => {
        if (body === undefined || body === null || typeof body !== 'object') return toJsonSafe(body);
        let out = toJsonSafe(body);
        if (schema) {
          const parsed = schema.safeParse(out);
          if (!parsed.success) {
            this.logger.error(`Response for ${req.method} ${path} does not match its schema: ${parsed.error.message.slice(0, 500)}`);
            throw parsed.error;
          }
          out = toJsonSafe(parsed.data);
        }
        if (brandSurface && !contactAllowed) {
          const found: string[] = [];
          out = stripBrandForbidden(out, found);
          if (found.length) this.logger.error(`Stripped contact-like fields from brand response ${req.method} ${path}: ${found.slice(0, 10).join(', ')}`);
        }
        return out;
      }),
    );
  }
}
