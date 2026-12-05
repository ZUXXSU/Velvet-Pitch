import { Injectable } from '@nestjs/common';
import { DefaultAzureCredential } from '@azure/identity';
import {
  BlobSASPermissions,
  BlobServiceClient,
  SASProtocol,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  type UserDelegationKey,
} from '@azure/storage-blob';
import { ConfigService } from '../../../config/config.service.js';
import {
  StorageService,
  type BucketKind,
  type ObjectHead,
  type PresignGetInput,
  type PresignPutInput,
  type PresignedUpload,
} from './storage.service.js';

const DELEGATION_KEY_LIFETIME_MS = 60 * 60 * 1000;
const DELEGATION_KEY_REFRESH_MARGIN_MS = 10 * 60 * 1000;

function parseConnectionString(cs: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of cs.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

@Injectable()
export class AzureBlobStorageService extends StorageService {
  private readonly service: BlobServiceClient;
  private readonly sharedKey: StorageSharedKeyCredential | null;
  private readonly accountName: string;
  private readonly defaultTtl: number;
  private readonly containers: Record<BucketKind, string>;
  private readonly cdnUrl: string | undefined;
  private delegation: { key: UserDelegationKey; expiresAt: number } | null = null;
  private pendingDelegation: Promise<UserDelegationKey> | null = null;

  constructor(config: ConfigService) {
    super();
    this.defaultTtl = config.get('STORAGE_SIGNED_URL_TTL');
    this.containers = { public: config.get('STORAGE_BUCKET_PUBLIC'), private: config.get('STORAGE_BUCKET_PRIVATE') };
    this.cdnUrl = config.get('CDN_URL')?.replace(/\/$/, '');
    const cs = config.get('AZURE_STORAGE_CONNECTION_STRING');
    if (cs) {
      const parts = parseConnectionString(cs);
      const name = parts['AccountName'];
      const key = parts['AccountKey'];
      if (!name || !key) throw new Error('AZURE_STORAGE_CONNECTION_STRING must include AccountName and AccountKey');
      this.accountName = name;
      this.sharedKey = new StorageSharedKeyCredential(name, key);
      this.service = BlobServiceClient.fromConnectionString(cs);
    } else {
      const account = config.get('AZURE_STORAGE_ACCOUNT');
      if (!account) throw new Error('AZURE_STORAGE_ACCOUNT is required for the Azure storage adapter');
      this.accountName = account;
      this.sharedKey = null;
      const credential = new DefaultAzureCredential(config.azureCredentialOptions);
      this.service = new BlobServiceClient(`https://${account}.blob.core.windows.net`, credential);
    }
  }

  private blob(bucket: BucketKind, key: string) {
    return this.service.getContainerClient(this.containers[bucket]).getBlockBlobClient(key);
  }

  private async delegationKey(): Promise<UserDelegationKey> {
    const now = Date.now();
    if (this.delegation && this.delegation.expiresAt - DELEGATION_KEY_REFRESH_MARGIN_MS > now) return this.delegation.key;
    if (!this.pendingDelegation) {
      this.pendingDelegation = (async () => {
        const startsOn = new Date(now - 5 * 60 * 1000);
        const expiresOn = new Date(now + DELEGATION_KEY_LIFETIME_MS);
        const key = await this.service.getUserDelegationKey(startsOn, expiresOn);
        this.delegation = { key, expiresAt: expiresOn.getTime() };
        return key;
      })().finally(() => {
        this.pendingDelegation = null;
      });
    }
    return this.pendingDelegation;
  }

  private async sasUrl(
    bucket: BucketKind,
    key: string,
    permissions: string,
    ttlSec: number,
    extra: { contentType?: string; contentDisposition?: string } = {},
  ): Promise<{ url: string; expiresOn: Date }> {
    const startsOn = new Date(Date.now() - 2 * 60 * 1000);
    const expiresOn = new Date(Date.now() + ttlSec * 1000);
    const values = {
      containerName: this.containers[bucket],
      blobName: key,
      permissions: BlobSASPermissions.parse(permissions),
      startsOn,
      expiresOn,
      protocol: this.sharedKey ? SASProtocol.HttpsAndHttp : SASProtocol.Https,
      ...(extra.contentType ? { contentType: extra.contentType } : {}),
      ...(extra.contentDisposition ? { contentDisposition: extra.contentDisposition } : {}),
    };
    const sas = this.sharedKey
      ? generateBlobSASQueryParameters(values, this.sharedKey).toString()
      : generateBlobSASQueryParameters(values, await this.delegationKey(), this.accountName).toString();
    return { url: `${this.blob(bucket, key).url}?${sas}`, expiresOn };
  }

  async presignPut(input: PresignPutInput): Promise<PresignedUpload> {
    const ttl = input.ttlSec ?? this.defaultTtl;
    const { url, expiresOn } = await this.sasUrl(input.bucket, input.key, 'cw', ttl);
    return {
      uploadUrl: url,
      method: 'PUT',
      headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': input.contentType },
      key: input.key,
      expiresAt: expiresOn,
    };
  }

  async presignGet(input: PresignGetInput): Promise<string> {
    const { url } = await this.sasUrl(input.bucket, input.key, 'r', input.ttlSec ?? this.defaultTtl, {
      ...(input.downloadName
        ? { contentDisposition: `attachment; filename="${input.downloadName.replace(/["\\\r\n]/g, '_')}"` }
        : {}),
    });
    return url;
  }

  async putObject(bucket: BucketKind, key: string, body: Buffer | Uint8Array | string, contentType: string): Promise<void> {
    const data = typeof body === 'string' ? Buffer.from(body, 'utf8') : Buffer.from(body);
    await this.blob(bucket, key).uploadData(data, { blobHTTPHeaders: { blobContentType: contentType } });
  }

  async getObject(bucket: BucketKind, key: string): Promise<Buffer> {
    return this.blob(bucket, key).downloadToBuffer();
  }

  async deleteObject(bucket: BucketKind, key: string): Promise<void> {
    await this.blob(bucket, key).deleteIfExists({ deleteSnapshots: 'include' });
  }

  async headObject(bucket: BucketKind, key: string): Promise<ObjectHead | null> {
    try {
      const p = await this.blob(bucket, key).getProperties();
      return { size: Number(p.contentLength ?? 0), contentType: p.contentType, etag: p.etag, lastModified: p.lastModified };
    } catch (err) {
      if ((err as { statusCode?: number }).statusCode === 404) return null;
      throw err;
    }
  }

  publicUrl(key: string): string {
    if (this.cdnUrl) return `${this.cdnUrl}/${key}`;
    return this.blob('public', key).url;
  }
}
