import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { ClientErrorBody, ClientErrorQuery } from './platform.schemas.js';

const SCRUBBERS: [RegExp, string][] = [
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[jwt]'],
  [/bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]'],
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]'],
  [/(?:\+?\d[\s-]?){10,14}/g, '[phone]'],
  [/\b\d{6,}\b/g, '[digits]'],
  [/([?&](?:token|code|key|password|secret|otp)=)[^&#\s]+/gi, '$1[redacted]'],
];

export function scrub(input: string): string {
  return SCRUBBERS.reduce((s, [re, rep]) => s.replace(re, rep), input);
}

function scrubDeep(value: unknown, depth = 0): unknown {
  if (depth > 4) return null;
  if (typeof value === 'string') return scrub(value).slice(0, 1000);
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => scrubDeep(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value).slice(0, 30)) {
      if (/email|phone|password|token|secret|otp|name|address/i.test(k)) continue;
      out[k] = scrubDeep(v, depth + 1);
    }
    return out;
  }
  return value ?? null;
}

@Injectable()
export class TelemetryService {
  constructor(private readonly prisma: PrismaService) {}

  async record(body: ClientErrorBody, userId?: string) {
    const message = scrub(body.message);
    const fingerprint = createHash('sha256').update(`${body.platform}:${message.slice(0, 200)}`).digest('hex').slice(0, 32);
    await this.prisma.clientError.create({
      data: {
        platform: body.platform,
        message,
        stack: body.stack ? scrub(body.stack) : null,
        url: body.url ? scrub(body.url) : null,
        release: body.release ?? null,
        fingerprint,
        userId: userId ?? null,
        context: body.context ? (scrubDeep(body.context) as object) : undefined,
      },
    });
    return { ok: true };
  }

  async list(query: ClientErrorQuery) {
    const rows = await this.prisma.clientError.findMany({
      where: {
        ...(query.platform ? { platform: query.platform } : {}),
        ...(query.q ? { message: { contains: query.q, mode: 'insensitive' as const } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      nextCursor: rows.length > query.limit ? items[items.length - 1]!.id : null,
    };
  }
}
