export type BucketKind = 'public' | 'private';

export interface PresignPutInput {
  bucket: BucketKind;
  key: string;
  contentType: string;
  maxBytes: number;
  sizeBytes?: number;
  ttlSec?: number;
}

export interface PresignedUpload {
  uploadUrl: string;
  method: 'PUT' | 'POST';
  headers: Record<string, string>;
  key: string;
  expiresAt: Date;
}

export interface PresignGetInput {
  bucket: BucketKind;
  key: string;
  ttlSec?: number;
  downloadName?: string;
}

export interface ObjectHead {
  size: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
}

export abstract class StorageService {
  abstract presignPut(input: PresignPutInput): Promise<PresignedUpload>;
  abstract presignGet(input: PresignGetInput): Promise<string>;
  abstract putObject(bucket: BucketKind, key: string, body: Buffer | Uint8Array | string, contentType: string): Promise<void>;
  abstract getObject(bucket: BucketKind, key: string): Promise<Buffer>;
  abstract deleteObject(bucket: BucketKind, key: string): Promise<void>;
  abstract headObject(bucket: BucketKind, key: string): Promise<ObjectHead | null>;
  abstract publicUrl(key: string): string;
}
