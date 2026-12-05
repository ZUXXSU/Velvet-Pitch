import { ClientSecretCredential } from '@azure/identity';
import { KeyClient } from '@azure/keyvault-keys';
import { BlobServiceClient } from '@azure/storage-blob';
import { env, errorCode, list, log, message, retry } from './util.ts';

async function seedContainers(): Promise<void> {
  const service = BlobServiceClient.fromConnectionString(env('AZURE_STORAGE_CONNECTION_STRING'));
  const origins = list('VELVET_WEB_ORIGINS', 'http://localhost:8080');
  for (const name of list('AZURE_CONTAINERS', 'media,kyc')) {
    await retry('azure', `container ${name}`, async () => {
      const res = await service.getContainerClient(name).createIfNotExists();
      log('azure', `container ${name} ${res.succeeded ? 'created' : 'exists'}`);
    });
  }
  try {
    await service.setProperties({
      cors: [
        {
          allowedOrigins: origins.join(','),
          allowedMethods: 'GET,PUT,HEAD,OPTIONS',
          allowedHeaders: '*',
          exposedHeaders: '*',
          maxAgeInSeconds: 3600,
        },
      ],
    });
    log('azure', 'blob cors set');
  } catch (err) {
    log('azure', `blob cors skipped: ${message(err)}`);
  }
}

async function seedKey(): Promise<void> {
  const credential = new ClientSecretCredential(
    env('AZURE_TENANT_ID'),
    env('AZURE_CLIENT_ID'),
    env('AZURE_CLIENT_SECRET'),
    { authorityHost: env('AZURE_AUTHORITY_HOST'), disableInstanceDiscovery: true },
  );
  const client = new KeyClient(env('AZURE_KEYVAULT_URL'), credential, { disableChallengeResourceVerification: true });
  const name = env('AZURE_KEY_NAME', 'velvet-kek');
  await retry('azure', `key ${name}`, async () => {
    try {
      const existing = await client.getKey(name);
      log('azure', `key ${name} exists ${existing.id ?? ''}`);
    } catch (err) {
      if (errorCode(err) !== 404) throw err;
      const created = await client.createRsaKey(name, {
        keySize: 2048,
        keyOps: ['wrapKey', 'unwrapKey', 'encrypt', 'decrypt'],
      });
      log('azure', `key ${name} created ${created.id ?? ''}`);
    }
  });
}

export async function seedAzure(): Promise<void> {
  await seedContainers();
  await seedKey();
}
