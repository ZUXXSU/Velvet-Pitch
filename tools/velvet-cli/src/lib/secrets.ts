import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import pc from 'picocolors';
import type { CloudAdapter, Ctx } from './clouds/types.js';
import { askPassword, askText, isAssumeYes, log } from './ui.js';

export const OPERATOR_SECRET_KEYS = [
  'JWT_PRIVATE_KEY',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'RAZORPAYX_KEY_ID',
  'RAZORPAYX_KEY_SECRET',
  'RAZORPAYX_WEBHOOK_SECRET',
  'CASHFREE_APP_ID',
  'CASHFREE_SECRET_KEY',
  'CASHFREE_WEBHOOK_SECRET',
  'CASHFREE_PAYOUT_CLIENT_ID',
  'CASHFREE_PAYOUT_CLIENT_SECRET',
  'CASHFREE_PAYOUT_PUBLIC_KEY',
  'META_APP_SECRET',
  'YOUTUBE_API_KEY',
  'OTP_API_KEY',
  'KYC_API_KEY',
  'FCM_CREDENTIALS',
  'EMAIL_API_KEY',
] as const;
export type OperatorSecretKey = (typeof OPERATOR_SECRET_KEYS)[number];

export type PaymentProvider = 'razorpay' | 'cashfree';

export const PAYMENT_SECRET_KEYS: Readonly<Partial<Record<OperatorSecretKey, PaymentProvider>>> = {
  RAZORPAY_KEY_SECRET: 'razorpay',
  RAZORPAY_WEBHOOK_SECRET: 'razorpay',
  RAZORPAYX_KEY_ID: 'razorpay',
  RAZORPAYX_KEY_SECRET: 'razorpay',
  RAZORPAYX_WEBHOOK_SECRET: 'razorpay',
  CASHFREE_APP_ID: 'cashfree',
  CASHFREE_SECRET_KEY: 'cashfree',
  CASHFREE_WEBHOOK_SECRET: 'cashfree',
  CASHFREE_PAYOUT_CLIENT_ID: 'cashfree',
  CASHFREE_PAYOUT_CLIENT_SECRET: 'cashfree',
  CASHFREE_PAYOUT_PUBLIC_KEY: 'cashfree',
};

export function isOptionalKey(key: OperatorSecretKey): boolean {
  return PAYMENT_SECRET_KEYS[key] !== undefined;
}

export const INFRA_SECRET_KEYS = ['DATABASE_URL', 'DIRECT_DATABASE_URL', 'REDIS_URL'] as const;

export const PLACEHOLDER = '__SET_ME__';
export const NOT_USED = 'not-used';

export const SECRET_DESCRIPTIONS: Record<OperatorSecretKey, string> = {
  JWT_PRIVATE_KEY: 'Ed25519 PKCS#8 PEM for access tokens (generated)',
  RAZORPAY_KEY_SECRET: 'Razorpay API key secret (Dashboard -> API Keys)',
  RAZORPAY_WEBHOOK_SECRET: 'Razorpay webhook secret (generated; paste the same value into the Razorpay webhook)',
  RAZORPAYX_KEY_ID: 'RazorpayX API key id',
  RAZORPAYX_KEY_SECRET: 'RazorpayX API key secret',
  RAZORPAYX_WEBHOOK_SECRET: 'RazorpayX webhook secret (generated; paste the same value into the RazorpayX webhook)',
  CASHFREE_APP_ID: 'Cashfree PG app id (x-client-id)',
  CASHFREE_SECRET_KEY: 'Cashfree PG secret key (x-client-secret)',
  CASHFREE_WEBHOOK_SECRET: 'Cashfree PG webhook signing secret',
  CASHFREE_PAYOUT_CLIENT_ID: 'Cashfree Payouts client id',
  CASHFREE_PAYOUT_CLIENT_SECRET: 'Cashfree Payouts client secret',
  CASHFREE_PAYOUT_PUBLIC_KEY: 'Cashfree Payouts public key PEM file (path)',
  META_APP_SECRET: 'Meta app secret (developers.facebook.com -> App settings -> Basic)',
  YOUTUBE_API_KEY: 'YouTube Data API v3 key (Google Cloud console -> Credentials)',
  OTP_API_KEY: 'OTP provider API key (MSG91 auth key / Gupshup API key)',
  KYC_API_KEY: 'KYC vendor API key (Cashfree Secure ID / Signzy / IDfy)',
  FCM_CREDENTIALS: 'Firebase service-account JSON file (path)',
  EMAIL_API_KEY: 'Email API key (Resend / Postmark)',
};

export function isOperatorKey(key: string): key is OperatorSecretKey {
  return (OPERATOR_SECRET_KEYS as readonly string[]).includes(key);
}

export function generateJwtPrivateKey(): string {
  const { privateKey } = generateKeyPairSync('ed25519');
  return privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
}

export function randomSecret(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export async function readServiceAccountJson(path: string): Promise<string> {
  const file = resolve(path);
  if (!existsSync(file)) throw new Error(`File not found: ${file}`);
  const parsed = JSON.parse(await readFile(file, 'utf8')) as { type?: string; project_id?: string; private_key?: string };
  if (parsed.type !== 'service_account' || !parsed.private_key) {
    throw new Error(`${file} is not a Google service-account key (type must be "service_account").`);
  }
  return JSON.stringify(parsed);
}

export async function readPemFile(path: string): Promise<string> {
  const file = resolve(path);
  if (!existsSync(file)) throw new Error(`File not found: ${file}`);
  const pem = (await readFile(file, 'utf8')).trim();
  if (!/^-----BEGIN [A-Z ]+-----[\s\S]+-----END [A-Z ]+-----$/.test(pem)) throw new Error(`${file} is not a PEM file.`);
  return pem;
}

function emailKeyUsed(ctx: Ctx): boolean {
  return ctx.cfg.email.provider === 'resend' || ctx.cfg.email.provider === 'postmark';
}

export async function valueFor(ctx: Ctx, key: OperatorSecretKey, explicit?: string): Promise<string | undefined> {
  if (explicit !== undefined) {
    return key === 'FCM_CREDENTIALS' && explicit.trim().startsWith('{')
      ? JSON.stringify(JSON.parse(explicit) as unknown)
      : explicit;
  }
  switch (key) {
    case 'JWT_PRIVATE_KEY':
      return generateJwtPrivateKey();
    case 'RAZORPAY_WEBHOOK_SECRET':
    case 'RAZORPAYX_WEBHOOK_SECRET':
      return randomSecret(32);
    case 'CASHFREE_PAYOUT_PUBLIC_KEY': {
      if (isAssumeYes()) return undefined;
      const path = await askText({ message: `${ctx.env}: ${SECRET_DESCRIPTIONS[key]}`, optional: true, placeholder: './cashfree_payout_public_key.pem' });
      return path ? readPemFile(path) : undefined;
    }
    case 'EMAIL_API_KEY':
      if (!emailKeyUsed(ctx)) return NOT_USED;
      if (isAssumeYes()) return undefined;
      return (await askPassword(`${ctx.env}: ${SECRET_DESCRIPTIONS[key]}`)) || undefined;
    case 'FCM_CREDENTIALS': {
      if (isAssumeYes()) return undefined;
      const path = await askText({ message: `${ctx.env}: ${SECRET_DESCRIPTIONS[key]}`, optional: true, placeholder: './firebase-sa.json' });
      return path ? readServiceAccountJson(path) : undefined;
    }
    default:
      if (isAssumeYes()) return undefined;
      return (await askPassword(`${ctx.env}: ${SECRET_DESCRIPTIONS[key]}`)) || undefined;
  }
}

export interface SeedResult {
  set: string[];
  kept: string[];
  pending: string[];
  skipped: string[];
}

export async function seedSecrets(
  ctx: Ctx,
  adapter: CloudAdapter,
  refs: Record<string, string>,
  opts: { force?: boolean } = {},
): Promise<SeedResult> {
  const result: SeedResult = { set: [], kept: [], pending: [], skipped: [] };
  const providers = new Set<PaymentProvider>(ctx.envCfg.app.paymentProviders);
  for (const key of OPERATOR_SECRET_KEYS) {
    const provider = PAYMENT_SECRET_KEYS[key];
    const ref = refs[key];
    if (!ref) {
      log.warn(`No secret reference for ${key} in app_secret_refs; skipping.`);
      result.pending.push(key);
      continue;
    }
    const current = await adapter.readSecret(ctx, ref);
    if (current !== undefined && current !== PLACEHOLDER && !opts.force) {
      result.kept.push(key);
      continue;
    }
    if (provider && !providers.has(provider)) {
      result.skipped.push(key);
      continue;
    }
    const value = await valueFor(ctx, key);
    if (value === undefined || value === '') {
      result.pending.push(key);
      continue;
    }
    await adapter.writeSecret(ctx, ref, value);
    result.set.push(key);
  }
  if (result.set.length) log.success(`Secrets written: ${result.set.join(', ')}`);
  if (result.kept.length) log.info(`Secrets already set (kept): ${pc.dim(result.kept.join(', '))}`);
  if (result.skipped.length) {
    log.info(`Payment provider not selected, left ${PLACEHOLDER} (optional): ${pc.dim(result.skipped.join(', '))}`);
  }
  if (result.pending.length) {
    log.warn(
      `Still ${PLACEHOLDER}: ${result.pending.join(', ')}. Set them before go-live with \`pnpm velvet secrets set --env ${ctx.env}\`.`,
    );
  }
  return result;
}

export async function pendingSecrets(
  ctx: Ctx,
  adapter: CloudAdapter,
  refs: Record<string, string>,
): Promise<{ required: string[]; optional: string[] }> {
  const result = { required: [] as string[], optional: [] as string[] };
  for (const key of OPERATOR_SECRET_KEYS) {
    const bucket = isOptionalKey(key) ? result.optional : result.required;
    const ref = refs[key];
    if (!ref) {
      bucket.push(`${key} (no ref)`);
      continue;
    }
    const value = await adapter.readSecret(ctx, ref);
    if (value === undefined) bucket.push(`${key} (unreadable)`);
    else if (value === PLACEHOLDER) bucket.push(key);
  }
  return result;
}

export function webhookUrls(apiUrl: string): { provider: string; url: string }[] {
  const base = apiUrl.replace(/\/$/, '');
  return [
    { provider: 'Razorpay (payments)', url: `${base}/v1/webhooks/razorpay` },
    { provider: 'RazorpayX (payouts)', url: `${base}/v1/webhooks/razorpayx` },
    { provider: 'Cashfree PG', url: `${base}/v1/webhooks/cashfree` },
    { provider: 'Cashfree Payouts', url: `${base}/v1/webhooks/cashfree-payouts` },
  ];
}

export function localJwtForEnvFile(): string {
  return generateJwtPrivateKey().trim().replace(/\n/g, '\\n');
}
