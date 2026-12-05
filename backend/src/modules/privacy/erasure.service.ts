import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { AuditService } from '../core/audit/audit.service.js';
import { FINANCE_RETENTION_YEARS } from './privacy.constants.js';

export interface ErasureResult {
  userId: string;
  legalHold: boolean;
  filesDeleted: number;
  alreadyErased: boolean;
}

@Injectable()
export class ErasureService {
  private readonly logger = new Logger(ErasureService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async eraseUser(userId: string, ctx: { actorId?: string; reason: string; dsrId?: string; policyKey?: string }): Promise<ErasureResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        kind: true,
        status: true,
        deletedAt: true,
        avatarKey: true,
        creator: {
          select: {
            id: true,
            avatarKey: true,
            coverKey: true,
            portfolio: { select: { coverKey: true } },
            kycDocuments: { select: { id: true, type: true, fileKey: true } },
          },
        },
      },
    });
    if (!user) throw new Error(`User ${userId} not found`);
    if (user.status === 'deleted' && user.deletedAt) return { userId, legalHold: false, filesDeleted: 0, alreadyErased: true };

    const creatorId = user.creator?.id;
    const [payouts, invoices] = creatorId
      ? await Promise.all([
          this.prisma.payout.count({ where: { creatorId } }),
          this.prisma.invoice.count({ where: { creatorId } }),
        ])
      : [0, 0];
    const legalHold = payouts + invoices > 0;

    const publicKeys = [user.avatarKey, user.creator?.avatarKey, user.creator?.coverKey, ...(user.creator?.portfolio ?? []).map((p) => p.coverKey)].filter(
      (k): k is string => !!k,
    );
    const privateKeys = (user.creator?.kycDocuments ?? []).map((d) => d.fileKey).filter((k): k is string => !!k);
    const uploads = await this.prisma.upload.findMany({ where: { userId }, select: { bucket: true, key: true } });

    let filesDeleted = 0;
    for (const key of new Set(publicKeys)) filesDeleted += (await this.safeDelete('public', key)) ? 1 : 0;
    for (const key of new Set(privateKeys)) filesDeleted += (await this.safeDelete('private', key)) ? 1 : 0;
    for (const u of uploads) {
      if (publicKeys.includes(u.key) || privateKeys.includes(u.key)) continue;
      filesDeleted += (await this.safeDelete(u.bucket === 'public' ? 'public' : 'private', u.key)) ? 1 : 0;
    }

    const now = new Date();
    const short = userId.replace(/-/g, '').slice(0, 12);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL velvet.allow_purge = 'on'");
      await tx.user.update({
        where: { id: userId },
        data: {
          status: 'deleted',
          deletedAt: now,
          name: 'Deleted user',
          email: null,
          phone: null,
          emailHash: null,
          phoneHash: null,
          googleSub: null,
          avatarUrl: null,
          avatarKey: null,
          passwordHash: null,
          dateOfBirth: null,
          mfaEnabled: false,
          mfaTotpSecretEnc: null,
        },
      });
      await tx.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now, revokeReason: 'erased' } });
      await tx.deviceToken.deleteMany({ where: { userId } });
      await tx.otpChallenge.deleteMany({ where: { userId } });
      await tx.passwordReset.deleteMany({ where: { userId } });
      await tx.webauthnCredential.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      await tx.userSetting.deleteMany({ where: { userId } });
      await tx.upload.updateMany({ where: { userId }, data: { status: 'deleted' } });
      await tx.brandMember.updateMany({ where: { userId, removedAt: null }, data: { removedAt: now } });
      await tx.guardianConsent.updateMany({
        where: { childUserId: userId },
        data: { guardianEmailEnc: null, guardianPhoneEnc: null, guardianName: 'Erased' },
      });
      await tx.erasureNotice.updateMany({ where: { userId, erasedAt: null, cancelledAt: null }, data: { erasedAt: now } });

      if (creatorId) {
        await tx.creatorContact.deleteMany({ where: { creatorId } });
        await tx.socialAccount.deleteMany({ where: { creatorId } });
        await tx.portfolioItem.deleteMany({ where: { creatorId } });
        await tx.creatorLanguage.deleteMany({ where: { creatorId } });
        await tx.creator.update({
          where: { id: creatorId },
          data: {
            name: 'Deleted creator',
            handle: `deleted_${short}`,
            bio: null,
            avatarUrl: null,
            avatarKey: null,
            coverUrl: null,
            coverKey: null,
            city: null,
            state: null,
            status: 'deleted',
            deletedAt: now,
            flags: [],
          },
        });
        await tx.application.updateMany({ where: { creatorId }, data: { note: null } });
        if (legalHold) {
          await tx.kycDocument.updateMany({
            where: { creatorId, type: { in: ['aadhaar', 'cancelled_cheque', 'bank_account'] } },
            data: { fileKey: null, vendorResult: Prisma.DbNull, nameOnDoc: null, numberEnc: null },
          });
          await tx.kycDocument.updateMany({ where: { creatorId, type: { in: ['pan', 'gst'] } }, data: { fileKey: null, vendorResult: Prisma.DbNull } });
          await tx.payoutAccount.updateMany({ where: { creatorId, deletedAt: null }, data: { deletedAt: now, isPrimary: false } });
          await tx.legalHold.create({
            data: {
              userId,
              entityType: 'invoices_payouts',
              reason: 'Companies Act s.128 / GST: finance records, PAN/GSTIN and payout accounts retained for 8 years',
              holdUntil: new Date(now.getTime() + FINANCE_RETENTION_YEARS * 365.25 * 86_400_000),
              dsrId: ctx.dsrId ?? null,
              createdById: ctx.actorId ?? null,
            },
          });
        } else {
          await tx.kycDocument.deleteMany({ where: { creatorId } });
          await tx.payoutAccount.deleteMany({ where: { creatorId } });
        }
      }

      await tx.retentionLog.create({
        data: {
          policyKey: ctx.policyKey ?? null,
          action: 'erase_user',
          userId,
          entityType: 'user',
          entityId: userId,
          count: 1,
          details: { reason: ctx.reason, dsrId: ctx.dsrId, legalHold, filesDeleted, kind: user.kind },
        },
      });
    });

    await this.audit.record({
      actorId: ctx.actorId ?? userId,
      action: 'privacy.erasure',
      entityType: 'user',
      entityId: userId,
      after: { reason: ctx.reason, dsrId: ctx.dsrId, policyKey: ctx.policyKey, legalHold, filesDeleted },
    });
    return { userId, legalHold, filesDeleted, alreadyErased: false };
  }

  private async safeDelete(bucket: 'public' | 'private', key: string): Promise<boolean> {
    try {
      await this.storage.deleteObject(bucket, key);
      return true;
    } catch (err) {
      this.logger.warn({ err, bucket, key }, 'Failed to delete object during erasure');
      return false;
    }
  }
}
