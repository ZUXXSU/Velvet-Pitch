import type { ConfigService } from '../../../config/config.service.js';
import { AwsKmsService } from './aws-kms.js';
import { AzureKeyVaultKmsService } from './azure-keyvault.kms.js';
import { GcpKmsService } from './gcp-kms.js';
import type { KmsService } from './kms.service.js';

export function createKmsService(config: ConfigService): KmsService {
  switch (config.get('CLOUD_PROVIDER')) {
    case 'aws':
      return new AwsKmsService(config);
    case 'azure':
      return new AzureKeyVaultKmsService(config);
    case 'gcp':
      return new GcpKmsService(config);
  }
}
