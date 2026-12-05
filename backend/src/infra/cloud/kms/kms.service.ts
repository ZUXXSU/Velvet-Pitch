export type KmsProviderName = 'aws' | 'azure' | 'gcp' | 'local';

export interface DataKey {
  plaintext: Buffer;
  wrapped: string;
  keyId: string;
  provider: KmsProviderName;
}

export abstract class KmsService {
  abstract readonly provider: KmsProviderName;
  abstract generateDataKey(): Promise<DataKey>;
  abstract decryptDataKey(wrapped: string, keyId: string): Promise<Buffer>;
}
