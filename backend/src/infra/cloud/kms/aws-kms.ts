import { Injectable } from '@nestjs/common';
import { DecryptCommand, GenerateDataKeyCommand, KMSClient } from '@aws-sdk/client-kms';
import { ConfigService } from '../../../config/config.service.js';
import { KmsService, type DataKey } from './kms.service.js';

@Injectable()
export class AwsKmsService extends KmsService {
  readonly provider = 'aws' as const;
  private readonly client: KMSClient;
  private readonly keyId: string;

  constructor(config: ConfigService) {
    super();
    const endpoint = config.awsEndpoint('kms');
    this.keyId = config.kmsKeyId;
    this.client = new KMSClient({ region: config.get('AWS_REGION'), ...(endpoint ? { endpoint } : {}) });
  }

  async generateDataKey(): Promise<DataKey> {
    const res = await this.client.send(
      new GenerateDataKeyCommand({ KeyId: this.keyId, KeySpec: 'AES_256', EncryptionContext: { app: 'velvet' } }),
    );
    if (!res.Plaintext || !res.CiphertextBlob) throw new Error('KMS GenerateDataKey returned no key material');
    return {
      plaintext: Buffer.from(res.Plaintext),
      wrapped: Buffer.from(res.CiphertextBlob).toString('base64'),
      keyId: res.KeyId ?? this.keyId,
      provider: 'aws',
    };
  }

  async decryptDataKey(wrapped: string, keyId: string): Promise<Buffer> {
    const res = await this.client.send(
      new DecryptCommand({
        CiphertextBlob: Buffer.from(wrapped, 'base64'),
        KeyId: keyId || this.keyId,
        EncryptionContext: { app: 'velvet' },
      }),
    );
    if (!res.Plaintext) throw new Error('KMS Decrypt returned no plaintext');
    return Buffer.from(res.Plaintext);
  }
}
