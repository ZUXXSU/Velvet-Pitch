import { Injectable } from '@nestjs/common';
import type { UploadPurpose } from '@velvet/shared';
import { PrismaService, type PrismaTx } from '../../infra/prisma/prisma.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { AppError } from '../../common/errors.js';

export interface AttachedMedia {
  key: string;
  url: string;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async attachPublic(
    userId: string,
    key: string,
    purpose: UploadPurpose,
    entityType: string,
    entityId: string,
    tx?: PrismaTx,
  ): Promise<AttachedMedia> {
    const db = tx ?? this.prisma;
    const upload = await db.upload.findUnique({ where: { key } });
    if (!upload || upload.userId !== userId || upload.purpose !== purpose) {
      throw new AppError('INVALID_UPLOAD', 'Upload key is invalid for this purpose', 422, { purpose });
    }
    if (upload.status === 'rejected' || upload.status === 'deleted') {
      throw new AppError('INVALID_UPLOAD', 'Upload is no longer available', 422);
    }
    if (upload.status === 'attached' && (upload.entityType !== entityType || upload.entityId !== entityId)) {
      throw new AppError('INVALID_UPLOAD', 'Upload is already attached to another record', 409);
    }
    if (upload.bucket !== 'public') {
      throw new AppError('INVALID_UPLOAD', 'Upload must be a public asset', 422);
    }
    if (upload.status === 'pending') {
      if (upload.expiresAt.getTime() < Date.now() - 24 * 3600 * 1000) {
        throw new AppError('INVALID_UPLOAD', 'Upload has expired', 422);
      }
      const head = await this.storage.headObject('public', key);
      if (!head) throw new AppError('UPLOAD_NOT_FOUND', 'File was not uploaded yet', 422);
      if (head.size !== undefined && head.size > upload.sizeBytes) {
        throw new AppError('INVALID_UPLOAD', 'Uploaded file exceeds the declared size', 422);
      }
    }
    await db.upload.update({
      where: { id: upload.id },
      data: { status: 'attached', entityType, entityId, attachedAt: new Date() },
    });
    return { key, url: this.storage.publicUrl(key) };
  }

  async release(key: string | null | undefined, tx?: PrismaTx): Promise<void> {
    if (!key) return;
    const db = tx ?? this.prisma;
    await db.upload.updateMany({ where: { key, status: 'attached' }, data: { status: 'deleted' } });
  }
}
