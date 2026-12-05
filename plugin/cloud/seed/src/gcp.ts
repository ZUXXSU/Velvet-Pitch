import { KeyManagementServiceClient } from '@google-cloud/kms';
import { Storage } from '@google-cloud/storage';
import { grpc } from 'google-gax';
import { env, errorCode, list, log, message, retry } from './util.ts';

async function seedBuckets(projectId: string): Promise<void> {
  const storage = new Storage({ projectId, apiEndpoint: env('GCP_STORAGE_ENDPOINT', 'http://floci-gcp:4588') });
  const location = env('GCP_BUCKET_LOCATION', 'ASIA-SOUTH1');
  const origins = list('VELVET_WEB_ORIGINS', 'http://localhost:8080');
  for (const name of list('GCP_BUCKETS', 'velvet-media,velvet-kyc')) {
    await retry('gcp', `bucket ${name}`, async () => {
      const bucket = storage.bucket(name);
      const [exists] = await bucket.exists();
      if (exists) {
        log('gcp', `bucket ${name} exists`);
      } else {
        await storage.createBucket(name, { location, iamConfiguration: { uniformBucketLevelAccess: { enabled: true } } });
        log('gcp', `bucket ${name} created`);
      }
      try {
        await bucket.setCorsConfiguration([
          {
            origin: origins,
            method: ['GET', 'PUT', 'HEAD', 'OPTIONS'],
            responseHeader: ['Content-Type', 'Content-MD5', 'x-goog-resumable', 'ETag'],
            maxAgeSeconds: 3600,
          },
        ]);
      } catch (err) {
        log('gcp', `bucket ${name} cors skipped: ${message(err)}`);
      }
    });
  }
}

function kmsClient(projectId: string): KeyManagementServiceClient {
  const u = new URL(env('GCP_KMS_ENDPOINT', 'http://floci-gcp:4588'));
  const secure = u.protocol === 'https:';
  return new KeyManagementServiceClient({
    projectId,
    apiEndpoint: u.hostname,
    port: u.port ? Number(u.port) : secure ? 443 : 80,
    ...(secure ? {} : { sslCreds: grpc.credentials.createInsecure() }),
  });
}

async function seedKms(projectId: string): Promise<void> {
  const client = kmsClient(projectId);
  const location = env('GCP_KMS_LOCATION', 'asia-south1');
  const ringId = env('GCP_KMS_KEY_RING', 'velvet');
  const keyId = env('GCP_KMS_KEY', 'kyc-kek');
  const parent = client.locationPath(projectId, location);
  const ringName = client.keyRingPath(projectId, location, ringId);
  const keyName = client.cryptoKeyPath(projectId, location, ringId, keyId);

  await retry('gcp', `key ring ${ringId}`, async () => {
    try {
      await client.getKeyRing({ name: ringName });
      log('gcp', `key ring ${ringName} exists`);
    } catch (err) {
      if (errorCode(err) !== 5) throw err;
      await client.createKeyRing({ parent, keyRingId: ringId, keyRing: {} });
      log('gcp', `key ring ${ringName} created`);
    }
  });

  await retry('gcp', `crypto key ${keyId}`, async () => {
    try {
      await client.getCryptoKey({ name: keyName });
      log('gcp', `crypto key ${keyName} exists`);
    } catch (err) {
      if (errorCode(err) !== 5) throw err;
      await client.createCryptoKey({
        parent: ringName,
        cryptoKeyId: keyId,
        cryptoKey: {
          purpose: 'ENCRYPT_DECRYPT',
          versionTemplate: { algorithm: 'GOOGLE_SYMMETRIC_ENCRYPTION' },
        },
      });
      log('gcp', `crypto key ${keyName} created`);
    }
  });

  await client.close();
}

export async function seedGcp(): Promise<void> {
  const projectId = env('GCP_PROJECT_ID', 'velvet-local');
  await seedBuckets(projectId);
  await seedKms(projectId);
}
