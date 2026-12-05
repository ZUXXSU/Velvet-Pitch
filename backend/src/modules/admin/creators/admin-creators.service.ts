import type { Prisma } from '../../../generated/prisma/client.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import {
  CREATOR_SORT_FIELDS,
  type AdminCreatorPatch,
  type AdminCreatorQuery,
  type RevealContactInput,
} from '../admin.schemas.js';
import { pageMeta, parseSort, toCreatorAdmin, type CreatorRow, type RevealedContact } from '../admin.mappers.js';

type CreatorWhere = Prisma.CreatorWhereInput;
type CreatorOrderBy = Prisma.CreatorOrderByWithRelationInput | Prisma.CreatorOrderByWithRelationInput[];

export const CONTACT_REVEAL_TTL_MIN = 10;

const CREATOR_ADMIN_INCLUDE = {
  languages: { select: { languageCode: true } },
  socialAccounts: {
    select: { platform: true, username: true, connected: true, status: true, followers: true, lastSyncedAt: true },
  },
  contact: { select: { emailMasked: true, phoneMasked: true } },
} as const;

const OPTIONAL_SORT_FIELDS = new Set<string>(['trustScore', 'ratePaise']);

@Injectable()
export class AdminCreatorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  buildWhere(q: AdminCreatorQuery): CreatorWhere {
    const and: CreatorWhere[] = [{ deletedAt: null }];
    const tiers = merge(q.tier, q['tier[]']);
    const languages = merge(q.language, q['language[]']);
    const cityTiers = merge(q.cityTier, q['cityTier[]']);
    const categories = merge(q.category, q['category[]']);

    if (q.q) {
      const term = q.q.replace(/^@/, '');
      and.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { handle: { contains: term, mode: 'insensitive' } },
        ],
      });
    }
    if (tiers?.length) and.push({ tier: { in: tiers } });
    if (languages?.length) and.push({ languages: { some: { languageCode: { in: languages } } } });
    if (q.state) and.push({ state: { equals: q.state, mode: 'insensitive' } });
    if (q.city) and.push({ city: { equals: q.city, mode: 'insensitive' } });
    if (cityTiers?.length) and.push({ cityTier: { in: cityTiers } });
    if (categories?.length) and.push({ categoryKey: { in: categories } });
    if (q.minEngagement !== undefined) and.push({ engagementRate: { gte: q.minEngagement } });
    if (q.maxEngagement !== undefined) and.push({ engagementRate: { lte: q.maxEngagement } });
    if (q.minAvgViews !== undefined) and.push({ avgViews: { gte: q.minAvgViews } });
    if (q.maxAvgViews !== undefined) and.push({ avgViews: { lte: q.maxAvgViews } });
    if (q.rateMin !== undefined) and.push({ ratePaise: { gte: BigInt(q.rateMin) } });
    if (q.rateMax !== undefined) and.push({ ratePaise: { lte: BigInt(q.rateMax) } });
    if (q.minTrust !== undefined) and.push({ trustScore: { gte: q.minTrust } });
    if (q.premium !== undefined) and.push({ premium: q.premium });
    if (q.kycStatus) and.push({ kycStatus: q.kycStatus });
    return { AND: and };
  }

  async search(q: AdminCreatorQuery) {
    const where = this.buildWhere(q);
    const { field, dir } = parseSort(q.sort, CREATOR_SORT_FIELDS, 'createdAt');
    const orderBy = (
      OPTIONAL_SORT_FIELDS.has(field) ? [{ [field]: { sort: dir, nulls: 'last' } }, { id: 'asc' }] : [{ [field]: dir }, { id: 'asc' }]
    ) as CreatorOrderBy;

    const [rows, total] = await Promise.all([
      this.prisma.creator.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: CREATOR_ADMIN_INCLUDE,
      }),
      this.prisma.creator.count({ where }),
    ]);
    return { data: rows.map((r) => toCreatorAdmin(r as unknown as CreatorRow)), meta: pageMeta(q.page, q.pageSize, total) };
  }

  async get(id: string, actor: AuthUser) {
    const creator = await this.prisma.creator.findFirst({ where: { id, deletedAt: null }, include: CREATOR_ADMIN_INCLUDE });
    if (!creator) throw new AppError('NOT_FOUND', 'Creator not found', 404);
    const [meta, revealed, notes, viewLog] = await Promise.all([
      this.prisma.creatorAdminMeta.findUnique({ where: { creatorId: id } }),
      this.activeReveal(id, actor.userId),
      this.prisma.adminNote.findMany({
        where: { entityType: 'creator', entityId: id },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, body: true, authorId: true, pinned: true, createdAt: true },
      }),
      this.prisma.piiAccessLog.findMany({
        where: { subjectType: 'creator_contact', subjectId: id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { actorId: true, reasonCode: true, createdAt: true },
      }),
    ]);
    return {
      ...toCreatorAdmin(creator as unknown as CreatorRow, revealed, meta ?? undefined),
      adminNotes: notes.map((n) => ({ id: n.id, body: n.body, authorId: n.authorId, pinned: n.pinned, at: n.createdAt.toISOString() })),
      contactAccessLog: viewLog.map((l) => ({ actorId: l.actorId, reasonCode: l.reasonCode, at: l.createdAt.toISOString() })),
    };
  }

  async patch(id: string, body: AdminCreatorPatch, actor: AuthUser, ip?: string) {
    const before = await this.prisma.creator.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, premium: true, tier: true, flags: true },
    });
    if (!before) throw new AppError('NOT_FOUND', 'Creator not found', 404);
    const beforeMeta = await this.prisma.creatorAdminMeta.findUnique({ where: { creatorId: id } });

    await this.prisma.$transaction(async (tx) => {
      const data: { premium?: boolean; tier?: NonNullable<AdminCreatorPatch['tierOverride']>; flags?: string[] } = {};
      if (body.premium !== undefined) data.premium = body.premium;
      if (body.tierOverride) data.tier = body.tierOverride;
      if (body.flags) data.flags = [...new Set(body.flags)];
      if (Object.keys(data).length) await tx.creator.update({ where: { id }, data });

      if (body.tierOverride !== undefined || body.notes !== undefined) {
        const metaData = {
          ...(body.tierOverride !== undefined ? { tierOverride: body.tierOverride } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
          updatedById: actor.userId,
        };
        await tx.creatorAdminMeta.upsert({ where: { creatorId: id }, update: metaData, create: { creatorId: id, ...metaData } });
      }
      if (body.notes) {
        await tx.adminNote.create({ data: { entityType: 'creator', entityId: id, authorId: actor.userId, body: body.notes } });
      }
    });

    await this.audit.record({
      actorId: actor.userId,
      action: 'creator.admin_update',
      entityType: 'creator',
      entityId: id,
      before: { premium: before.premium, tier: before.tier, flags: before.flags, tierOverride: beforeMeta?.tierOverride ?? null },
      after: { premium: body.premium, tierOverride: body.tierOverride, flags: body.flags, notesChanged: body.notes !== undefined },
      ip,
    });
    return this.get(id, actor);
  }

  async revealContact(id: string, body: RevealContactInput, actor: AuthUser, ip?: string) {
    const creator = await this.prisma.creator.findFirst({ where: { id, deletedAt: null }, select: { id: true, userId: true } });
    if (!creator) throw new AppError('NOT_FOUND', 'Creator not found', 404);
    const contact = await this.prisma.creatorContact.findUnique({ where: { creatorId: id } });
    if (!contact) throw new AppError('CONTACT_NOT_FOUND', 'No contact details on file for this creator', 404);

    const [email, phone, whatsapp] = await Promise.all([
      this.crypto.decrypt(contact.emailEnc),
      contact.phoneEnc ? this.crypto.decrypt(contact.phoneEnc) : Promise.resolve(null),
      contact.whatsappEnc ? this.crypto.decrypt(contact.whatsappEnc) : Promise.resolve(null),
    ]);
    const expiresAt = new Date(Date.now() + CONTACT_REVEAL_TTL_MIN * 60_000);
    const fields = ['email', ...(phone ? ['phone'] : []), ...(whatsapp ? ['whatsapp'] : [])];

    await this.prisma.piiAccessLog.create({
      data: {
        actorId: actor.userId,
        subjectType: 'creator_contact',
        subjectId: id,
        fields,
        reasonCode: body.reasonCode,
        sessionId: actor.sessionId ?? null,
        ip: ip ?? null,
        expiresAt,
      },
    });
    await this.audit.record({
      actorId: actor.userId,
      action: 'creator.contact.reveal',
      entityType: 'creator',
      entityId: id,
      after: { reasonCode: body.reasonCode, fields, note: body.note, expiresAt: expiresAt.toISOString() },
      reasonCode: body.reasonCode,
      sessionId: actor.sessionId,
      ip,
    });

    return { creatorId: id, email, whatsapp: whatsapp ?? phone ?? undefined, phone: phone ?? undefined, expiresAt: expiresAt.toISOString() };
  }

  private async activeReveal(creatorId: string, actorId: string): Promise<RevealedContact | null> {
    const log = await this.prisma.piiAccessLog.findFirst({
      where: { actorId, subjectType: 'creator_contact', subjectId: creatorId, expiresAt: { gt: new Date() } },
      orderBy: { expiresAt: 'desc' },
      select: { expiresAt: true },
    });
    if (!log?.expiresAt) return null;
    const contact = await this.prisma.creatorContact.findUnique({ where: { creatorId } });
    if (!contact) return null;
    const [email, phone, whatsapp] = await Promise.all([
      this.crypto.decrypt(contact.emailEnc),
      contact.phoneEnc ? this.crypto.decrypt(contact.phoneEnc) : Promise.resolve(null),
      contact.whatsappEnc ? this.crypto.decrypt(contact.whatsappEnc) : Promise.resolve(null),
    ]);
    return { email, phone, whatsapp, expiresAt: log.expiresAt };
  }
}

function merge<T>(a?: T[], b?: T[]): T[] | undefined {
  if (!a && !b) return undefined;
  return [...new Set([...(a ?? []), ...(b ?? [])])];
}
