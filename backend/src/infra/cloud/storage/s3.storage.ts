import { Injectable } from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ConfigService } from '../../../config/config.service.js';
import {
  StorageService,
  type BucketKind,
  type ObjectHead,
  type PresignGetInput,
  type PresignPutInput,
  type PresignedUpload,
} from './storage.service.js';

@Injectable()
export class S3StorageService extends StorageService {
  private readonly client: S3Client;
  private readonly endpoint: string | undefined;
  private readonly region: string;
  private readonly forcePathStyle: boolean;
  private readonly defaultTtl: number;
  private readonly buckets: Record<BucketKind, string>;
  private readonly cdnUrl: string | undefined;

  constructor(config: ConfigService) {
    super();
    this.endpoint = config.awsEndpoint('s3')?.replace(/\/$/, '');
    this.region = config.get('AWS_REGION');
    this.forcePathStyle = config.get('S3_FORCE_PATH_STYLE');
    this.defaultTtl = config.get('STORAGE_SIGNED_URL_TTL');
    this.buckets = { public: config.get('STORAGE_BUCKET_PUBLIC'), private: config.get('STORAGE_BUCKET_PRIVATE') };
    this.cdnUrl = config.get('CDN_URL')?.replace(/\/$/, '');
    this.client = new S3Client({
      region: this.region,
      ...(this.endpoint ? { endpoint: this.endpoint } : {}),
      forcePathStyle: this.forcePathStyle,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  private bucketName(bucket: BucketKind): string {
    return this.buckets[bucket];
  }

  async presignPut(input: PresignPutInput): Promise<PresignedUpload> {
    const ttl = input.ttlSec ?? this.defaultTtl;
    const cmd = new PutObjectCommand({
      Bucket: this.bucketName(input.bucket),
      Key: input.key,
      ContentType: input.contentType,
      ...(input.sizeBytes !== undefined ? { ContentLength: input.sizeBytes } : {}),
    });
    const uploadUrl = await getSignedUrl(this.client, cmd, {
      expiresIn: ttl,
      signableHeaders: new Set(['content-type', ...(input.sizeBytes !== undefined ? ['content-length'] : [])]),
    });
    return {
      uploadUrl,
      method: 'PUT',
      headers: { 'Content-Type': input.contentType },
      key: input.key,
      expiresAt: new Date(Date.now() + ttl * 1000),
    };
  }

  async presignGet(input: PresignGetInput): Promise<string> {
    const cmd = new GetObjectCommand({
      Bucket: this.bucketName(input.bucket),
      Key: input.key,
      ...(input.downloadName
        ? { ResponseContentDisposition: `attachment; filename="${input.downloadName.replace(/["\\\r\n]/g, '_')}"` }
        : {}),
    });
    return getSignedUrl(this.client, cmd, { expiresIn: input.ttlSec ?? this.defaultTtl });
  }

  async putObject(bucket: BucketKind, key: string, body: Buffer | Uint8Array | string, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucketName(bucket), Key: key, Body: body, ContentType: contentType }),
    );
  }

  async getObject(bucket: BucketKind, key: string): Promise<Buffer> {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucketName(bucket), Key: key }));
    if (!res.Body) throw new Error(`Empty object body for ${key}`);
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async deleteObject(bucket: BucketKind, key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucketName(bucket), Key: key }));
  }

  async headObject(bucket: BucketKind, key: string): Promise<ObjectHead | null> {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucketName(bucket), Key: key }));
      return {
        size: Number(res.ContentLength ?? 0),
        contentType: res.ContentType,
        etag: res.ETag,
        lastModified: res.LastModified,
      };
    } catch (err) {
      if (
        err instanceof S3ServiceException &&
        (err.name === 'NotFound' || err.name === 'NoSuchKey' || err.$metadata.httpStatusCode === 404)
      ) {
        return null;
      }
      throw err;
    }
  }

  publicUrl(key: string): string {
    const bucket = this.buckets.public;
    if (this.cdnUrl) return `${this.cdnUrl}/${key}`;
    if (this.endpoint) {
      if (this.forcePathStyle) return `${this.endpoint}/${bucket}/${key}`;
      const u = new URL(this.endpoint);
      return `${u.protocol}//${bucket}.${u.host}/${key}`;
    }
    return `https://${bucket}.s3.${this.region}.amazonaws.com/${key}`;
  }
}
