import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('./gcp-dummy-sa.json', import.meta.url));
if (existsSync(out) && !process.argv.includes('--force')) {
  console.log(`exists: ${out}`);
  process.exit(0);
}
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const g = 'http://social-google.plugin.local';
const sa = {
  type: 'service_account',
  project_id: 'velvet-local',
  private_key_id: randomBytes(20).toString('hex'),
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  client_email: 'velvet-signer@velvet-local.iam.gserviceaccount.com',
  client_id: '100000000000000000001',
  auth_uri: `${g}/o/oauth2/auth`,
  token_uri: `${g}/token`,
  auth_provider_x509_cert_url: `${g}/oauth2/v1/certs`,
  client_x509_cert_url: `${g}/robot/v1/metadata/x509/velvet-signer%40velvet-local.iam.gserviceaccount.com`,
  universe_domain: 'googleapis.com',
};
writeFileSync(out, JSON.stringify(sa, null, 2) + '\n');
console.log(`wrote ${out}`);
