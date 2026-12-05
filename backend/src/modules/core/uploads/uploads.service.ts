import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { UPLOAD_RULES, type PresignBody, type PresignResponse, type UploadPurpose } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { StorageService, type BucketKind } from '../../../infra/cloud/storage/storage.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};

const PURPOSE_KINDS: Record<UploadPurpose, readonly AuthUser['kind'][]> = {
  avatar: ['creator', 'brand_member', 'admin'],
  brand_logo: ['brand_member', 'admin'],
  campaign_cover: ['brand_member', 'admin'],
  portfolio_cover: ['creator', 'admin'],
  kyc_document: ['creator'],
  content_proof: ['creator', 'admin'],
  post_media: ['creator', 'brand_member'],
  story: ['creator', 'brand_member'],
  message_attachment: ['creator', 'brand_member'],
  brand_document: ['brand_member'],
};

const PRESIGN_TTL_SEC = 600;

export interface ConsumedUpload {
  key: string;
  bucket: BucketKind;
  contentType: string;
  sizeBytes: number;
  url: string | null;
}

@Injectable()
export class UploadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async presign(user: AuthUser, body: PresignBody): Promise<PresignResponse> {
    const rule = UPLOAD_RULES[body.purpose];
    if (!PURPOSE_KINDS[body.purpose].includes(user.kind)) {
      throw AppError.forbidden(`Uploads for ${body.purpose} are not allowed for your account`);
    }
    const contentType = body.contentType.toLowerCase().split(';')[0]!.trim();
    if (!rule.mimeTypes.includes(contentType)) {
      throw new AppError('UPLOAD_INVALID', `Unsupported file type for ${body.purpose}`, 400, { allowed: rule.mimeTypes });
    }
    if (body.sizeBytes > rule.maxBytes) {
      throw new AppError('UPLOAD_INVALID', `File too large (max ${Math.floor(rule.maxBytes / 1024 / 1024)} MB)`, 400, { maxBytes: rule.maxBytes });
    }
    const recent = await this.prisma.upload.count({
      where: { userId: user.userId, createdAt: { gte: new Date(Date.now() - 3600_000) } },
    });
    if (recent >= 200) throw new AppError('RATE_LIMITED', 'Too many uploads, try again later', 429);
    const bucket: BucketKind = rule.private ? 'private' : 'public';
    const key = `${body.purpose}/${user.userId}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${EXT[contentType] ?? 'bin'}`;
    const signed = await this.storage.presignPut({
      bucket,
      key,
      contentType,
      maxBytes: rule.maxBytes,
      sizeBytes: body.sizeBytes,
      ttlSec: PRESIGN_TTL_SEC,
    });
    await this.prisma.upload.create({
      data: {
        userId: user.userId,
        purpose: body.purpose,
        bucket,
        key,
        contentType,
        sizeBytes: body.sizeBytes,
        status: 'pending',
        expiresAt: signed.expiresAt,
      },
    });
    return {
      uploadUrl: signed.uploadUrl,
      method: signed.method,
      headers: signed.headers,
      key,
      expiresAt: signed.expiresAt.toISOString(),
    };
  }

  async consume(
    userId: string,
    key: string,
    purpose: UploadPurpose | readonly UploadPurpose[],
    entity?: { type: string; id: string },
  ): Promise<ConsumedUpload> {
    const purposes = Array.isArray(purpose) ? purpose : [purpose];
    const upload = await this.prisma.upload.findUnique({ where: { key } });
    if (!upload || upload.userId !== userId || !purposes.includes(upload.purpose)) {
      throw new AppError('UPLOAD_INVALID', 'Unknown upload key', 400);
    }
    if (upload.status === 'rejected' || upload.status === 'deleted') throw new AppError('UPLOAD_INVALID', 'Upload is no longer available', 400);
    const bucket = upload.bucket as BucketKind;
    if (upload.status === 'pending') {
      const head = await this.storage.headObject(bucket, key);
      if (!head) throw new AppError('UPLOAD_INVALID', 'File has not been uploaded yet', 400);
      const rule = UPLOAD_RULES[upload.purpose];
      const headType = head.contentType?.split(';')[0]?.trim().toLowerCase();
      if (head.size > rule.maxBytes || (headType && headType !== upload.contentType)) {
        await this.storage.deleteObject(bucket, key).catch(() => undefined);
        await this.prisma.upload.update({ where: { id: upload.id }, data: { status: 'rejected' } });
        throw new AppError('UPLOAD_INVALID', 'Uploaded file does not match the declared type or size', 400);
      }
      await this.prisma.upload.update({
        where: { id: upload.id },
        data: { status: 'attached', sizeBytes: head.size, attachedAt: new Date(), entityType: entity?.type, entityId: entity?.id },
      });
    } else if (entity && (upload.entityType !== entity.type || upload.entityId !== entity.id)) {
      await this.prisma.upload.update({ where: { id: upload.id }, data: { entityType: entity.type, entityId: entity.id } });
    }
    return {
      key,
      bucket,
      contentType: upload.contentType,
      sizeBytes: upload.sizeBytes,
      url: bucket === 'public' ? this.storage.publicUrl(key) : null,
    };
  }

  async purgeAbandoned(olderThanHours = 24): Promise<number> {
    const stale = await this.prisma.upload.findMany({
      where: { status: 'pending', createdAt: { lt: new Date(Date.now() - olderThanHours * 3600_000) } },
      take: 500,
    });
    for (const u of stale) {
      await this.storage.deleteObject(u.bucket as BucketKind, u.key).catch(() => undefined);
      await this.prisma.upload.update({ where: { id: u.id }, data: { status: 'deleted' } });
    }
    return stale.length;
  }
}
