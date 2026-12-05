import { Injectable } from '@nestjs/common';
import { Storage, type StorageOptions } from '@google-cloud/storage';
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
export class GcsStorageService extends StorageService {
  private readonly storage: Storage;
  private readonly defaultTtl: number;
  private readonly buckets: Record<BucketKind, string>;
  private readonly cdnUrl: string | undefined;
  private readonly apiEndpoint: string | undefined;

  constructor(config: ConfigService) {
    super();
    this.defaultTtl = config.get('STORAGE_SIGNED_URL_TTL');
    this.buckets = { public: config.get('STORAGE_BUCKET_PUBLIC'), private: config.get('STORAGE_BUCKET_PRIVATE') };
    this.cdnUrl = config.get('CDN_URL')?.replace(/\/$/, '');
    const emulator = config.get('STORAGE_EMULATOR_HOST');
    this.apiEndpoint = emulator ? (/^https?:\/\//.test(emulator) ? emulator : `http://${emulator}`).replace(/\/$/, '') : undefined;
    this.signerEmail = config.get('GCP_SIGNER_SA_EMAIL');
    const opts: StorageOptions = {
      projectId: config.get('GCP_PROJECT_ID'),
      ...(this.apiEndpoint ? { apiEndpoint: this.apiEndpoint } : {}),
    };
    this.storage = new Storage(opts);
  }

  private readonly signerEmail: string | undefined;

  private file(bucket: BucketKind, key: string) {
    return this.storage.bucket(this.buckets[bucket]).file(key);
  }

  async presignPut(input: PresignPutInput): Promise<PresignedUpload> {
    const ttl = input.ttlSec ?? this.defaultTtl;
    const expires = Date.now() + ttl * 1000;
    const range = `0,${input.maxBytes}`;
    const [uploadUrl] = await this.file(input.bucket, input.key).getSignedUrl({
      version: 'v4',
      action: 'write',
      expires,
      contentType: input.contentType,
      extensionHeaders: { 'x-goog-content-length-range': range },
      ...(this.apiEndpoint ? { cname: `${this.apiEndpoint}/${this.buckets[input.bucket]}` } : {}),
    });
    return {
      uploadUrl,
      method: 'PUT',
      headers: { 'Content-Type': input.contentType, 'x-goog-content-length-range': range },
      key: input.key,
      expiresAt: new Date(expires),
    };
  }

  async presignGet(input: PresignGetInput): Promise<string> {
    const [url] = await this.file(input.bucket, input.key).getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + (input.ttlSec ?? this.defaultTtl) * 1000,
      ...(input.downloadName
        ? { responseDisposition: `attachment; filename="${input.downloadName.replace(/["\\\r\n]/g, '_')}"` }
        : {}),
      ...(this.apiEndpoint ? { cname: `${this.apiEndpoint}/${this.buckets[input.bucket]}` } : {}),
    });
    return url;
  }

  async putObject(bucket: BucketKind, key: string, body: Buffer | Uint8Array | string, contentType: string): Promise<void> {
    const data = typeof body === 'string' ? Buffer.from(body, 'utf8') : Buffer.from(body);
    await this.file(bucket, key).save(data, { contentType, resumable: false });
  }

  async getObject(bucket: BucketKind, key: string): Promise<Buffer> {
    const [buf] = await this.file(bucket, key).download();
    return buf;
  }

  async deleteObject(bucket: BucketKind, key: string): Promise<void> {
    await this.file(bucket, key).delete({ ignoreNotFound: true });
  }

  async headObject(bucket: BucketKind, key: string): Promise<ObjectHead | null> {
    try {
      const [meta] = await this.file(bucket, key).getMetadata();
      return {
        size: Number(meta.size ?? 0),
        contentType: meta.contentType,
        etag: meta.etag,
        lastModified: meta.updated ? new Date(meta.updated) : undefined,
      };
    } catch (err) {
      if ((err as { code?: number }).code === 404) return null;
      throw err;
    }
  }

  publicUrl(key: string): string {
    const bucket = this.buckets.public;
    if (this.cdnUrl) return `${this.cdnUrl}/${key}`;
    if (this.apiEndpoint) return `${this.apiEndpoint}/${bucket}/${key}`;
    return `https://storage.googleapis.com/${bucket}/${key}`;
  }

  get signer(): string | undefined {
    return this.signerEmail;
  }
}
