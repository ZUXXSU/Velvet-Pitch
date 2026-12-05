export type StoreDriver = 'memory' | 'sqlite';
export type SignatureVariant = 'plain' | 'dot';
export type AutoCollectFormat = 'json' | 'form';

export interface Credentials {
  razorpay: { keyId: string; keySecret: string; webhookSecret: string };
  razorpayx: { keyId: string; keySecret: string; webhookSecret: string; accountNumber: string };
  cashfreePg: { appId: string; secretKey: string; webhookSecret: string };
  cashfreePayout: { clientId: string; clientSecret: string; webhookSecret: string };
  cashfreeVerification: { clientId: string; clientSecret: string; webhookSecret: string };
  cashfreeAutoCollect: { clientId: string; clientSecret: string };
}

export interface Settings {
  strictAuth: boolean;
  lenientVrs: boolean;
  cashfreeSignatureVariant: SignatureVariant;
  autocollectFormat: AutoCollectFormat;
  webhookDelayMs: number;
  lifecycleStepMs: number;
  pendingMs: number;
  reversalMs: number;
  validationDelayMs: number;
  settlementDelayMs: number;
  timeoutSleepMs: number;
  payoutTimeoutSleepMs: number;
}

export interface Config {
  host: string;
  port: number;
  adminPort: number;
  publicBase?: string;
  adminPublicBase?: string;
  store: StoreDriver;
  sqlitePath: string;
  seedFile?: string;
  seed?: string;
  hostMap: Record<string, string>;
  webhookBase: string;
  webhookTargets: Record<WebhookChannel, string>;
  retryScheduleMs: number[];
  consoleUrl?: string;
  requestLogMax: number;
  merchantName: string;
  accountId: string;
  initialBalances: { razorpayx: number; cashfree_payouts: number };
  credentials: Credentials;
  settings: Settings;
}

export type WebhookChannel = 'razorpay' | 'razorpayx' | 'cashfree' | 'cashfree_payouts' | 'kyc_cashfree' | 'cashfree_autocollect';

function env(name: string): string | undefined {
  const v = process.env[name];
  return v !== undefined && v.trim().length > 0 ? v.trim() : undefined;
}

function num(name: string, fallback: number): number {
  const v = env(name);
  if (v === undefined) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function bool(name: string, fallback: boolean): boolean {
  const v = env(name);
  if (v === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}

export function parseDuration(v: string): number {
  const m = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)?$/i.exec(v.trim());
  if (!m) return Number.NaN;
  const n = Number(m[1]);
  const unit = (m[2] ?? 'ms').toLowerCase();
  const mult = unit === 'ms' ? 1 : unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return Math.round(n * mult);
}

export const DEFAULT_HOST_MAP: Record<string, string> = {
  'api.razorpay.com': 'razorpay',
  'razorpay.plugin.local': 'razorpay',
  'checkout.razorpay.com': 'razorpay_checkout',
  'checkout-razorpay.plugin.local': 'razorpay_checkout',
  'sandbox.cashfree.com': 'cashfree',
  'api.cashfree.com': 'cashfree',
  'cashfree.plugin.local': 'cashfree',
  'payout-gamma.cashfree.com': 'cashfree_payout_legacy',
  'payout-api.cashfree.com': 'cashfree_payout_legacy',
  'cashfree-payout.plugin.local': 'cashfree_payout_legacy',
  'cac-gamma.cashfree.com': 'cashfree_autocollect',
  'cac-api.cashfree.com': 'cashfree_autocollect',
  'cashfree-autocollect.plugin.local': 'cashfree_autocollect',
  'sdk.cashfree.com': 'cashfree_sdk',
  'sdk-cashfree.plugin.local': 'cashfree_sdk',
  'api.storekit.itunes.apple.com': 'apple',
  'api.storekit-sandbox.itunes.apple.com': 'apple',
  'apple-iap.plugin.local': 'apple',
  'androidpublisher.googleapis.com': 'google_play',
  'oauth2.googleapis.com': 'google_play',
  'google-play.plugin.local': 'google_play',
};

function hostMap(): Record<string, string> {
  const raw = env('PAYMENTS_HOST_MAP');
  if (!raw) return { ...DEFAULT_HOST_MAP };
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    const out: Record<string, string> = { ...DEFAULT_HOST_MAP };
    for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string') out[k.toLowerCase()] = v;
    return out;
  } catch {
    return { ...DEFAULT_HOST_MAP };
  }
}

function trimSlash(u: string): string {
  return u.replace(/\/+$/, '');
}

export function loadConfig(): Config {
  const appEnv = (process.env.APP_ENV ?? '').trim().toLowerCase();
  if (appEnv !== 'local' && appEnv !== 'test') {
    process.stderr.write(`[payments] refusing to start: APP_ENV must be one of local|test (got "${appEnv || 'unset'}")\n`);
    process.exit(78);
  }
  const rzpKeyId = env('RAZORPAY_KEY_ID') ?? 'rzp_test_VelvetLocal0001';
  const rzpSecret = env('RAZORPAY_KEY_SECRET') ?? 'velvet_local_razorpay_secret';
  const rzpWh = env('RAZORPAY_WEBHOOK_SECRET') ?? 'velvet_local_razorpay_webhook_secret';
  const cfAppId = env('CASHFREE_APP_ID') ?? 'TEST_VELVET_LOCAL_APP_ID';
  const cfSecret = env('CASHFREE_SECRET_KEY') ?? 'cfsk_ma_test_velvet_local_secret';
  const cfPayoutId = env('CASHFREE_PAYOUT_CLIENT_ID') ?? 'CF_VELVET_LOCAL_PAYOUT_ID';
  const cfPayoutSecret = env('CASHFREE_PAYOUT_CLIENT_SECRET') ?? 'cfsk_velvet_local_payout_secret';
  const cfVerId = env('CASHFREE_VERIFICATION_CLIENT_ID') ?? cfPayoutId;
  const cfVerSecret = env('CASHFREE_VERIFICATION_CLIENT_SECRET') ?? cfPayoutSecret;
  const webhookBase = trimSlash(env('PAYMENTS_BACKEND_WEBHOOK_BASE') ?? 'http://backend:8080/v1/webhooks');
  const schedule = (env('PAYMENTS_WEBHOOK_RETRY_SCHEDULE') ?? '5s,30s,2m,10m,1h')
    .split(',')
    .map((s) => parseDuration(s))
    .filter((n) => Number.isFinite(n) && n >= 0);
  const variant = (env('PAYMENTS_CASHFREE_SIGNATURE_VARIANT') ?? 'plain').toLowerCase() === 'dot' ? 'dot' : 'plain';
  const acFormat: AutoCollectFormat = (env('PAYMENTS_CASHFREE_AUTOCOLLECT_FORMAT') ?? 'json').toLowerCase() === 'form' ? 'form' : 'json';
  const store = (env('PAYMENTS_STORE') ?? 'memory').toLowerCase() === 'sqlite' ? 'sqlite' : 'memory';
  const publicBase = env('PAYMENTS_PUBLIC_BASE');
  const adminPublicBase = env('PAYMENTS_ADMIN_PUBLIC_BASE');
  return {
    host: env('PAYMENTS_HOST') ?? '0.0.0.0',
    port: num('PAYMENTS_PORT', num('PORT', 4010)),
    adminPort: num('PAYMENTS_ADMIN_PORT', 4011),
    publicBase: publicBase ? trimSlash(publicBase) : undefined,
    adminPublicBase: adminPublicBase ? trimSlash(adminPublicBase) : undefined,
    store,
    sqlitePath: env('PAYMENTS_SQLITE_PATH') ?? './data/payments.db',
    seedFile: env('PAYMENTS_SEED_FILE'),
    seed: env('PAYMENTS_SEED'),
    hostMap: hostMap(),
    webhookBase,
    webhookTargets: {
      razorpay: env('PAYMENTS_WEBHOOK_URL_RAZORPAY') ?? `${webhookBase}/razorpay`,
      razorpayx: env('PAYMENTS_WEBHOOK_URL_RAZORPAYX') ?? `${webhookBase}/razorpayx`,
      cashfree: env('PAYMENTS_WEBHOOK_URL_CASHFREE') ?? `${webhookBase}/cashfree`,
      cashfree_payouts: env('PAYMENTS_WEBHOOK_URL_CASHFREE_PAYOUTS') ?? `${webhookBase}/cashfree-payouts`,
      kyc_cashfree: env('PAYMENTS_WEBHOOK_URL_KYC_CASHFREE') ?? `${webhookBase}/kyc/cashfree`,
      cashfree_autocollect: env('PAYMENTS_WEBHOOK_URL_CASHFREE_AUTOCOLLECT') ?? `${webhookBase}/cashfree`,
    },
    retryScheduleMs: schedule.length > 0 ? schedule : [5000, 30000, 120000, 600000, 3600000],
    consoleUrl: env('PAYMENTS_CONSOLE_URL'),
    requestLogMax: Math.max(100, num('PAYMENTS_REQUEST_LOG_MAX', 5000)),
    merchantName: env('PAYMENTS_MERCHANT_NAME') ?? 'Velvet Pitch',
    accountId: env('PAYMENTS_RAZORPAY_ACCOUNT_ID') ?? 'acc_VelvetLocal0001',
    initialBalances: {
      razorpayx: num('PAYMENTS_RAZORPAYX_BALANCE_PAISE', 1_000_000_000),
      cashfree_payouts: num('PAYMENTS_CASHFREE_PAYOUT_BALANCE_PAISE', 1_000_000_000),
    },
    credentials: {
      razorpay: { keyId: rzpKeyId, keySecret: rzpSecret, webhookSecret: rzpWh },
      razorpayx: {
        keyId: env('RAZORPAYX_KEY_ID') ?? rzpKeyId,
        keySecret: env('RAZORPAYX_KEY_SECRET') ?? rzpSecret,
        webhookSecret: env('RAZORPAYX_WEBHOOK_SECRET') ?? rzpWh,
        accountNumber: env('RAZORPAYX_ACCOUNT_NO') ?? '2323230041626905',
      },
      cashfreePg: { appId: cfAppId, secretKey: cfSecret, webhookSecret: env('CASHFREE_WEBHOOK_SECRET') ?? cfSecret },
      cashfreePayout: {
        clientId: cfPayoutId,
        clientSecret: cfPayoutSecret,
        webhookSecret: env('PAYMENTS_CASHFREE_PAYOUT_WEBHOOK_SECRET') ?? cfPayoutSecret,
      },
      cashfreeVerification: {
        clientId: cfVerId,
        clientSecret: cfVerSecret,
        webhookSecret: env('PAYMENTS_CASHFREE_KYC_WEBHOOK_SECRET') ?? cfVerSecret,
      },
      cashfreeAutoCollect: {
        clientId: env('CASHFREE_AUTOCOLLECT_CLIENT_ID') ?? cfPayoutId,
        clientSecret: env('CASHFREE_AUTOCOLLECT_CLIENT_SECRET') ?? cfPayoutSecret,
      },
    },
    settings: {
      strictAuth: bool('PAYMENTS_STRICT_AUTH', true),
      lenientVrs: bool('PAYMENTS_LENIENT_VRS', false),
      cashfreeSignatureVariant: variant,
      autocollectFormat: acFormat,
      webhookDelayMs: num('PAYMENTS_WEBHOOK_DELAY_MS', 1500),
      lifecycleStepMs: num('PAYMENTS_LIFECYCLE_STEP_MS', 2000),
      pendingMs: num('PAYMENTS_PENDING_MS', 30_000),
      reversalMs: num('PAYMENTS_REVERSAL_MS', 60_000),
      validationDelayMs: num('PAYMENTS_VALIDATION_DELAY_MS', 2000),
      settlementDelayMs: num('PAYMENTS_SETTLEMENT_DELAY_MS', 86_400_000),
      timeoutSleepMs: num('PAYMENTS_TIMEOUT_SLEEP_MS', 35_000),
      payoutTimeoutSleepMs: num('PAYMENTS_PAYOUT_TIMEOUT_SLEEP_MS', 25_000),
    },
  };
}
