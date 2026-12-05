import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { KeyManagementServiceClient } from '@google-cloud/kms';
import { credentials as grpcCredentials } from '@grpc/grpc-js';
import { ConfigService } from '../../../config/config.service.js';
import { KmsService, type DataKey } from './kms.service.js';

@Injectable()
export class GcpKmsService extends KmsService {
  readonly provider = 'gcp' as const;
  private readonly client: KeyManagementServiceClient;
  private readonly keyName: string;

  constructor(config: ConfigService) {
    super();
    this.keyName = config.kmsKeyId.replace(/\/cryptoKeyVersions\/[^/]+$/, '');
    const endpoint = config.get('GCP_KMS_ENDPOINT');
    let opts: ConstructorParameters<typeof KeyManagementServiceClient>[0] = { projectId: config.get('GCP_PROJECT_ID') };
    if (endpoint) {
      const u = new URL(/^https?:\/\//.test(endpoint) ? endpoint : `https://${endpoint}`);
      opts = {
        ...opts,
        apiEndpoint: u.hostname,
        servicePath: u.hostname,
        port: u.port ? Number(u.port) : u.protocol === 'http:' ? 80 : 443,
        ...(u.protocol === 'http:' ? { sslCreds: grpcCredentials.createInsecure() } : {}),
      };
    }
    this.client = new KeyManagementServiceClient(opts);
  }

  async generateDataKey(): Promise<DataKey> {
    const plaintext = randomBytes(32);
    const [res] = await this.client.encrypt({ name: this.keyName, plaintext });
    if (!res.ciphertext) throw new Error('Cloud KMS encrypt returned no ciphertext');
    const ct = typeof res.ciphertext === 'string' ? Buffer.from(res.ciphertext, 'base64') : Buffer.from(res.ciphertext);
    return { plaintext, wrapped: ct.toString('base64'), keyId: res.name ?? this.keyName, provider: 'gcp' };
  }

  async decryptDataKey(wrapped: string, _keyId: string): Promise<Buffer> {
    const [res] = await this.client.decrypt({ name: this.keyName, ciphertext: Buffer.from(wrapped, 'base64') });
    if (!res.plaintext) throw new Error('Cloud KMS decrypt returned no plaintext');
    return typeof res.plaintext === 'string' ? Buffer.from(res.plaintext, 'base64') : Buffer.from(res.plaintext);
  }
}
