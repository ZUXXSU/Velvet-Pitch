import { z } from 'zod';

const bool = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => (typeof v === 'boolean' ? v : v === undefined ? undefined : ['1', 'true', 'yes'].includes(v.toLowerCase())));

const optStr = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

const envSchema = z.object({
  APP_ENV: optStr,
  REDIS_URL: optStr,
  QUEUE_PREFIX: optStr,
  PUBLIC_API_URL: optStr,
  PUBLIC_WEB_URL: optStr,
  CDN_URL: optStr,

  RAZORPAY_API_BASE: optStr,
  RAZORPAY_CHECKOUT_URL: optStr,
  CASHFREE_PG_BASE: optStr,
  CASHFREE_PAYOUT_BASE: optStr,
  CASHFREE_VERIFICATION_BASE: optStr,
  CASHFREE_SDK_URL: optStr,
  KYC_API_BASE: optStr,
  SIGNZY_API_BASE: optStr,
  IDFY_API_BASE: optStr,

  RAZORPAY_KEY_ID: optStr,
  RAZORPAY_KEY_SECRET: optStr,
  RAZORPAY_WEBHOOK_SECRET: optStr,
  RAZORPAYX_ACCOUNT_NO: optStr,
  RAZORPAYX_KEY_ID: optStr,
  RAZORPAYX_KEY_SECRET: optStr,
  RAZORPAYX_WEBHOOK_SECRET: optStr,

  CASHFREE_APP_ID: optStr,
  CASHFREE_SECRET_KEY: optStr,
  CASHFREE_WEBHOOK_SECRET: optStr,
  CASHFREE_PAYOUT_CLIENT_ID: optStr,
  CASHFREE_PAYOUT_CLIENT_SECRET: optStr,
  CASHFREE_PAYOUT_PUBLIC_KEY: optStr,
  CASHFREE_ENV: z.enum(['sandbox', 'production']).optional().default('sandbox'),
  CASHFREE_PG_API_VERSION: optStr,
  CASHFREE_VERIFICATION_CLIENT_ID: optStr,
  CASHFREE_VERIFICATION_CLIENT_SECRET: optStr,

  KYC_PROVIDER: optStr,
  KYC_API_KEY: optStr,
  KYC_WEBHOOK_SECRET: optStr,
  SIGNZY_WEBHOOK_SECRET: optStr,
  IDFY_WEBHOOK_SECRET: optStr,
  SIGNZY_API_KEY: optStr,
  IDFY_ACCOUNT_ID: optStr,
  IDFY_API_KEY: optStr,
  CASHFREE_AUTOCOLLECT_BASE: optStr,
  CASHFREE_AUTOCOLLECT_CLIENT_ID: optStr,
  CASHFREE_AUTOCOLLECT_CLIENT_SECRET: optStr,

  PAYOUT_CYCLE_DAYS: z.coerce.number().int().optional(),
  PAYOUT_MAKER_CHECKER: bool,
  KYC_REQUIRE_AADHAAR: bool,
  KYC_AUTO_APPROVE: bool,
  INVOICE_MODEL: z.enum(['principal', 'agent']).optional(),
  INVOICE_SAC: optStr,
  INVOICE_DUE_DAYS: z.coerce.number().int().optional(),
  INVOICE_PREFIX: z.string().regex(/^[A-Za-z0-9]{1,8}$/).optional(),
  VELVET_LEGAL_NAME: optStr,
  VELVET_GSTIN: optStr,
  VELVET_PAN: optStr,
  VELVET_STATE_CODE: optStr,
  VELVET_ADDRESS: optStr,
  VELVET_BILLING_EMAIL: optStr,

  PLAYWRIGHT_CHROMIUM_PATH: optStr,
  TEMPLATES_DIR: optStr,
});

export type MoneyEnv = z.infer<typeof envSchema>;

export type ProviderMode = 'test' | 'live';

export interface BaseUrls {
  razorpayApi: string;
  razorpayCheckout: string;
  cashfreePg: string;
  cashfreePayout: string;
  cashfreeVerification: string;
  cashfreeSdk: string;
  signzyApi: string;
  idfyApi: string;
  cashfreeAutoCollect: string;
}

export interface MoneyConfig {
  env: MoneyEnv;
  isProduction: boolean;
  baseUrls(mode: ProviderMode): BaseUrls;
  razorpay: { keyId?: string; keySecret?: string; webhookSecret?: string };
  razorpayx: { accountNumber?: string; keyId?: string; keySecret?: string; webhookSecret?: string };
  cashfree: {
    env: 'sandbox' | 'production';
    appId?: string;
    secretKey?: string;
    webhookSecret?: string;
    pgApiVersion: string;
    payoutClientId?: string;
    payoutClientSecret?: string;
    payoutPublicKey?: string;
    verificationClientId?: string;
    verificationClientSecret?: string;
  };
  kyc: { signzyApiKey?: string; idfyAccountId?: string; idfyApiKey?: string; webhookSecret?: string; signzyWebhookSecret?: string; idfyWebhookSecret?: string; requireAadhaar: boolean; autoApprove: boolean };
  payoutCycleDays: number;
  makerChecker: boolean;
  invoice: { model: 'principal' | 'agent'; sac: string; dueDays: number; prefix: string };
  supplier: { legalName: string; gstin?: string; pan?: string; stateCode: string; address: string; email?: string };
  redisUrl: string;
  publicApiUrl?: string;
  publicWebUrl?: string;
  cdnUrl?: string;
  chromiumPath?: string;
  templatesDir?: string;
}

let cached: MoneyConfig | undefined;

export function loadMoneyConfig(source: NodeJS.ProcessEnv = process.env, fresh = false): MoneyConfig {
  if (cached && !fresh && source === process.env) return cached;
  const env = envSchema.parse(source);
  const cycle = Math.min(30, Math.max(15, env.PAYOUT_CYCLE_DAYS ?? 21));
  const isProduction = env.APP_ENV === 'production' || env.APP_ENV === 'prod';
  const vendor = env.KYC_PROVIDER?.toLowerCase();
  const baseUrls = (mode: ProviderMode): BaseUrls => {
    const live = mode === 'live';
    return {
      razorpayApi: trimSlash(env.RAZORPAY_API_BASE ?? 'https://api.razorpay.com'),
      razorpayCheckout: env.RAZORPAY_CHECKOUT_URL ?? 'https://checkout.razorpay.com/v1/checkout.js',
      cashfreePg: trimSlash(env.CASHFREE_PG_BASE ?? (live ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg')),
      cashfreePayout: trimSlash(env.CASHFREE_PAYOUT_BASE ?? (live ? 'https://api.cashfree.com/payout' : 'https://sandbox.cashfree.com/payout')),
      cashfreeVerification: trimSlash(
        env.CASHFREE_VERIFICATION_BASE ?? (live ? 'https://api.cashfree.com/verification' : 'https://sandbox.cashfree.com/verification'),
      ),
      cashfreeSdk: env.CASHFREE_SDK_URL ?? 'https://sdk.cashfree.com/js/v3/cashfree.js',
      signzyApi: trimSlash(
        env.SIGNZY_API_BASE ?? (vendor === 'signzy' ? env.KYC_API_BASE : undefined) ?? (live ? 'https://api.signzy.app/api/v3' : 'https://api-preproduction.signzy.app/api/v3'),
      ),
      idfyApi: trimSlash(env.IDFY_API_BASE ?? (vendor === 'idfy' ? env.KYC_API_BASE : undefined) ?? 'https://eve.idfy.com/v3'),
      cashfreeAutoCollect: trimSlash(
        env.CASHFREE_AUTOCOLLECT_BASE ?? (live ? 'https://cac-api.cashfree.com/cac/v1' : 'https://cac-gamma.cashfree.com/cac/v1'),
      ),
    };
  };
  const cfg: MoneyConfig = {
    env,
    isProduction,
    baseUrls,
    razorpay: { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET },
    razorpayx: {
      accountNumber: env.RAZORPAYX_ACCOUNT_NO,
      keyId: env.RAZORPAYX_KEY_ID ?? env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAYX_KEY_SECRET ?? env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAYX_WEBHOOK_SECRET ?? env.RAZORPAY_WEBHOOK_SECRET,
    },
    cashfree: {
      env: env.CASHFREE_ENV,
      appId: env.CASHFREE_APP_ID,
      secretKey: env.CASHFREE_SECRET_KEY,
      webhookSecret: env.CASHFREE_WEBHOOK_SECRET ?? env.CASHFREE_SECRET_KEY,
      pgApiVersion: env.CASHFREE_PG_API_VERSION ?? '2025-01-01',
      payoutClientId: env.CASHFREE_PAYOUT_CLIENT_ID,
      payoutClientSecret: env.CASHFREE_PAYOUT_CLIENT_SECRET,
      payoutPublicKey: env.CASHFREE_PAYOUT_PUBLIC_KEY,
      verificationClientId: env.CASHFREE_VERIFICATION_CLIENT_ID ?? env.CASHFREE_PAYOUT_CLIENT_ID,
      verificationClientSecret: env.CASHFREE_VERIFICATION_CLIENT_SECRET ?? env.CASHFREE_PAYOUT_CLIENT_SECRET,
    },
    kyc: {
      signzyApiKey: env.SIGNZY_API_KEY ?? (vendor === 'signzy' ? env.KYC_API_KEY : undefined),
      idfyAccountId: env.IDFY_ACCOUNT_ID ?? (vendor === 'idfy' ? env.KYC_API_KEY?.split(':')[0] : undefined),
      idfyApiKey: env.IDFY_API_KEY ?? (vendor === 'idfy' ? env.KYC_API_KEY?.split(':').slice(1).join(':') || undefined : undefined),
      webhookSecret: env.KYC_WEBHOOK_SECRET,
      signzyWebhookSecret: env.SIGNZY_WEBHOOK_SECRET ?? (vendor === 'signzy' ? env.KYC_WEBHOOK_SECRET : undefined),
      idfyWebhookSecret: env.IDFY_WEBHOOK_SECRET ?? (vendor === 'idfy' ? env.KYC_WEBHOOK_SECRET : undefined),
      requireAadhaar: env.KYC_REQUIRE_AADHAAR ?? true,
      autoApprove: env.KYC_AUTO_APPROVE ?? false,
    },
    payoutCycleDays: cycle,
    makerChecker: env.PAYOUT_MAKER_CHECKER ?? true,
    invoice: { model: env.INVOICE_MODEL ?? 'principal', sac: env.INVOICE_SAC ?? '998361', dueDays: env.INVOICE_DUE_DAYS ?? 15, prefix: env.INVOICE_PREFIX ?? 'VP' },
    supplier: {
      legalName: env.VELVET_LEGAL_NAME || 'Velvet Pitch Private Limited',
      gstin: env.VELVET_GSTIN,
      pan: env.VELVET_PAN,
      stateCode: env.VELVET_STATE_CODE || (env.VELVET_GSTIN ? env.VELVET_GSTIN.slice(0, 2) : '27'),
      address: env.VELVET_ADDRESS || 'Mumbai, Maharashtra, India',
      email: env.VELVET_BILLING_EMAIL,
    },
    redisUrl: env.REDIS_URL ?? 'redis://localhost:6379',
    publicApiUrl: env.PUBLIC_API_URL,
    publicWebUrl: env.PUBLIC_WEB_URL,
    cdnUrl: env.CDN_URL,
    chromiumPath: env.PLAYWRIGHT_CHROMIUM_PATH,
    templatesDir: env.TEMPLATES_DIR,
  };
  if (source === process.env) cached = cfg;
  return cfg;
}

function trimSlash(u: string): string {
  return u.replace(/\/+$/, '');
}

export const MONEY_CONFIG = Symbol('MONEY_CONFIG');
