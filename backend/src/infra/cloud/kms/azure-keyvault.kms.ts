import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { DefaultAzureCredential, type TokenCredential } from '@azure/identity';
import { CryptographyClient } from '@azure/keyvault-keys';
import { ConfigService } from '../../../config/config.service.js';
import { KmsService, type DataKey } from './kms.service.js';

@Injectable()
export class AzureKeyVaultKmsService extends KmsService {
  readonly provider = 'azure' as const;
  private readonly credential: TokenCredential;
  private readonly keyUrl: string;
  private readonly clients = new Map<string, CryptographyClient>();

  constructor(config: ConfigService) {
    super();
    const keyId = config.kmsKeyId;
    if (/^https?:\/\//.test(keyId)) {
      this.keyUrl = keyId.replace(/\/$/, '');
    } else {
      const vault = config.get('AZURE_KEYVAULT_URL');
      if (!vault) throw new Error('AZURE_KEYVAULT_URL is required when KMS_KEY_ID is a key name');
      this.keyUrl = `${vault.replace(/\/$/, '')}/keys/${keyId}`;
    }
    this.credential = new DefaultAzureCredential(config.azureCredentialOptions);
  }

  private client(keyId: string): CryptographyClient {
    let c = this.clients.get(keyId);
    if (!c) {
      c = new CryptographyClient(keyId, this.credential);
      this.clients.set(keyId, c);
    }
    return c;
  }

  async generateDataKey(): Promise<DataKey> {
    const plaintext = randomBytes(32);
    const res = await this.client(this.keyUrl).wrapKey('RSA-OAEP-256', plaintext);
    return {
      plaintext,
      wrapped: Buffer.from(res.result).toString('base64'),
      keyId: res.keyID ?? this.keyUrl,
      provider: 'azure',
    };
  }

  async decryptDataKey(wrapped: string, keyId: string): Promise<Buffer> {
    const res = await this.client(keyId || this.keyUrl).unwrapKey('RSA-OAEP-256', Buffer.from(wrapped, 'base64'));
    return Buffer.from(res.result);
  }
}
