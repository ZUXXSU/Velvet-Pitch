import type { ConfigService } from '../../../config/config.service.js';
import { AzureBlobStorageService } from './azure-blob.storage.js';
import { GcsStorageService } from './gcs.storage.js';
import { S3StorageService } from './s3.storage.js';
import type { StorageService } from './storage.service.js';

export function createStorageService(config: ConfigService): StorageService {
  switch (config.get('CLOUD_PROVIDER')) {
    case 'aws':
      return new S3StorageService(config);
    case 'azure':
      return new AzureBlobStorageService(config);
    case 'gcp':
      return new GcsStorageService(config);
  }
}
