import type { Prisma } from '../../../generated/prisma/client.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { AuditService } from '../../core/audit/audit.service.js';
import type { AuditQuery, AuditVerifyQuery } from '../admin.schemas.js';
import { pageMeta } from '../admin.mappers.js';

type AuditWhere = Prisma.AuditLogWhereInput;

interface AuditRow {
  id: bigint;
  ts: Date;
  actorId: string | null;
  actorType: string;
  actorRole: string | null;
  sessionId: string | null;
  ip: string | null;
  userAgent: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  orgId: string | null;
  reasonCode: string | null;
  diff: unknown;
  requestId: string | null;
  prevHash: Uint8Array | null;
  hash: Uint8Array;
}

const VERIFY_BATCH = 1000;

function rowHash(prevHash: Uint8Array | null, row: AuditRow): Buffer {
  return AuditService.computeHash(prevHash ? Buffer.from(prevHash) : null, {
    ts: row.ts,
    actorId: row.actorId,
    actorType: row.actorType,
    actorRole: row.actorRole,
    sessionId: row.sessionId,
    ip: row.ip,
    userAgent: row.userAgent,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    orgId: row.orgId,
    reasonCode: row.reasonCode,
    diff: (row.diff as object | null) ?? null,
    requestId: row.requestId,
  });
}

@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async query(q: AuditQuery) {
    const and: AuditWhere[] = [];
    if (q.entityType) and.push({ entityType: q.entityType });
    if (q.entityId) and.push({ entityId: q.entityId });
    if (q.actorId) and.push({ actorId: q.actorId });
    if (q.action) and.push({ action: { startsWith: q.action } });
    if (q.from) and.push({ ts: { gte: parseBound(q.from, false) } });
    if (q.to) and.push({ ts: { lte: parseBound(q.to, true) } });
    const where: AuditWhere = and.length ? { AND: and } : {};
    const asc = q.sort === 'ts' || q.sort === 'id';
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { id: asc ? 'asc' : 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    const actorIds = [...new Set(rows.map((r) => r.actorId).filter((a): a is string => !!a))];
    const actors = actorIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, kind: true } })
      : [];
    const actorMap = new Map(actors.map((a) => [a.id, a]));
    return {
      data: rows.map((r) => ({
        id: r.id.toString(),
        at: r.ts.toISOString(),
        actor: r.actorId ? { id: r.actorId, name: actorMap.get(r.actorId)?.name, kind: actorMap.get(r.actorId)?.kind } : undefined,
        actorType: r.actorType,
        actorRole: r.actorRole ?? undefined,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId ?? undefined,
        orgId: r.orgId ?? undefined,
        reasonCode: r.reasonCode ?? undefined,
        diff: r.diff ?? undefined,
        ip: r.ip ?? undefined,
        requestId: r.requestId ?? undefined,
        hash: Buffer.from(r.hash).toString('hex'),
      })),
      meta: pageMeta(q.page, q.pageSize, total),
    };
  }

  async verify(q: AuditVerifyQuery) {
    const started = Date.now();
    let cursor: bigint | undefined;
    let prev: AuditRow | null = null;
    if (q.fromId && q.fromId > 1) {
      prev = (await this.prisma.auditLog.findFirst({ where: { id: { lt: BigInt(q.fromId) } }, orderBy: { id: 'desc' } })) as AuditRow | null;
    }
    let checked = 0;
    let firstId: string | undefined;
    let lastId: string | undefined;

    while (checked < q.limit) {
      const take = Math.min(VERIFY_BATCH, q.limit - checked);
      const batch = (await this.prisma.auditLog.findMany({
        where: cursor !== undefined ? { id: { gt: cursor } } : q.fromId ? { id: { gte: BigInt(q.fromId) } } : {},
        orderBy: { id: 'asc' },
        take,
      })) as AuditRow[];
      if (!batch.length) break;
      for (const row of batch) {
        firstId ??= row.id.toString();
        const expectedPrev = prev ? Buffer.from(prev.hash) : null;
        const actualPrev = row.prevHash ? Buffer.from(row.prevHash) : null;
        const linkOk = expectedPrev === null ? actualPrev === null || prev === null : actualPrev !== null && expectedPrev.equals(actualPrev);
        if (!linkOk) {
          return this.broken(row, 'prev_hash_mismatch', checked, firstId, started);
        }
        const recomputed = rowHash(row.prevHash, row);
        if (!recomputed.equals(Buffer.from(row.hash))) {
          return this.broken(row, 'hash_mismatch', checked, firstId, started);
        }
        prev = row;
        checked += 1;
        lastId = row.id.toString();
      }
      cursor = batch[batch.length - 1]!.id;
      if (batch.length < take) break;
    }
    const remaining = cursor !== undefined ? await this.prisma.auditLog.count({ where: { id: { gt: cursor } } }) : 0;
    return {
      valid: true,
      checked,
      fromId: firstId,
      toId: lastId,
      headHash: prev ? Buffer.from(prev.hash).toString('hex') : undefined,
      complete: remaining === 0,
      nextFromId: remaining > 0 && cursor !== undefined ? (cursor + 1n).toString() : undefined,
      durationMs: Date.now() - started,
    };
  }

  private broken(row: AuditRow, reason: string, checked: number, firstId: string | undefined, started: number) {
    return {
      valid: false,
      checked,
      fromId: firstId,
      brokenAt: { id: row.id.toString(), at: row.ts.toISOString(), action: row.action, reason },
      complete: false,
      durationMs: Date.now() - started,
    };
  }
}

function parseBound(v: string, end: boolean): Date {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T${end ? '23:59:59.999' : '00:00:00.000'}Z`) : new Date(v);
  if (Number.isNaN(d.getTime())) throw new AppError('INVALID_DATE', `Invalid date: ${v}`, 422);
  return d;
}
