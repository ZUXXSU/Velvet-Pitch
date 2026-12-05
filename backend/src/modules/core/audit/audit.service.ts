import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { RequestContext } from '../../../common/context/request-context.js';
import { diffObjects, redact } from './redact.js';

export type AuditActorType = 'user' | 'creator' | 'brand_member' | 'admin' | 'system';

export interface AuditRecordInput {
  actorId?: string | null;
  actorType?: AuditActorType;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  orgId?: string | null;
  before?: unknown;
  after?: unknown;
  data?: Record<string, unknown>;
  reasonCode?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  sessionId?: string | null;
  requestId?: string | null;
}

export interface AuditChainCheck {
  ok: boolean;
  checked: number;
  brokenAt?: string;
}

const LOCK_KEY = 7_340_001;

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditRecordInput): Promise<void> {
    const ctx = RequestContext.get();
    const user = ctx?.user;
    const actorId = input.actorId ?? user?.userId ?? null;
    const actorType: AuditActorType = input.actorType ?? (user ? user.kind : actorId ? 'user' : 'system');
    const diffPart = diffObjects(input.before, input.after);
    const diff = diffPart || input.data ? { ...(diffPart ?? {}), ...(input.data ? { data: redact(input.data) } : {}) } : null;
    const row = {
      ts: new Date(),
      actorId,
      actorType,
      actorRole: input.actorRole ?? (user?.adminRoles.length ? user.adminRoles.join(',') : (user?.brandRole ?? null)),
      sessionId: input.sessionId ?? user?.sessionId ?? null,
      ip: input.ip ?? ctx?.ip ?? null,
      userAgent: (input.userAgent ?? ctx?.userAgent ?? null)?.slice(0, 512) ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      orgId: input.orgId ?? user?.brandId ?? null,
      reasonCode: input.reasonCode ?? null,
      diff: diff as object | null,
      requestId: input.requestId ?? ctx?.requestId ?? null,
    };
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
        const last = await tx.auditLog.findFirst({ orderBy: { id: 'desc' }, select: { hash: true } });
        const prevHash = last?.hash ? Buffer.from(last.hash) : null;
        const hash = AuditService.computeHash(prevHash, row);
        await tx.auditLog.create({
          data: {
            ...row,
            diff: row.diff ?? undefined,
            prevHash: prevHash ? new Uint8Array(prevHash) : null,
            hash: new Uint8Array(hash),
          },
        });
      });
    } catch (err) {
      this.logger.error(`audit write failed for ${input.action}: ${(err as Error).message}`);
      throw err;
    }
  }

  async verifyChain(limit = 10_000, fromId?: bigint): Promise<AuditChainCheck> {
    const rows = await this.prisma.auditLog.findMany({
      where: fromId ? { id: { gte: fromId } } : undefined,
      orderBy: { id: 'asc' },
      take: limit,
    });
    let prev: Buffer | null = rows[0]?.prevHash ? Buffer.from(rows[0].prevHash) : null;
    for (const r of rows) {
      const expected = AuditService.computeHash(prev, {
        ts: r.ts,
        actorId: r.actorId,
        actorType: r.actorType,
        actorRole: r.actorRole,
        sessionId: r.sessionId,
        ip: r.ip,
        userAgent: r.userAgent,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        orgId: r.orgId,
        reasonCode: r.reasonCode,
        diff: (r.diff as object | null) ?? null,
        requestId: r.requestId,
      });
      if (!expected.equals(Buffer.from(r.hash))) return { ok: false, checked: rows.indexOf(r), brokenAt: r.id.toString() };
      prev = Buffer.from(r.hash);
    }
    return { ok: true, checked: rows.length };
  }

  static computeHash(prevHash: Buffer | null, row: Record<string, unknown>): Buffer {
    const h = createHash('sha256');
    if (prevHash) h.update(prevHash);
    h.update(canonicalJson(row));
    return h.digest();
  }
}

export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (typeof value === 'bigint') return JSON.stringify(value.toString());
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
