import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { PlainCreatorContact } from '../../infra/prisma/encryption.extension.js';
import { AuditService } from '../../modules/core/audit/audit.service.js';
import { AppError } from '../errors.js';
import type { AuthUser } from '../types/auth-user.js';

export const PII_REASON_CODES = ['support_request', 'execution', 'payout_issue', 'legal', 'fraud_investigation', 'dsr', 'self'] as const;
export type PiiReasonCode = (typeof PII_REASON_CODES)[number];

export interface PiiAccessInput {
  actor: AuthUser;
  subjectType: 'creator' | 'user' | 'kyc_document' | 'payout_account' | 'export';
  subjectId: string;
  fields: string[];
  reasonCode: PiiReasonCode | string;
  note?: string;
  orgId?: string | null;
}

@Injectable()
export class PiiAccessLogger {
  constructor(
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  async log(input: PiiAccessInput): Promise<void> {
    await this.audit.record({
      actorId: input.actor.userId,
      action: `pii.${input.subjectType}.view`,
      entityType: input.subjectType,
      entityId: input.subjectId,
      reasonCode: input.reasonCode,
      orgId: input.orgId ?? null,
      data: { fields: input.fields, note: input.note ?? null },
    });
  }

  async revealCreatorContact(actor: AuthUser, creatorId: string, reasonCode: string, note?: string): Promise<PlainCreatorContact> {
    if (actor.kind === 'brand_member') throw AppError.forbidden('Creator contact is never available to brands');
    const isSelf = actor.kind === 'creator' && actor.creatorId === creatorId;
    if (!isSelf && !actor.permissions.includes('creator.read_contact')) throw AppError.forbidden('Missing permission creator.read_contact');
    const contact = await this.prisma.creatorContact.findPlain(creatorId);
    if (!contact) throw AppError.notFound('Creator contact');
    if (!isSelf) {
      await this.log({
        actor,
        subjectType: 'creator',
        subjectId: creatorId,
        fields: ['email', 'phone', 'whatsapp'],
        reasonCode,
        note,
      });
    }
    return contact;
  }

  async accessHistory(subjectType: PiiAccessInput['subjectType'], subjectId: string, take = 50) {
    return this.prisma.auditLog.findMany({
      where: { entityType: subjectType, entityId: subjectId, action: { startsWith: 'pii.' } },
      orderBy: { ts: 'desc' },
      take,
      select: { ts: true, action: true, actorType: true, actorRole: true, reasonCode: true },
    });
  }
}
