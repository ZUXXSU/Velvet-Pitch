import { constants, publicEncrypt } from 'node:crypto';

export function cashfreeSignature(clientId: string, publicKeyPem: string | undefined, now = Date.now()): string | undefined {
  if (!publicKeyPem) return undefined;
  const pem = publicKeyPem.includes('\\n') ? publicKeyPem.replace(/\\n/g, '\n') : publicKeyPem;
  const payload = Buffer.from(`${clientId}.${Math.floor(now / 1000)}`, 'utf8');
  return publicEncrypt({ key: pem, padding: constants.RSA_PKCS1_OAEP_PADDING }, payload).toString('base64');
}
